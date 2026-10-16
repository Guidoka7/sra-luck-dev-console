const crypto=require('node:crypto');
const Ajv=require('ajv/dist/2020');
const {safeFetchFor,failure}=require('./ai-network');
const ROOTS={openai:'https://api.openai.com',anthropic:'https://api.anthropic.com'};
function boundedJson(value,max=32768) {
  const text=JSON.stringify(value);
  if(!text||Buffer.byteLength(text)>max)throw failure('PAYLOAD_TOO_LARGE');
  let nodes=0;
  function visit(x,depth){if(++nodes>3000||depth>20)throw failure('PAYLOAD_TOO_COMPLEX');if(x&&typeof x==='object')for(const[k,v]of Object.entries(x)){if(['__proto__','constructor','prototype'].includes(k))throw failure('UNSAFE_PROPERTY');visit(v,depth+1);}}
  visit(value,0);return text;
}
function schemaValidator(schema) {
  boundedJson(schema);
  function guard(x){
    if(!x||typeof x!=='object')return;
    if(['pattern','patternProperties','format','contentSchema','$ref','$dynamicRef','$recursiveRef'].some(k=>Object.hasOwn(x,k)))throw failure('SCHEMA_UNSUPPORTED');
    for(const k of ['properties','$defs','definitions','dependentSchemas'])for(const child of Object.values(x[k]||{}))guard(child);
    for(const k of ['items','contains','not','if','then','else','additionalProperties','unevaluatedProperties','propertyNames'])guard(x[k]);
    for(const k of ['allOf','anyOf','oneOf','prefixItems'])if(Array.isArray(x[k]))x[k].forEach(guard);
  }
  guard(schema);
  const validate=new Ajv({strict:false,allErrors:false,validateFormats:false,loadSchema:undefined}).compile(schema);
  return input=>{boundedJson(input);return validate(input)?{valid:true,data:input,errorMessage:undefined}:{valid:false,data:undefined,errorMessage:'Argumentos não correspondem ao esquema aprovado.'};};
}
function digest(tool){return crypto.createHash('sha256').update(boundedJson(tool)).digest('hex');}
function normalizeTool(t) {
  if(!t||typeof t.name!=='string'||!t.name.length||t.name.length>128||!t.inputSchema||t.inputSchema.type!=='object')throw failure('INVALID_TOOL');
  const tool={name:t.name,description:String(t.description||'').slice(0,2000),inputSchema:t.inputSchema,...(t.outputSchema?{outputSchema:t.outputSchema}:{}),annotations:t.annotations||{}};
  boundedJson(tool);return {...tool,digest:digest(tool)};
}
async function providerRequest(connection,secret,path,body) {
  const url=ROOTS[connection.kind]+path;
  const headers={'Content-Type':'application/json'};
  if(connection.kind==='anthropic')headers['anthropic-version']='2023-06-01';
  const response=await safeFetchFor(url,{secret,auth:connection.kind==='anthropic'?'api-key':'bearer',timeout:connection.timeout_ms})(url,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});
  return response.json();
}
async function discoverModels(c,secret) {
  if(!secret)throw failure('KEY_REQUIRED');
  const data=await providerRequest(c,secret,'/v1/models');
  if(!Array.isArray(data.data))throw failure('INVALID_RESPONSE',502);
  const models=data.data.map(x=>x.id).filter(x=>typeof x==='string'&&x.length<=160).slice(0,1000).sort();
  return {models,model_list_limited:data.data.length>=1000||Boolean(data.has_more||data.next_page)};
}
async function generate(c,secret,prompt) {
  if(!secret)throw failure('KEY_REQUIRED');
  const data=await providerRequest(c,secret,c.kind==='openai'?'/v1/responses':'/v1/messages',c.kind==='openai'?{model:c.model,input:prompt,max_output_tokens:c.max_output_tokens,store:false}:{model:c.model,messages:[{role:'user',content:prompt}],max_tokens:c.max_output_tokens});
  const text=c.kind==='openai'?(data.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==='output_text').map(x=>x.text).join('\n'):(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n');
  if(data.error||!text)throw failure('NO_TEXT_RESPONSE',502);
  return {text:text.slice(0,32000),usage:{input_tokens:data.usage?.input_tokens??null,output_tokens:data.usage?.output_tokens??null},provider_status:data.status||'completed'};
}
async function mcp(c,secret,operation,fetchFactory=safeFetchFor) {
  const {Client,StreamableHTTPClientTransport}=await import('@modelcontextprotocol/client');
  const signal=AbortSignal.timeout(c.timeout_ms);
  const client=new Client({name:'sra-luck-dev-console',version:'1.0.0'},{capabilities:{},listMaxPages:8,jsonSchemaValidator:{getValidator:schemaValidator}});
  const transport=new StreamableHTTPClientTransport(new URL(c.endpoint),{fetch:fetchFactory(c.endpoint,{secret,auth:c.auth_mode,timeout:c.timeout_ms}),requestInit:{redirect:'error'},reconnectionOptions:{maxRetries:0}});
  try {
    await client.connect(transport,{signal,timeout:c.timeout_ms});
    const tools=await client.listTools(undefined,{signal,timeout:c.timeout_ms,cache:'refresh'});
    if(!Array.isArray(tools.tools)||tools.tools.length>200||tools.nextCursor)throw failure('TOOL_CATALOG_TOO_LARGE');
    const normalized=tools.tools.map(normalizeTool);
    if(new Set(normalized.map(t=>t.name)).size!==normalized.length)throw failure('DUPLICATE_TOOL');
    return await operation(client,normalized,signal);
  } finally {await client.close().catch(()=>{});}
}
module.exports={ROOTS,boundedJson,schemaValidator,digest,normalizeTool,discoverModels,generate,mcp};

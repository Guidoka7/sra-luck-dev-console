const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const {PassThrough}=require('node:stream');
const {randomUUID}=require('node:crypto');
const network=require('../api/_lib/ai-network');
const clients=require('../api/_lib/ai-clients');
const vault=require('../api/_lib/ai-vault');
const source=fs.readFileSync(require.resolve('../api/_lib/ai-connections'),'utf8');
const ID='12345678-1234-1234-1234-123456789abc',REV='12345678-1234-1234-1234-123456789def';
function backend({role='developer',origin=true,reserveError=null,finalError=false,changedTool=false,permissions=[]}={}){
 let row={id:ID,revision:REV,name:'API técnica',kind:'openai',endpoint:'https://api.openai.com',auth_mode:'bearer',secret_cipher:{cipher:'ciphertext'},enabled:true,model:'model-returned-by-provider',models:['model-returned-by-provider'],tools:[],approved_tools:{},daily_limit:20,max_output_tokens:128,timeout_ms:5000,last_status:'pending'};
 const calls=[],outbound=[];
 const module={exports:{}};
 const rest=async(path,init={})=>{
  calls.push({path,init});
  if(path.startsWith('rpc/')){if(reserveError)throw Error(reserveError);return ID;}
  if(path.startsWith('dev_ai_connections')||path.startsWith('dev_ai_connection_summaries')){
   if(init.method==='PATCH'||init.method==='POST'){row={...row,...JSON.parse(init.body)};return[row];}
   return[row];
  }
  if(path.startsWith('dev_ai_runs')&&init.method==='PATCH'){if(finalError)throw Error('database offline');return[{...JSON.parse(init.body)}];}
  return[];
 };
 const mockedClients={...clients,discoverModels:async()=>{outbound.push('discover');return{models:['model-returned-by-provider'],model_list_limited:false};},generate:async(connection)=>{outbound.push('generate:'+connection.model);return{text:'Resposta credential-for-tests',usage:{input_tokens:8,output_tokens:3}};},mcp:async(c,key,fn)=>fn({callTool:async()=>{outbound.push('call');return{content:[{type:'text',text:'resultado'}]};}},changedTool?row.tools.map(t=>({...t,digest:'changed'})):row.tools,AbortSignal.timeout(1000))};
 vm.runInNewContext(source,{module,exports:module.exports,Date,URL,AbortSignal,Buffer,require(name){
  if(name==='node:crypto')return{randomUUID};
  if(name==='./supabase')return{rest};
  if(name==='./ai-vault')return{seal:(_id,key)=>({cipher:'encrypted-'+key}),unseal:()=> 'credential-for-tests'};
  if(name==='./ai-network')return network;
  if(name==='./ai-clients')return mockedClients;
  if(name==='./rbac')return{requireSession:async()=>({id:ID,role,permissions}),hasPermission:require('../api/_lib/rbac').hasPermission};
  if(name==='./http')return{json:(res,status,data)=>{res.statusCode=status;res.data=JSON.parse(JSON.stringify(data));},body:async req=>req.body,sameOrigin:()=>origin,methodNotAllowed:res=>{res.statusCode=405;}};
  throw Error(name);
 }});
 return{...module.exports,calls,outbound,get row(){return row;},set row(v){row=v;}};
}
const runInput=()=>({id:ID,revision:REV,action:'generate',run_id:randomUUID(),confirmed:true,prompt:'Mensagem técnica de teste'});
test('cofre AES-GCM autentica a conexão e detecta alterações',()=>{
 const old=process.env.DEV_SESSION_SECRET;process.env.DEV_SESSION_SECRET='a'.repeat(40);
 try{const c=vault.seal(ID,'credential-for-tests');assert.equal(vault.unseal(ID,c),'credential-for-tests');assert.throws(()=>vault.unseal(REV,c));assert.throws(()=>vault.unseal(ID,{...c,tag:Buffer.alloc(16).toString('base64')}));assert.equal(JSON.stringify(c).includes('credential-for-tests'),false);}finally{if(old===undefined)delete process.env.DEV_SESSION_SECRET;else process.env.DEV_SESSION_SECRET=old;}
});
test('rede recusa IPs, HTTP, credenciais, parâmetros e destinos locais',()=>{
 for(const url of ['http://example.com','https://127.0.0.1','https://[::1]','https://169.254.169.254','https://example.local','https://example.com:444/mcp','https://user:pass@example.com','https://example.com/mcp?key=secret'])assert.throws(()=>network.endpoint(url));
 assert.equal(network.endpoint('https://api.openai.com/v1/models').hostname,'api.openai.com');
});
test('DNS misto ou privado é recusado antes de abrir conexão',async()=>{
 for(const addresses of [['127.0.0.1'],['10.0.0.1'],['8.8.8.8','192.168.1.1'],['169.254.1.2'],['100.64.0.1'],['::1'],['203.0.113.1']])await assert.rejects(network.resolvePublic('example.com',async()=>addresses),/PRIVATE_ENDPOINT/);
 assert.equal(await network.resolvePublic('example.com',async()=>['8.8.8.8']),'8.8.8.8');
});
test('socket usa somente o DNS validado, autenticação não vem dos argumentos e redirects são bloqueados',async()=>{
 let dnsCount=0,seen;
 const fake=status=>(url,opts,callback)=>{seen={url,opts};const req=new EventEmitter();req.write=()=>{};req.end=()=>queueMicrotask(()=>{const res=new PassThrough();res.statusCode=status;res.headers={'content-type':'application/json'};callback(res);res.end('{"data":[]}');});return req;};
 const make=status=>network.safeFetchFor('https://api.anthropic.com/v1/models',{secret:'credential-for-tests',auth:'api-key',resolve:async()=>{dnsCount++;return['8.8.8.8'];},request:fake(status)});
 const response=await make(200)('https://api.anthropic.com/v1/models',{headers:{'anthropic-version':'2023-06-01',Authorization:'wrong'}});assert.deepEqual(await response.json(),{data:[]});
 assert.equal(dnsCount,1);seen.opts.lookup('ignored',{},(error,ip,family)=>{assert.equal(ip,'8.8.8.8');assert.equal(family,4);});
 assert.equal(seen.opts.headers['x-api-key'],'credential-for-tests');assert.equal(seen.opts.headers.authorization,undefined);assert.equal(seen.opts.headers['anthropic-version'],'2023-06-01');
 await assert.rejects(make(302)('https://api.anthropic.com/v1/models'),/REDIRECT_DENIED/);
 await assert.rejects(make(200)('https://other.example.com'),/ENDPOINT_CHANGED/);
});
test('esquemas e payloads são limitados; regex e referências arbitrárias não são compiladas',()=>{
 assert.throws(()=>clients.schemaValidator({type:'string',pattern:'(a+)+$'}),/SCHEMA_UNSUPPORTED/);
 assert.throws(()=>clients.schemaValidator({$ref:'https://other.example/schema'}),/SCHEMA_UNSUPPORTED/);
 assert.throws(()=>clients.schemaValidator({$ref:'#/$defs/self',$defs:{self:{$ref:'#/$defs/self'}}}),/SCHEMA_UNSUPPORTED/);
 assert.throws(()=>clients.boundedJson(JSON.parse('{"__proto__":{}}')),/UNSAFE_PROPERTY/);
 const validate=clients.schemaValidator({type:'object',properties:{pattern:{type:'string'}},required:['pattern'],additionalProperties:false});
 assert.equal(validate({pattern:'termo'}).valid,true);assert.equal(validate({extra:1}).valid,false);
});
test('viewer lê metadados sem ciphertext e não configura; operator não ganha execução de IA implicitamente',async()=>{
 const b=backend({role:'viewer'}),res={};await b.handler({method:'GET'},res);assert.equal(res.statusCode,200);assert.equal(res.data.canManage,false);assert.equal(JSON.stringify(res.data).includes('ciphertext'),false);assert.equal(res.data.connections[0].key_configured,true);
 for(const role of ['viewer','operator']){const b=backend({role}),res={};await b.handler({method:'POST',body:runInput()},res);assert.equal(res.statusCode,403);assert.equal(b.outbound.length,0);}
 const cross=backend({origin:false}),r={};await cross.handler({method:'POST',body:runInput()},r);assert.equal(r.statusCode,403);
});
test('quota, idempotência e reserva indisponível impedem chamadas externas',async()=>{
 for(const error of ['DAILY_LIMIT','DUPLICATE_RUN','CONNECTION_BUSY','database unavailable']){const b=backend({reserveError:error});await assert.rejects(b.execute(runInput(),{id:ID}));assert.equal(b.outbound.length,0);}
});
test('execução exige modelo descoberto, conexão ativa, revisão e confirmação',async()=>{
 for(const change of ['paused','model','revision','confirmation']){const b=backend(),input=runInput();if(change==='paused')b.row.enabled=false;if(change==='model')b.row.models=[];if(change==='revision')input.revision=ID;if(change==='confirmation')input.confirmed=false;await assert.rejects(b.execute(input,{id:ID}));assert.equal(b.outbound.length,0);}
});
test('histórico contém apenas metadados e não persiste prompt nem resposta; resultado remove a credencial',async()=>{
 const b=backend(),input=runInput(),r=await b.execute(input,{id:ID});assert.equal(r.status,'succeeded');assert.equal(r.output.text.includes('credential-for-tests'),false);
 const persisted=JSON.stringify(b.calls);assert.equal(persisted.includes(input.prompt),false);assert.equal(persisted.includes('Resposta'),false);assert.equal(persisted.includes('credential-for-tests'),false);assert.ok(persisted.includes('input_tokens'));
});
test('falha no registro final não declara conclusão nem repete a geração',async()=>{
 const b=backend({finalError:true});await assert.rejects(b.execute(runInput(),{id:ID}),/RUN_RESULT_UNKNOWN/);assert.equal(b.outbound.length,1);
});
test('troca de endereço invalida catálogo/autorização; provedor é imutável',()=>{
 const b=backend(),c={...b.row,kind:'mcp',endpoint:'https://old.example.com/mcp',tools:[{name:'x'}],approved_tools:{x:'hash'}};
 const r=b.validate({kind:'mcp',name:'MCP técnico',endpoint:'https://new.example.com/mcp',auth_mode:'none'},c,{id:ID});assert.equal(r.tools.length,0);assert.equal(Object.keys(r.approved_tools).length,0);
 assert.throws(()=>b.validate({kind:'openai',name:'Novo'},c,{id:ID}),/PROVIDER_IMMUTABLE/);
});
test('mudança da ferramenta entre autorização e chamada bloqueia execução',async()=>{
 const b=backend({changedTool:true}),tool=clients.normalizeTool({name:'echo',inputSchema:{type:'object',properties:{},additionalProperties:false}});
 b.row={...b.row,kind:'mcp',tools:[tool],approved_tools:{echo:tool.digest}};
 const r=await b.execute({...runInput(),action:'mcp_call',tool:'echo',arguments:{}},{id:ID});assert.equal(r.status,'failed');assert.equal(r.error_code,'TOOL_CHANGED');assert.equal(b.outbound.length,0);
});
test('SDK oficial faz descoberta e chamada reais por Streamable HTTP, inclusive SSE',async()=>{
 const {McpServer,createMcpHandler,fromJsonSchema}=await import('@modelcontextprotocol/server');
 for(const responseMode of ['json','sse']){
  let executions=0;
  const handler=createMcpHandler(()=>{const server=new McpServer({name:'integration-test',version:'1'});server.registerTool('echo',{inputSchema:fromJsonSchema({type:'object',properties:{message:{type:'string'}},required:['message'],additionalProperties:false})},async({message})=>{executions++;return{content:[{type:'text',text:message}]};});return server;},{responseMode});
  const result=await clients.mcp({endpoint:'https://mcp.example.com/mcp',timeout_ms:5000,auth_mode:'none'},'',async(client,tools,signal)=>{assert.equal(tools.length,1);assert.equal(tools[0].name,'echo');return client.callTool({name:'echo',arguments:{message:'round-trip'}},{signal,timeout:5000});},()=>async(url,init)=>handler.fetch(new Request(url,init)));
  assert.equal(result.content[0].text,'round-trip');assert.equal(executions,1);await handler.close();
 }
});

test('manual model override requires discovered model and is accounted under selected target',async()=>{
 const b=backend();
 b.row.models=['model-returned-by-provider','claude-custom-validated'];
 const success=await b.execute({...runInput(),model_override:'claude-custom-validated'},{id:ID});
 assert.equal(success.status,'succeeded');
 assert.ok(b.outbound.includes('generate:claude-custom-validated'));
 const reservation=b.calls.find(x=>x.path==='rpc/dev_ai_reserve_run');
 assert.equal(JSON.parse(reservation.init.body).p_target,'claude-custom-validated');
 const rejected=backend();
 await assert.rejects(rejected.execute({...runInput(),model_override:'unlisted-model'},{id:ID}),/MODEL_NOT_DISCOVERED/);
 assert.equal(rejected.outbound.length,0);
});

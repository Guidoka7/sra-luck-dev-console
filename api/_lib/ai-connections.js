const {randomUUID}=require('node:crypto');
const {json,body,sameOrigin,methodNotAllowed}=require('./http');
const {requireSession,hasPermission}=require('./rbac');
const {rest}=require('./supabase');
const {seal,unseal}=require('./ai-vault');
const {endpoint,failure}=require('./ai-network');
const clients=require('./ai-clients');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const META='id,name,kind,endpoint,auth_mode,model,enabled,daily_limit,max_output_tokens,timeout_ms,revision,models,tools,approved_tools,last_status,last_check_at,last_error_code,model_list_limited,created_at,updated_at';
function fail(code,status=400){throw failure(code,status);}
function id(value){if(!UUID.test(String(value||'')))fail('INVALID_ID');return value;}
function integer(value,fallback,min,max){const n=value==null?fallback:Number(value);if(!Number.isInteger(n)||n<min||n>max)fail('INVALID_LIMIT');return n;}
function publicRow(row){const safe=Object.fromEntries([...META.split(','),'tool_count','model_count','approved_count'].filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));return {...safe,key_configured:Boolean(row.secret_cipher||row.key_configured),connectionState:!row.enabled?'paused':row.last_status==='verified'&&row.last_check_at&&Date.now()-Date.parse(row.last_check_at)<86400000?'verified':row.last_status==='error'?'error':'pending'};}
function redact(value,secret){if(typeof value==='string')return value.split(secret).join('[credencial removida]');if(Array.isArray(value))return value.map(v=>redact(v,secret));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[redact(k,secret),redact(v,secret)]));return value;}
async function get(connectionId){const rows=await rest('dev_ai_connections?id=eq.'+id(connectionId)+'&limit=1');if(!rows?.[0])fail('CONNECTION_NOT_FOUND',404);return rows[0];}
async function update(c,patch){const rows=await rest('dev_ai_connections?id=eq.'+id(c.id)+'&revision=eq.'+id(c.revision),{method:'PATCH',body:JSON.stringify({...patch,revision:randomUUID(),updated_at:new Date().toISOString()})});if(!rows?.[0])fail('CONNECTION_CHANGED',409);return rows[0];}
function validate(input,previous,actor) {
  const kind=String(input.kind||'');if(!['openai','anthropic','mcp'].includes(kind))fail('INVALID_PROVIDER');
  if(previous&&previous.kind!==kind)fail('PROVIDER_IMMUTABLE');
  const name=String(input.name||'').trim();if(name.length<2||name.length>80)fail('INVALID_NAME');
  const url=kind==='mcp'?endpoint(String(input.endpoint||'')).href:clients.ROOTS[kind];
  const auth=kind==='openai'?'bearer':kind==='anthropic'?'api-key':String(input.auth_mode||'none');if(!['none','bearer','api-key'].includes(auth))fail('INVALID_AUTH');
  const secret=String(input.secret||'').trim();if(secret&&(secret.length<8||secret.length>16000||/[\r\n]/.test(secret)))fail('INVALID_KEY');
  const model=kind==='mcp'?null:String(input.model||'').trim()||null;if(model&&!/^[A-Za-z0-9_.:/-]{1,160}$/.test(model))fail('INVALID_MODEL');
  const connectionId=previous?.id||randomUUID();
  const reset=!previous||previous.endpoint!==url||previous.auth_mode!==auth||Boolean(secret)||input.remove_key===true;
  const cipher=auth==='none'||input.remove_key===true?null:secret?seal(connectionId,secret):previous?.secret_cipher||null;
  return {id:connectionId,name,kind,endpoint:url,auth_mode:auth,secret_cipher:cipher,model,enabled:input.enabled===true,
    daily_limit:integer(input.daily_limit,20,1,500),max_output_tokens:integer(input.max_output_tokens,512,64,8192),timeout_ms:integer(input.timeout_ms,20000,3000,30000),updated_by:actor.id,
    ...(reset?{last_status:'pending',last_check_at:null,last_error_code:null,models:[],tools:[],approved_tools:{}}:{})};
}
async function save(input,actor){
  const previous=input.id?await get(input.id):null;
  if(previous&&input.revision!==previous.revision)fail('CONNECTION_CHANGED',409);
  const row=validate(input,previous,actor);
  if(previous){delete row.id;return publicRow(await update(previous,row));}
  const rows=await rest('dev_ai_connections',{method:'POST',body:JSON.stringify({...row,created_by:actor.id})});
  if(!rows?.[0])fail('PERSISTENCE_FAILED',503);return publicRow(rows[0]);
}
async function approve(input,actor){
  const c=await get(input.id);if(input.revision!==c.revision)fail('CONNECTION_CHANGED',409);
  if(c.kind!=='mcp')fail('ACTION_DENIED');
  const tool=c.tools.find(t=>t.name===input.tool&&t.digest===input.digest);if(!tool)fail('TOOL_CHANGED',409);
  const approved={...c.approved_tools};
  if(input.allowed===true){clients.schemaValidator(tool.inputSchema);approved[tool.name]=tool.digest;}else delete approved[tool.name];
  return publicRow(await update(c,{approved_tools:approved,updated_by:actor.id}));
}
const SAFE_ERRORS=new Set(['TIMEOUT','NETWORK_ERROR','UPSTREAM_HTTP','REDIRECT_DENIED','RESPONSE_TOO_LARGE','PRIVATE_ENDPOINT','ENDPOINT_CHANGED','INVALID_RESPONSE','KEY_REQUIRED','NO_TEXT_RESPONSE','SCHEMA_UNSUPPORTED','TOOL_CHANGED','TOOL_DENIED','INVALID_ARGUMENTS','TOOL_ERROR','CONNECTION_CHANGED','PAYLOAD_TOO_LARGE','PAYLOAD_TOO_COMPLEX','TOOL_CATALOG_TOO_LARGE','DUPLICATE_TOOL','INVALID_TOOL']);
function errorCode(e){return SAFE_ERRORS.has(e.code)?e.code:'REMOTE_OPERATION_FAILED';}
async function execute(input,actor){
  const c=await get(input.id);if(input.revision!==c.revision)fail('CONNECTION_CHANGED',409);
  const action=input.action,runId=id(input.run_id),selectedModel=action==='generate'?String(input.model_override||c.model||''):c.model,target=action==='mcp_call'?String(input.tool||''):selectedModel;
  if(action!=='discover'&&(!c.enabled||input.confirmed!==true))fail('CONFIRMATION_REQUIRED');
  let tool=null;
  if(action==='generate'){
    if(c.kind==='mcp'||!selectedModel||!/^[A-Za-z0-9_.:/-]{1,160}$/.test(selectedModel))fail('MODEL_REQUIRED');
    if(typeof input.prompt!=='string'||!input.prompt.trim()||input.prompt.length>8000)fail('INVALID_PROMPT');
    if(!c.models.includes(selectedModel))fail('MODEL_NOT_DISCOVERED');
  }else if(action==='mcp_call'){
    tool=c.tools.find(t=>t.name===target);if(c.kind!=='mcp'||!tool||c.approved_tools[target]!==tool.digest)fail('TOOL_DENIED',403);
    if(!input.arguments||typeof input.arguments!=='object'||Array.isArray(input.arguments)||!clients.schemaValidator(tool.inputSchema)(input.arguments).valid)fail('INVALID_ARGUMENTS');
  }else if(action!=='discover')fail('ACTION_DENIED');
  // A falha da reserva impede a chamada; idempotência e limites não dependem da memória da Function.
  try{await rest('rpc/dev_ai_reserve_run',{method:'POST',body:JSON.stringify({p_connection:c.id,p_actor:actor.id,p_run:runId,p_revision:c.revision,p_action:action,p_target:target})});}
  catch(e){const known=['CONNECTION_BUSY','DAILY_LIMIT','DUPLICATE_RUN','CONNECTION_CHANGED','CONNECTION_PAUSED'];const code=known.find(x=>String(e.message).includes(x));fail(code||'PERSISTENCE_FAILED',code?409:503);}
  const start=Date.now();let output=null,usage={},outcome='succeeded',code=null,http=null,secret='';
  try {
    secret=unseal(c.id,c.secret_cipher);if(c.auth_mode!=='none'&&!secret)fail('KEY_REQUIRED');
    if(action==='discover'){
      const discovered=c.kind==='mcp'?await clients.mcp(c,secret,async(_client,tools)=>({tools,models:[]})):await clients.discoverModels(c,secret);
      const approved=Object.fromEntries(Object.entries(c.approved_tools).filter(([name,hash])=>discovered.tools?.some(t=>t.name===name&&t.digest===hash)));
      await update(c,{...discovered,approved_tools:c.kind==='mcp'?approved:{},last_status:'verified',last_check_at:new Date().toISOString(),last_error_code:null,updated_by:actor.id});
      output={verified:true,tool_count:discovered.tools?.length||0,model_count:discovered.models?.length||0};
    }else if(action==='generate'){
      const result=await clients.generate({...c,model:selectedModel},secret,input.prompt.trim());usage=result.usage;output={text:result.text,provider_status:result.provider_status};
    }else {
      output=await clients.mcp(c,secret,async(client,tools,signal)=>{
        const current=tools.find(t=>t.name===target);
        if(!current||current.digest!==tool.digest)fail('TOOL_CHANGED',409);
        const result=await client.callTool({name:target,arguments:input.arguments},{signal,timeout:c.timeout_ms});
        if(result.isError)fail('TOOL_ERROR',502);
        return {result:JSON.stringify(secret?redact(result,secret):result).slice(0,32000)};
      });
    }
  } catch(e) {
    outcome=['TIMEOUT'].includes(e.code)||e.name==='AbortError'?'unknown':'failed';code=errorCode(e);http=Number.isInteger(e.status)?e.status:null;
    if(action==='discover')await update(c,{last_status:'error',last_check_at:new Date().toISOString(),last_error_code:code,updated_by:actor.id}).catch(()=>{});
  }
  const duration=Date.now()-start;
  // Se o armazenamento falhar após uma chamada externa, o resultado é desconhecido e nunca é repetido automaticamente.
  try{const rows=await rest('dev_ai_runs?id=eq.'+runId+'&status=eq.running',{method:'PATCH',body:JSON.stringify({status:outcome,finished_at:new Date().toISOString(),duration_ms:duration,error_code:code,http_status:http,input_tokens:Number.isSafeInteger(usage.input_tokens)?usage.input_tokens:null,output_tokens:Number.isSafeInteger(usage.output_tokens)?usage.output_tokens:null})});if(!rows?.[0])fail('PERSISTENCE_FAILED',503);}
  catch{fail('RUN_RESULT_UNKNOWN',503);}
  if(secret&&output)output=redact(output,secret);
  return {run_id:runId,status:outcome,duration_ms:duration,error_code:code,http_status:http,usage,...(outcome==='succeeded'?{output}:{} )};
}
async function list(actor){
  const [connections,runs,events]=await Promise.all([rest('dev_ai_connection_summaries?order=created_at.asc&limit=100'),hasPermission(actor,'audit.view')?rest('dev_ai_runs?order=started_at.desc&limit=60'):null,hasPermission(actor,'audit.view')?rest('dev_ai_connection_events?order=created_at.desc&limit=40'):null]);
  return {ok:true,connections:connections.map(publicRow),runs,events,canManage:hasPermission(actor,'connectors.manage'),canExecute:hasPermission(actor,'ai.execute'),serverTime:new Date().toISOString()};
}
const MESSAGES={CONNECTION_CHANGED:'A configuração mudou. Atualize antes de continuar.',CONNECTION_BUSY:'Há uma operação em andamento nesta conexão.',DAILY_LIMIT:'Limite diário de operações atingido (reinicia à meia-noite UTC).',DUPLICATE_RUN:'Esta operação já foi registrada e não será repetida.',PERSISTENCE_FAILED:'Não foi possível persistir a operação. Nenhuma nova chamada foi autorizada.',RUN_RESULT_UNKNOWN:'A chamada pode ter sido executada, mas o registro final não foi confirmado. Não repita automaticamente.',CONFIRMATION_REQUIRED:'Ative a conexão e confirme o envio.',TOOL_DENIED:'Ferramenta não autorizada.',MODEL_NOT_DISCOVERED:'Teste a conexão e selecione um modelo retornado pelo provedor.',KEY_REQUIRED:'Cadastre a credencial no cofre.',SCHEMA_UNSUPPORTED:'Esquema não suportado com segurança. Revise a ferramenta antes de autorizar.'};
async function handler(req,res){
  if(!['GET','POST'].includes(req.method))return methodNotAllowed(res,['GET','POST']);
  if(req.method==='POST'&&!sameOrigin(req))return json(res,403,{erro:'Origem não autorizada.'});
  const actor=await requireSession(req,res,'integrations.view');if(!actor)return;
  try {
    if(req.method==='GET')return json(res,200,req.query?.id?{ok:true,connection:publicRow(await get(req.query.id))}:await list(actor));
    const input=await body(req,65536);clients.boundedJson(input,65536);
    const allowed=['save','approve','discover','generate','mcp_call'];if(!allowed.includes(input.action))fail('ACTION_DENIED');
    const permission=['generate','mcp_call'].includes(input.action)?'ai.execute':'connectors.manage';
    if(!hasPermission(actor,permission)){await rest('dev_audit_logs',{method:'POST',body:JSON.stringify({actor_user_id:actor.id,action:'ai.permission_denied',resource:'ai_connections',details:{permission,action:input.action}})}).catch(()=>{});return json(res,403,{erro:'Sem permissão para esta operação.',permission});}
    const result=input.action==='save'?{connection:await save(input,actor)}:input.action==='approve'?{connection:await approve(input,actor)}:await execute(input,actor);
    return json(res,200,{ok:true,...result});
  }catch(e){const status=Number.isInteger(e.status)&&e.status>=400&&e.status<600?e.status:503;const code=typeof e.code==='string'?e.code:'AI_UNAVAILABLE';return json(res,status,{ok:false,codigo:code,erro:MESSAGES[code]||'Não foi possível concluir. Confira a configuração e o código do erro.'});}
}
module.exports={handler,validate,publicRow,execute,approve,list,save,META};

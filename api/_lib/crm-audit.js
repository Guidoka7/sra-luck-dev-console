'use strict';
// Auditoria determinística, somente leitura. IA/MCP não executa ações no RD.
// Não inferir paridade RD -> cadastro: o endpoint existente expõe progresso,
// mas não fornece a lista integral de IDs elegíveis e IDs importados.
const { createHash, randomUUID } = require('node:crypto');
const { json, sameOrigin, methodNotAllowed } = require('./http');
const { requireSession, hasPermission } = require('./rbac');
const { rest, audit } = require('./supabase');
const { sraConnection } = require('./sra-config');

const JOB='crm.sync.audit';
const ENDPOINTS=[
  '/api/admin/integrations/rd-station/importacoes/progresso',
  '/api/admin/integrations/rd-station/importacoes?limite=20'
];
const LIMIT=192*1024;
const SPECIALISTS_ENDPOINT='/api/admin/integrations/rd-station/importacoes/especialistas';
const specialists=require('./crm-specialists');

function localDay(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'})
   .formatToParts(now);
 const map=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return map.year+'-'+map.month+'-'+map.day;
}
function dayId(day){
 const h=createHash('sha256').update('sra-luck:'+JOB+':'+day).digest('hex').slice(0,32).split('');
 h[12]='5'; h[16]='8'; // UUID estável para impedir execução diária duplicada.
 return h.slice(0,8).join('')+'-'+h.slice(8,12).join('')+'-'+h.slice(12,16).join('')+'-'+h.slice(16,20).join('')+'-'+h.slice(20).join('');
}
function error(code){const e=new Error(code);e.code=code;return e;}
function safeInt(v){return Number.isSafeInteger(v)&&v>=0?v:null;}
function evaluate(progresso,lista,now=new Date()){
 if(!progresso||typeof progresso!=='object'||Array.isArray(progresso)||
    !lista||typeof lista!=='object'||Array.isArray(lista)||
    !Array.isArray(progresso.funis)||!Array.isArray(lista.importacoes)||
    lista.disponivel!==true)throw error('CRM_EVIDENCE_INCOMPLETE');
 const pendencias=[];
 if(progresso.ativo!==true)pendencias.push('SINCRONIZACAO_PAUSADA');
 if(progresso.configuracaoAlterada===true)pendencias.push('SELECAO_ALTERADA');
 if(progresso.importacaoIniciada!==true)pendencias.push('PASSADA_NAO_INICIADA');
 else if(progresso.passadaConcluida!==true)pendencias.push('PASSADA_INCOMPLETA');
 if(progresso.configurados===0||progresso.funis.length===0)pendencias.push('SEM_FUNIS');
 if(safeInt(progresso.configurados)!==progresso.funis.length)pendencias.push('FUNIS_INCONSISTENTES');
 if(safeInt(progresso.lidas)===null||safeInt(progresso.execucoes)===null)pendencias.push('PROGRESSO_INCOMPLETO');
 if(progresso.funis.some(f=>!['lido','em_andamento','aguardando','nao_iniciado','reinicio_pendente'].includes(f.estado)))pendencias.push('ETAPA_DESCONHECIDA');
 const latest=lista.importacoes[0]||null;
 const limite=now.getTime()-24*60*60*1000;
 const recentes=lista.importacoes.filter(r=>Number.isFinite(Date.parse(r.iniciado_em))&&Date.parse(r.iniciado_em)>=limite);
 const falhas=recentes.filter(r=>['erro','failed','falhou'].includes(String(r.status).toLowerCase())||r.erro);
 if(falhas.length)pendencias.push('FALHAS_RECENTES');
 if(!latest)pendencias.push('SEM_EXECUCOES');
 else {
  const lastAt=Date.parse(latest.iniciado_em);
  if(!Number.isFinite(lastAt)||lastAt>now.getTime()+5*60*1000)pendencias.push('DATA_EXECUCAO_INVALIDA');
  else if(now.getTime()-lastAt>48*60*60*1000)pendencias.push('SEM_EXECUCAO_RECENTE');
  if(['erro','failed','falhou'].includes(String(latest.status).toLowerCase())||latest.erro)pendencias.push('ULTIMA_EXECUCAO_FALHOU');
 }
 const revisao=safeInt(lista.aguardandoRevisao);
 if(revisao===null)pendencias.push('REVISAO_NAO_VERIFICADA');
 else if(revisao>0)pendencias.push('REVISAO_PENDENTE');
 const completed=progresso.passadaConcluida===true&&!progresso.configuracaoAlterada;
 // Métricas são de LEITURA, não equivalem a contatos importados.
 return {
  status:pendencias.length?'warning':'ok',
  problemas:[...new Set(pendencias)],
  leitura:{
   funis_selecionados:safeInt(progresso.configurados),funis_lidos:progresso.funis.filter(f=>f.estado==='lido').length,
   passada_concluida:completed,configuracao_alterada:progresso.configuracaoAlterada===true,
   negocios_lidos:safeInt(progresso.lidas),execucoes_paginadas:safeInt(progresso.execucoes),
   importacoes_ultimas_24h:recentes.length,importacoes_com_erro_ultimas_24h:falhas.length,
   aguardando_revisao:revisao,ultimo_status:latest?String(latest.status||'desconhecido').slice(0,40):null,
   ultima_execucao_em:latest&&Number.isFinite(Date.parse(latest.iniciado_em))?latest.iniciado_em:null
  },
  paridade:{
   comprovada:false,rd_elegiveis:null,importados_correspondentes:null,ausentes:null,duplicados:null,
   fechamento_e_modalidade_por_id:null,justificativa:'API atual fornece progresso e execuções, não reconciliação por ID entre negociações elegíveis do RD e cadastro. Não declarar 100%.'
  },
  origem:'Sra. Luck /api/admin/integrations/rd-station/importacoes (somente leitura)',
  verificado_em:now.toISOString()
 };
}
async function readJson(conn,path,fetcher=fetch){
 const url=conn.base+path;
 const response=await fetcher(url,{method:'GET',headers:{Accept:'application/json','x-dev-console-token':conn.token,
   'x-dev-actor-id':'crm-audit','x-dev-actor-role':'viewer'},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(13000)});
 if(response.status>=300&&response.status<400)throw error('CRM_REDIRECT_DENIED');
 if(!response.ok)throw error('CRM_UPSTREAM_HTTP_'+response.status);
 if(!String(response.headers.get('content-type')||'').toLowerCase().includes('application/json'))throw error('CRM_RESPONSE_INVALID');
 const n=Number(response.headers.get('content-length'));
 if(Number.isFinite(n)&&n>LIMIT)throw error('CRM_RESPONSE_TOO_LARGE');
 let size=0,chunks=[];
 if(!response.body)throw error('CRM_RESPONSE_INVALID');
 const reader=response.body.getReader();
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>LIMIT)throw error('CRM_RESPONSE_TOO_LARGE');chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>{});}
 const raw=Buffer.concat(chunks.map(x=>Buffer.from(x))).toString('utf8');
 try{return JSON.parse(raw);}catch{throw error('CRM_RESPONSE_INVALID');}
}
async function capture(fetcher=fetch){
 const conn=await sraConnection();
 if(!conn.base||!conn.token||conn.legacy||conn.invalid)throw error('CRM_CONNECTOR_UNAVAILABLE');
 // As duas rotas têm escopo fixo e não escrevem no aplicativo, no CRM ou nas clientes.
 const [progresso,lista]=await Promise.all(ENDPOINTS.map(path=>readJson(conn,path,fetcher)));
 const result=evaluate(progresso,lista);
 // Older or unavailable upstream never turns missing specialist evidence into zero findings.
 result.especialistas=specialists.sanitize(await readJson(conn,SPECIALISTS_ENDPOINT,fetcher).catch(()=>null));
 return result;
}
async function run({automatic=false,actor=null,dependencies={}}={}){
 const db=dependencies.rest||rest;
 const id=automatic?dayId(localDay()):randomUUID();
 const started=Date.now();
 let inserted;
 try{
  inserted=await db('dev_job_runs',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},
   body:JSON.stringify({id,agent_key:'integracoes',job_key:JOB,run_id:automatic?localDay():id,status:'running',details:{modo:automatic?'diario':'manual',comprovacao:'pendente'}})});
 }catch(e){throw error('CRM_AUDIT_STORAGE_UNAVAILABLE');}
 if(!Array.isArray(inserted))throw error('CRM_AUDIT_STORAGE_UNAVAILABLE');
 if(!inserted.length)return {ok:true,ja_executada:true,data:localDay(),id}; // chave diária já foi usada
 let result=null,code=null;
 try{result=await (dependencies.capture||capture)();}
 catch(e){code=String(e?.code||'CRM_AUDIT_FAILED').replace(/[^A-Z0-9_]/g,'').slice(0,56)||'CRM_AUDIT_FAILED';}
 const status=code?'failed':result.status;
 const details=code?{modo:automatic?'diario':'manual',error_code:code,paridade_comprovada:false}:
    {modo:automatic?'diario':'manual',...result};
 const updated=await db('dev_job_runs?id=eq.'+id+'&status=eq.running',{
   method:'PATCH',body:JSON.stringify({status,finished_at:new Date().toISOString(),duration_ms:Date.now()-started,
     processed_count:result?.leitura?.negocios_lidos??null,success_count:code?0:1,failure_count:code?1:0,details})});
 if(!Array.isArray(updated)||!updated.length)throw error('CRM_AUDIT_RESULT_UNKNOWN');
 return {ok:!code,id,status,details};
}
async function history(){
 const rows=await rest('dev_job_runs?job_key=eq.'+JOB+'&select=id,status,started_at,finished_at,details&order=started_at.desc&limit=31',{method:'GET'});
 return {ok:true,job_key:JOB,agendamento:'Diariamente, 11:15 UTC (08:15 Brasília, sujeito à janela de execução da Vercel)',
  rows,capacidade:'Apenas progresso e eventos do RD; reconciliação independente de IDs ainda não disponível.'};
}
async function handler(req,res,cronAuthorized){
 if(!['GET','POST'].includes(req.method))return methodNotAllowed(res,['GET','POST']);
 if(req.method==='GET'&&await cronAuthorized(req)){
  try{const result=await run({automatic:true});return json(res,result.ok?200:503,result);}
  catch{return json(res,503,{ok:false,codigo:'CRM_AUDIT_RUN_FAILED'});}
 }
 if(req.method==='POST'&&!sameOrigin(req))return json(res,403,{erro:'Origem não autorizada.'});
 const actor=await requireSession(req,res,req.method==='GET'?'audit.view':'agents.run');if(!actor)return;
 try{
  if(req.method==='GET')return json(res,200,{...await history(),canRun:hasPermission(actor,'agents.run')});
  const result=await run({actor});
  await audit({actor_user_id:actor.id,action:'crm.audit.manual',resource:'rd_station',details:{run_id:result.id,status:result.status||'duplicado',readonly:true}});
  return json(res,result.ok?200:503,result);
 }
 catch{return json(res,503,{ok:false,codigo:'CRM_AUDIT_UNAVAILABLE'});}
}
module.exports={JOB,ENDPOINTS,SPECIALISTS_ENDPOINT,localDay,dayId,evaluate,readJson,capture,run,history,handler};

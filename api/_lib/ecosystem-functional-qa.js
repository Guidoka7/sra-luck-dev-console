'use strict';
const crypto=require('crypto');
const {rest}=require('./supabase');
const {sraFetch}=require('./problems');
const {sraConnection}=require('./sra-config');
const {SPEC}=require('./ecosystem-catalog');
const {hasPermission}=require('./rbac');
const VERSION=1;
const CASES={
 source_contract:{label:'Reconsultar contrato e evidências reais do módulo',nodes:Object.keys(SPEC),permission:'infrastructure.view',scope:'contract'},
 client_session_denial:{label:'Testar bloqueio anônimo e cookie inválido no Login e Perfil',nodes:['cliente-login'],permission:'app.inspect',scope:'security_boundary'},
 configuration_change:{label:'Gravar alteração desejada e reler configuração',nodes:Object.keys(SPEC).filter(id=>SPEC[id].configuration),permission:'agents.run',scope:'configuration'},
 audit_roundtrip:{label:'Gravar e reler auditoria com ator e identificador',nodes:['sec-auditoria'],permission:'agents.run',scope:'module'},
 rd_connection:{label:'Autenticar na API real do RD Station',nodes:['int-rd','admin-comercial','mkt-funil','mkt-atribuicao'],permission:'integrations.manage',scope:'connection'},
 rd_catalog:{label:'Conferir catálogo persistido de funis e etapas do RD',nodes:['int-rd','admin-comercial','mkt-funil','mkt-atribuicao'],permission:'agents.run',scope:'catalog'},
 gemini_models:{label:'Autenticar e consultar modelos reais da Gemini',nodes:['int-gemini'],permission:'integrations.manage',scope:'connection'},
 conta_azul_connection:{label:'Autenticar na empresa conectada à Conta Azul',nodes:['int-ca','fin-ca'],permission:'integrations.manage',scope:'connection'}
};
function plan(id){
 const spec=SPEC[id];if(!spec)return null;
 const scenarios=Object.entries(CASES).filter(([,c])=>c.nodes.includes(id)).map(([key,c])=>({id:key,label:c.label,permission:c.permission,scope:c.scope,executable:key!=='configuration_change'}));
 const requirements=spec.functions.map(name=>({label:name,status:'pending',evidenceRequired:'Resultado real da operação e conferência na fonte; leitura de contrato não aprova esta função.'}));
 if(spec.configuration)requirements.push({label:'QA de alteração: '+spec.configuration.title,status:'pending',evidenceRequired:'Gravar uma alteração desejada, recarregar e conferir o fluxo afetado. Não há mudança de regras automática para produzir um resultado verde.'});
 requirements.push({label:'Aceite funcional de '+spec.title,status:'pending',evidenceRequired:spec.next});
 return{scenarios,requirements,note:id==='cliente-login'?
  'QA automático disponível para proteção de sessão anônima e cookie inválido. Login válido, expiração e isolamento de duas contas exigem contas QA separadas e evidência E2E; HTTP 200 não aprova todo o módulo.':
  'Os cenários executáveis têm alcance restrito ao escopo indicado. Configuração, conexão e consulta de contrato não homologam todo o fluxo.'};
}
const stamp=()=>new Date().toISOString();
// Solicitações deliberadamente ANÔNIMAS. Nunca encaminhar credenciais M2M,
// cookies administrativos ou sessões reais de clientes a estes probes.
async function anonymousClientProbe(base,path,cookie){
 const url=new URL(path,base);
 if(!/^https:$/.test(url.protocol)||url.origin!==new URL(base).origin)throw Error('Origem do app inválida.');
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 const headers={Accept:'application/json'};
 if(cookie)headers.Cookie='cliente_session='+cookie;
 try{
  const response=await fetch(url.toString(),{method:'GET',headers,signal:ctrl.signal,
   cache:'no-store',redirect:'manual',credentials:'omit'});
  const data=await response.json().catch(()=>null);
  return{status:response.status,autenticado:data?.autenticado,
   containsClienteId:Boolean(data&&Object.hasOwn(data,'clienteId')),
   noStore:/\bno-store\b/i.test(response.headers.get('cache-control')||'')};
 }finally{clearTimeout(timer)}
}

async function run(node,scenario,actor){
 const definition=Object.hasOwn(CASES,scenario)?CASES[scenario]:null;
 if(!definition||!definition.nodes.includes(node)||scenario==='configuration_change')return{ok:false,status:400,erro:'Cenário não autorizado para este módulo.'};
 if(!hasPermission(actor,definition.permission))return{ok:false,status:403,erro:'Sem permissão para executar este cenário.'};
 const conn=await sraConnection();
 const report={node,scenario,label:definition.label,scope:definition.scope,runnerVersion:VERSION,target:conn.base||null,startedAt:stamp(),finishedAt:null,passed:false,steps:[],moduleApproved:false};
 const step=(label,passed,detail)=>report.steps.push({label,passed:passed===true,detail});
 try{
  if(scenario==='source_contract'){
   // Explicit, non-mutating scenario for all 66 canonical IDs. A successful
   // probe records only contract evidence and NEVER approves functional E2E.
   const {inspectNode}=require('./ecosystem-modules');
   const inspected=await inspectNode(node,{id:actor.id,role:actor.role});
   const items=Array.isArray(inspected?.checks)?inspected.checks:[];
   step('Módulo cadastrado no contrato allowlist',inspected?.ok===true&&inspected.node===node,
    'Consulta à fonte do módulo e verificação de identificação.');
   step('Todas as verificações específicas responderam',inspected?.contractVerified===true&&items.length>0,
    'Fontes consultadas: '+items.length+'; respostas confirmadas: '+items.filter(x=>x.state==='responsive').length+
    '. Resposta HTTP isolada ou credencial presente não equivale a homologação.');
  }else if(scenario==='client_session_denial'){
   if(!conn.base)throw Error('Conector React sem URL base.');
   const noCookie=await anonymousClientProbe(conn.base,'/api/cliente/session');
   step('Sessão anônima negada',noCookie.status===200&&noCookie.autenticado===false&&!noCookie.containsClienteId,
    'GET /api/cliente/session sem cookie · HTTP '+noCookie.status+' · autenticado=false exigido.');
   step('Sessão não armazenável em cache público',noCookie.noStore,
    'Cache-Control no-store exigido na leitura de sessão.');
   const tampered=await anonymousClientProbe(conn.base,'/api/cliente/session',
    'qa-invalid-'+crypto.randomUUID()+'.invalid-signature');
   step('Cookie forjado não autentica',tampered.status===200&&tampered.autenticado===false&&!tampered.containsClienteId,
    'Cookie sintético com assinatura inválida · HTTP '+tampered.status+'.');
   const protectedPhoto=await anonymousClientProbe(conn.base,'/api/cliente/perfil/foto');
   step('Foto de perfil privada exige sessão',protectedPhoto.status===401,
    'GET /api/cliente/perfil/foto sem cookie · HTTP '+protectedPhoto.status+'. Nenhuma imagem ou dado pessoal acessado.');
   const tamperedPhoto=await anonymousClientProbe(conn.base,'/api/cliente/perfil/foto',
    'qa-invalid-'+crypto.randomUUID()+'.invalid-signature');
   step('Cookie forjado não acessa perfil',tamperedPhoto.status===401,
    'GET /api/cliente/perfil/foto com assinatura inválida · HTTP '+tamperedPhoto.status+'.');
  }else if(scenario==='audit_roundtrip'){
   const marker=crypto.randomUUID();
   const rows=await rest('dev_audit_logs',{method:'POST',body:JSON.stringify({actor_user_id:actor.id,action:'ecosystem.qa.audit_probe',resource:'ecosystem',resource_id:marker,details:{marker,runnerVersion:VERSION}})});
   const row=rows?.[0];step('Gravação real no banco',Boolean(row?.id),'Registro criado na auditoria técnica.');
   if(row?.id){
    const saved=await rest('dev_audit_logs?id=eq.'+encodeURIComponent(row.id)+'&select=id,actor_user_id,action,resource_id,details,created_at',{method:'GET'});
    const x=saved?.[0];
    step('Releitura independente por ID',x?.id===row.id,'ID persistido: '+row.id);
    step('Ator, ação e identificador',x?.actor_user_id===actor.id&&x?.action==='ecosystem.qa.audit_probe'&&x?.resource_id===marker&&x?.details?.marker===marker,'Ator autenticado e identificador conferidos no registro relido.');
    step('Carimbo de tempo do banco',Number.isFinite(Date.parse(x?.created_at))&&Math.abs(Date.now()-Date.parse(x.created_at))<120000,'Hora registrada pelo banco: '+(x?.created_at||'ausente'));
   }
  }else if(scenario==='rd_catalog'){
   const path='/api/admin/integrations/rd-station/opcoes';
   const r=await sraFetch(path,{method:'GET',actor:{id:actor.id,role:'viewer'},timeoutMs:20000});
   step('Catálogo real acessível',r.ok,'HTTP '+(r.status||'rede')+' · '+path);
   const catalog=r.data?.catalogo;
   step('Frescor do catálogo de origem',catalog?.vencido===false&&Number.isFinite(Date.parse(catalog?.atualizadoEm))&&!catalog?.erro,'Origem: '+(catalog?.origem||'não informada')+' · atualizado em '+(catalog?.atualizadoEm||'não confirmado')+'. Cache vencido não é aprovado.');
   const pipelines=r.data?.funis;
   step('Funis identificados',Array.isArray(pipelines)&&pipelines.length>0,'Funis retornados: '+(Array.isArray(pipelines)?pipelines.length:0));
   if(Array.isArray(pipelines)&&pipelines.length){
    const ids=pipelines.map(x=>String(x.id||''));
    step('IDs únicos e etapas vinculadas',ids.every(Boolean)&&new Set(ids).size===ids.length&&pipelines.every(x=>Array.isArray(x.etapas)&&x.etapas.length>0&&x.etapas.every(y=>Boolean(y.id))), 'Conferência estrutural dos funis e suas etapas. Não verifica vendas, importação nem atribuição.');
   }
  }else{
   const provider={rd_connection:'rd_station',gemini_models:'gemini',conta_azul_connection:'conta_azul'}[scenario];
   const path=provider==='rd_station'?'/api/admin/integrations/rd-station/test':'/api/admin/integrations/testar-conexao';
   const r=await sraFetch(path,{method:'POST',body:provider==='rd_station'?{}:{provedor:provider},actor,timeoutMs:25000});
   step('Teste específico na API do provedor',r.ok&&r.data?.conectado===true,'HTTP '+(r.status||'rede')+' · conectado='+String(r.data?.conectado===true));
   if(provider==='gemini')step('Validação real de modelos',r.data?.tipoValidacao==='api_real','Este cenário consulta modelos. Geração de texto e automação continuam pendentes.');
  }
  report.passed=report.steps.length>0&&report.steps.every(x=>x.passed);
 }catch{step('Execução do cenário',false,'A fonte não confirmou o resultado. Não houve aprovação.');report.passed=false;}
 report.finishedAt=stamp();
 // The receipt must be independently re-read before any approval is returned.
 let evidence=null;
 try{
  const rows=await rest('dev_audit_logs',{method:'POST',body:JSON.stringify({actor_user_id:actor.id,action:'ecosystem.functional_qa',resource:'ecosystem',resource_id:node,details:{report}})});
  if(rows?.[0]?.id){
   const saved=await rest('dev_audit_logs?id=eq.'+encodeURIComponent(rows[0].id)+'&select=id,created_at,details',{method:'GET'});
   if(saved?.[0]?.details?.report?.scenario===scenario&&saved[0].details.report.startedAt===report.startedAt&&saved[0].details.report.passed===report.passed)evidence={id:saved[0].id,createdAt:saved[0].created_at};
  }
 }catch{}
 report.moduleApproved=report.passed&&definition.scope==='module'&&Boolean(evidence);
 return{ok:true,report,evidenceSaved:Boolean(evidence),evidence};
}
async function history(){
 try{
  const conn=await sraConnection();
  const since=new Date(Date.now()-24*3600000).toISOString();
  const rows=await rest('dev_audit_logs?action=eq.ecosystem.functional_qa&created_at=gte.'+encodeURIComponent(since)+'&select=id,created_at,details&order=created_at.desc&limit=100',{method:'GET'});
  return(Array.isArray(rows)?rows:[]).filter(x=>x.details?.report?.runnerVersion===VERSION&&x.details.report.target===(conn.base||null)).map(x=>({id:x.id,createdAt:x.created_at,...x.details.report}));
 }catch{return[]}
}
function evidenceFor(node,rows){
 const latest=new Map();
 for(const r of rows||[])if(r.node===node&&CASES[r.scenario]?.nodes.includes(node)&&!latest.has(r.scenario))latest.set(r.scenario,r);
 const results=[...latest.values()];
 return{...plan(node),results,moduleApproved:results.some(r=>CASES[r.scenario].scope==='module'&&r.passed===true)};
}
async function saveConfiguration(node,patch,baseline,actor){
 const spec=SPEC[node]?.configuration;
 if(!spec||!patch||!baseline||typeof patch!=='object'||Array.isArray(patch)||typeof baseline!=='object'||Array.isArray(baseline))return{ok:false,status:400,erro:'Configuração não reconhecida.'};
 if(!hasPermission(actor,spec.permission)||!hasPermission(actor,'agents.run'))return{ok:false,status:403,erro:'Sem permissão para alterar e verificar esta configuração.'};
 const fields=new Map(spec.fields.map(f=>[f.key,f])),keys=Object.keys(patch);
 if(!keys.length||keys.some(key=>!fields.has(key)||!Object.hasOwn(baseline,key))||Object.keys(baseline).some(key=>!keys.includes(key)))return{ok:false,status:400,erro:'Campos não autorizados.'};
 const normalize=(v,f)=>f.type==='color'?String(v).toUpperCase():v;
 for(const key of keys){const f=fields.get(key),v=patch[key];
  const valid=f.type==='boolean'?typeof v==='boolean':f.type==='color'?typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v):
   typeof v==='number'&&Number.isFinite(v)&&v>=f.min&&v<=f.max&&(f.step!==1||Number.isInteger(v));
  if(!valid)return{ok:false,status:400,erro:'Valor inválido: '+f.label};
  if(Object.is(normalize(v,f),normalize(baseline[key],f)))return{ok:false,status:400,erro:'Uma gravação sem alteração não comprova QA de alteração.'};
 }
 const reader={id:actor.id,role:'viewer'};
 const before=await sraFetch(spec.read,{method:'GET',actor:reader});const row=before.data?.[spec.container];
 if(!before.ok||!row)return{ok:false,status:503,erro:'Não foi possível confirmar a configuração atual.'};
 if(keys.some(key=>!Object.is(normalize(row[fields.get(key).column],fields.get(key)),normalize(baseline[key],fields.get(key)))))return{ok:false,status:409,erro:'A configuração mudou. Reabra o módulo.'};
 const startedAt=stamp(),conn=await sraConnection();
 const response=await sraFetch(spec.path,{method:spec.method,body:patch,actor,timeoutMs:20000});
 if(!response.ok)return{ok:false,status:response.status||503,erro:response.erro||'Alteração recusada pelo aplicativo.'};
 const after=await sraFetch(spec.read,{method:'GET',actor:reader});
 const passed=after.ok&&keys.every(key=>Object.is(normalize(after.data?.[spec.container]?.[fields.get(key).column],fields.get(key)),normalize(patch[key],fields.get(key))));
 const report={node,scenario:'configuration_change',label:spec.title,scope:'configuration',runnerVersion:VERSION,target:conn.base||null,startedAt,finishedAt:stamp(),passed:Boolean(passed),moduleApproved:false,steps:[{label:'Gravação real no aplicativo',passed:true,detail:spec.method+' '+spec.path},{label:'Releitura independente dos campos alterados',passed:Boolean(passed),detail:'Campos: '+keys.join(', ')+'. O fluxo de negócio afetado ainda exige QA.'}]};
 let evidence=null;
 try{const rows=await rest('dev_audit_logs',{method:'POST',body:JSON.stringify({actor_user_id:actor.id,action:'ecosystem.functional_qa',resource:'ecosystem',resource_id:node,details:{report}})});
  if(rows?.[0]?.id){const saved=await rest('dev_audit_logs?id=eq.'+encodeURIComponent(rows[0].id)+'&select=id,created_at,details',{method:'GET'});if(saved?.[0]?.details?.report?.startedAt===startedAt&&saved[0].details.report.passed===report.passed)evidence={id:saved[0].id,createdAt:saved[0].created_at};}
 }catch{}
 return{ok:true,report,evidenceSaved:Boolean(evidence),evidence};
}
module.exports={CASES,plan,run,history,evidenceFor,saveConfiguration};

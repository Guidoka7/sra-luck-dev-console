/* Homologação técnica sob demanda: evidências atuais, nunca preencher sucesso por aproximação.
 * Não escreve no banco, não envia push e não testa fluxo cliente com dados reais.
 */
const {rest}=require('./supabase');
const {sraConnection}=require('./sra-config');
const {telemetryFreshness}=require('./telemetry-freshness');
const {catalogStatus}=require('./secrets');
const {fetchVercel}=require('./infra');
const {sraFetch}=require('./problems');
const {getModuleOperations}=require('./module-operations');
const now=()=>new Date().toISOString();
function entry(id,label,status,evidence,next,source='Dev Console'){
 return{id,label,status,evidence,next,source,checkedAt:now()};
}
async function remoteChecks(){
 const link=await sraConnection();
 if(!link.base||link.invalid||link.legacy){
  return[
   entry('react_ready','API Sra. Luck','not_configured','URL de origem não confirmada.','Ajuste SRA_LUCK_BASE_URL para o domínio atual.'),
   entry('client_auth','Contrato de login da cliente','not_configured','API de origem ainda indisponível.','Confirme domínio e publique o contrato do app cliente.')
  ];
 }
 async function get(endpoint){
  try{
   const response=await fetch(link.base+endpoint,{method:'GET',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
   const body=await response.json().catch(()=>({}));
   return{status:response.status,ok:response.ok,body};
  }catch{return{status:null,ok:false,body:{}}}
 }
 const [ready,features]=await Promise.all([get('/api/ready'),get('/api/cliente/login-capabilities')]);
 return[
  entry('react_ready','API Sra. Luck · readiness',
   ready.ok&&ready.body.ok===true&&ready.body.checks?.database===true?'observed':'unverified',
   'HTTP '+(ready.status??'sem resposta')+' · banco '+(ready.body.checks?.database===true?'consultado':'não confirmado')+
   '. Readiness não comprova fluxos do aplicativo.','Se falhar, verificar deploy, banco e logs no Sra. Luck.',link.base+'/api/ready'),
  entry('client_auth','App Cliente · autenticação',
   features.ok&&features.body.contractVersion===1&&features.body.authentication?.cpf?.status==='available'&&
    features.body.authentication?.dataNascimento?.status==='available'?'observed':'unverified',
   features.ok?'Contrato do app v'+features.body.contractVersion+' · CPF e nascimento '+(features.body.authentication?.cpf?.status||'indisponível')+
    ' · PIN '+(features.body.authentication?.pin?.status||'indisponível')+'. Não comprova E2E.':
    'Endpoint não disponível neste deploy · HTTP '+(features.status??'sem resposta'),
   'Publicar e testar contrato de capabilities do cliente; não ativar CPF isolado ou PIN sem backend seguro.',
   link.base+'/api/cliente/login-capabilities')
 ];
}
// Catálogo único do React: uma leitura read-only oferece status individual de
// conectores, sem testar cobrança, enviar push nem disparar sincronização.
async function providerChecks(actor){
 const ids=['rd_station','conta_azul','web_push','gemini','meta_ads','google_calendar'];
 const r=await sraFetch('/api/admin/integrations/status',{
  method:'GET',actor:{id:actor.id,role:'viewer'},timeoutMs:12000
 });
 if(!r?.ok){
  return ids.map(id=>entry('integration:'+id,'Integração · '+id,'unverified',
   'Catálogo de integrações indisponível ou sem autorização · HTTP '+(r?.status||'rede')+'. Não significa falha do provedor.',
   'Conferir autenticação técnica com o React e retestar somente leitura.',
   '/api/admin/integrations/status'));
 }
 const list=Array.isArray(r.data?.integracoes)?r.data.integracoes:[];
 return ids.map(id=>{
  const x=list.find(item=>item?.id===id);
  if(!x)return entry('integration:'+id,'Integração · '+id,'not_tested',
   'Provedor não retornado pelo catálogo. Sem prova de conexão ou de falha.',
   'Verificar se o provedor existe no registro do React.','/api/admin/integrations/status');
  const last=x.ultimaVerificacao||null;
  const age=last?Date.now()-Date.parse(last):Infinity;
  const recent=Number.isFinite(age)&&age>=0&&age<=24*3600000;
  const failure=x.persistenciaPronta===false||
   ['erro_autenticacao','erro_configuracao','indisponivel'].includes(x.estadoValidacao);
  const state=failure?'failed':
   x.credenciaisConfiguradas===false?'not_configured':
   x.conexaoLiveVerificada===true?(recent||id==='web_push'?'observed':'stale'):
   'unverified';
  const evidence='Credenciais '+(x.credenciaisConfiguradas===true?'cadastradas':x.credenciaisConfiguradas===false?'ausentes':'não confirmadas')+
   ' · persistência '+(x.persistenciaPronta===true?'pronta':x.persistenciaPronta===false?'falhou':'não verificada')+
   ' · conexão testada '+(x.conexaoLiveVerificada===true?'sim':'não')+
   ' · última verificação '+(last||'ausente')+
   ' · estado '+(x.estadoValidacao||'não registrado')+'. Não comprova jornada E2E.';
  return entry('integration:'+id,'Integração · '+(x.nome||id),state,evidence,
   'Conferir o módulo individual, permissões e teste funcional QA antes da aprovação.',
   '/api/admin/integrations/status');
 });
}
// Estas fontes só fazem leitura. Credencial cadastrada NÃO significa integração ativa.
async function operationalChecks(vaultPromise){
 const work=await Promise.allSettled([
  getModuleOperations('github'),
  rest('dev_audit_logs?select=created_at&order=created_at.desc&limit=1',{method:'GET'}),
  vaultPromise
 ]);
 const git=work[0].status==='fulfilled'?work[0].value:null;
 const github=entry('ops:github','GitHub · Actions e repositório',
  git?.providerOk===true?'observed':'unverified',
  git?.providerOk===true?'API GitHub respondeu aos workflows ('+(git.returnedCount??0)+' registros na amostra). Não comprova CI do SHA atual.':
    'Sem acesso confirmado à API do GitHub. '+String(git?.warning||'').slice(0,100),
  'Validar workflows, SHA aprovado e permissões do token em Engenharia.','GitHub Actions API');
 const auditRows=work[1].status==='fulfilled'?work[1].value:null;
 const at=Array.isArray(auditRows)?auditRows[0]?.created_at:null;
 const audit=entry('ops:audit','Logs técnicos · persistência de auditoria',
  at?'observed':Array.isArray(auditRows)?'not_tested':'unverified',
  at?'Log técnico consultado; último evento: '+at+'. Como é orientado a eventos, ausência de evento recente não demonstra falha.':
    'Nenhuma linha verificável de auditoria, ou consulta indisponível. Cobertura não confirmada.',
  'Auditar persistência e completude por request ID com evento QA controlado.',
  'Supabase Dev · dev_audit_logs');
 const groups=work[2].status==='fulfilled'&&Array.isArray(work[2].value)?work[2].value:[];
 function credentialEntry(id,label,targets){
  const chosen=groups.filter(g=>targets.includes(g.id));
  const fields=chosen.flatMap(g=>Array.isArray(g.fields)?g.fields:[]);
  const done=fields.filter(x=>x.configured===true).length;
  return entry(id,label,done?'configured_unverified':'not_configured',
   done+'/'+fields.length+' campos cadastrados conforme metadados do cofre. Não comprova acesso, token válido ou entrega.',
   'Testar a API específica no drawer; não exibir nem copiar credenciais.',
   'Cofre Dev · metadados');
 }
 return[github,audit,
  credentialEntry('vault:sra','Conector técnico Sra. Luck',['sra_luck']),
  credentialEntry('mobile:firebase','Firebase · configuração técnica',['mobile_firebase']),
  credentialEntry('mobile:play','Play Store · configuração técnica',['mobile_google_play']),
  credentialEntry('mobile:appstore','App Store · configuração técnica',['mobile_app_store']),
  credentialEntry('mobile:cloud','Cloud Build · configuração técnica',['mobile_google_cloud'])
 ];
}
async function runHomologation(actor){
 const started=Date.now();
 const vaultPromise=catalogStatus();
 const checks=await Promise.allSettled([
  (async()=>{await rest('dev_metric_snapshots?select=observed_at&limit=1',{method:'GET'});
   return entry('dev_database','Supabase · banco do Dev','observed','REST autenticado respondeu nesta consulta. Não demonstra saturação, backups ou RLS.','Checar métricas de conexões, CPU e backups.','Supabase Dev')})(),
  (async()=>{const data=await telemetryFreshness(),rows=data.sources||[];
   const bad=rows.filter(x=>['stale','missing','unavailable'].includes(x.state));
   return entry('collectors','Guardian · frescor da telemetria',
    bad.length?'stale':'observed',rows.map(x=>x.key+': '+x.state+' (última: '+(x.lastAt||'sem leitura')+')').join(' · '),
    bad.length?'Corrigir agendador e confirmar novos snapshots no banco, não apenas CI verde.':'Continuar monitorando frescor a cada varredura.','Supabase Dev')})(),
  (async()=>{const v=await fetchVercel();return entry('vercel','Vercel · deployments',
   v.ok?'observed':v.configured===false?'not_configured':'unverified',
   v.ok?'API retornou '+(v.deployments||[]).length+' deployments; última revisão '+(v.latest?.meta?.githubCommitSha?.slice(0,12)||'sem SHA')+
   '. API respondendo não valida versão em produção.':v.message||'Consulta Vercel não confirmada.',
   'Validar quota/builds na equipe, último SHA implantado, deploy de preview e E2E.','Vercel API')})(),
  (async()=>{const groups=await vaultPromise;
   const ids=['mobile_firebase','mobile_google_play','mobile_app_store','mobile_google_cloud'];
   const mobile=ids.map(id=>{const g=groups.find(x=>x.id===id),missing=(g?.fields||[]).filter(x=>!x.configured).map(x=>x.label);
    return{id,configured:missing.length===0&&Boolean(g?.fields?.length),missing}});
   return entry('mobile_credentials','Android/iOS · credenciais do Dev',mobile.every(x=>x.configured)?'configured_unverified':'not_configured',
    mobile.map(x=>x.id+': '+(x.configured?'cadastrado, não testado':x.missing.length+' campo(s) pendente(s)')).join(' · '),
    'Abra Aplicativos no mapa; configure chaves pelo cofre e teste APIs oficiais. Sem release assinado não há publicação.',
    'Cofre Dev (metadados)')})(),
  (async()=>remoteChecks())(),
  (async()=>providerChecks(actor))(),
  (async()=>operationalChecks(vaultPromise))()
 ]);
 const fixed=['dev_database','collectors','vercel','mobile_credentials','remote'].map((key,i)=>{
  const r=checks[i];
  if(r.status==='fulfilled')return r.value;
  return i===4?[
   entry('react_ready','API Sra. Luck','unverified','Falha ao consultar origem.','Verificar URL e rede.'),
   entry('client_auth','App Cliente · autenticação','unverified','Sem resposta válida.','Verificar deploy do app.')] :
   entry(key,'Teste '+key,'unverified','Consulta falhou sem evidência.','Revisar conectividade e permissões.');
 }).flat();
 const manual=[
  entry('crm','RD Station · CRM','not_tested','Credenciais existentes preservadas; nenhum teste de sincronização ou funil foi executado por esta rotina.','Abrir Integrações → RD; testar API/paginação, conferir contagens e duplicidade.'),
  entry('payments','Conta Azul e Mercado Pago','not_tested','Esta homologação não cria pagamentos, baixa parcelas nem mexe no OAuth.','Abrir Integrações, consultar somente leitura e conciliar valores em ambiente de testes.'),
  entry('webpush','Web Push/VAPID','not_tested','Configuração existente preservada; sem envio real nesta consulta.','Usar aparelho QA consentido e comprovar inscrição, entrega e log sem disparar para clientes.'),
  entry('stores','Google Play / App Store','not_tested','Status das revisões exige autenticação nas APIs das lojas e versão realmente cadastrada.','Abrir Aplicativos no mapa → conectar e consultar versões.'),
  entry('cloud','Google Cloud Build','not_tested','Compilar e publicar em loja são etapas independentes.','Autorizar trigger específico e testar execução manual em QA.'),
  entry('admin','Painel administrativo','excluded','Excluído desta homologação por solicitação expressa.','Validar em etapa posterior.')
 ];
 const integrations=checks[5].status==='fulfilled'?checks[5].value:
  ['rd_station','conta_azul','web_push','gemini','meta_ads','google_calendar'].map(id=>
   entry('integration:'+id,'Integração · '+id,'unverified',
    'Consulta ao catálogo falhou sem prova de estado do provedor.',
    'Rever permissão técnica e repetir o diagnóstico.'));
 const ops=checks[6].status==='fulfilled'?checks[6].value:
  ['ops:github','ops:audit','vault:sra','mobile:firebase','mobile:play','mobile:appstore','mobile:cloud']
   .map(id=>entry(id,id,'unverified','Fonte não respondeu; conexão não comprovada.',
    'Retestar leitura autenticada no módulo específico.'));
 const items=[...fixed,...integrations,...ops,...manual],count=s=>items.filter(x=>x.status===s).length;
 return{ok:true,asOf:now(),durationMs:Date.now()-started,items,
  counts:{observed:count('observed'),stale:count('stale'),notConfigured:count('not_configured'),
   unverified:count('unverified'),notTested:count('not_tested'),excluded:count('excluded'),
   failed:count('failed')},
  note:'Observed significa apenas o probe descrito e NÃO homologação E2E. Nenhuma alteração de credenciais, login, bancos ou deploy foi executada.'};
}
module.exports={runHomologation};

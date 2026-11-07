'use strict';
// Exact operational registry for every node in the approved ecosystem map.
// Node IDs and probe IDs are allowlisted on the server. No arbitrary URLs,
// mutation routes, customer data or secrets cross the API.
const { SOURCES, sraFetch }=require('./problems');
const { catalogStatus }=require('./secrets');
const { telemetryFreshness }=require('./telemetry-freshness');
const { rest }=require('./supabase');
const PROBES=new Map(SOURCES.map(([id,label,path,area])=>[id,{id,label,path,area}]));
const REGISTRY={};
function group(ids,options){
 for(const id of ids.trim().split(/\s+/).filter(Boolean)){
  if(REGISTRY[id])throw Error('Ecosystem duplicate node '+id);
  REGISTRY[id]={id,probe:options.probe||null,kind:options.kind||'feature',
   action:options.action||'inspect',page:options.page||null,
   scope:options.scope||'technical',next:options.next||'Confira o contrato do módulo e registre teste ponta a ponta antes de concluir.',
   checks:options.checks||null,provider:options.provider||null,
   feature:options.feature||'Diagnóstico de conectividade e evidências técnicas (não é homologação E2E).'};
 }
}
group('cliente cliente-contrato',{probe:'app',page:'app-cliente.html',next:'Verificar sessão de cliente QA, contrato e parcelas por ID sem expor dados financeiros.',feature:'App cliente · endpoint de monitoramento de acesso e sessão.'});
group('cliente-jornada',{probe:'v46',page:'app-cliente.html',next:'Executar roteiro de agendamento com conta QA; comparar evento, data e confirmação.'});
group('cliente-liberacao',{probe:'previsoes',page:'app-cliente.html',next:'Conferir regras de liberação e a experiência da cliente em ambiente QA.'});
group('cliente-notificacoes',{probe:'notificacoes',provider:'web_push',page:'notificacoes.html',next:'Testar assinatura e entrega no aparelho QA, após autorização e sem envio em massa.'});
group('cliente-login mob-biometria',{kind:'auth',page:'app-cliente.html',next:'PIN, passkey/biometria e UF/cidade exigem contrato no React, backend e testes de segurança.'});
group('admin admin-clientes admin-comercial admin-agenda admin-atendimento admin-metricas',{scope:'excluded',page:'sistema.html',next:'Painel administrativo fora do escopo de homologação até o término do desenvolvimento.',feature:'Acesso preservado; nenhum teste automático ou alteração no Admin será realizado.'});
group('financeiro fin-contas fin-conciliacao',{probe:'financeiroResumo',page:'financeiro.html',next:'Conciliar parcelas e valores exatos em ambiente QA; consulta de resumo não prova lançamento correto.'});
group('fin-ca',{probe:'integracoes',provider:'conta_azul',page:'integracoes.html',next:'Usar a integração Conta Azul já existente para testar OAuth e leitura, sem baixa financeira.'});
group('fin-liberacao',{probe:'validacoes',page:'financeiro.html',next:'Testar regras contratuais e liberação financeira com fixtures; não liberar pagamentos aqui.'});
group('fin-campanhas',{page:'financeiro.html',next:'Não executar cobranças reais durante a homologação; revisar régua no Financeiro.'});
group('console dev-overview',{kind:'dev',page:'visao-geral.html',next:'Confirmar versão implantada e sessão do Console. CI não equivale a deployment.'});
group('dev-drawers',{kind:'ui',page:'integracoes.html',next:'Validar ações originais de cada integração e acessibilidade no navegador autenticado.'});
group('dev-health infra',{kind:'freshness',page:'monitoramento.html',next:'Reestabelecer os scans persistidos e demonstrar frescor de métricas antes de marcar verde.'});
group('dev-secrets sec-segredos',{kind:'secrets',page:'conexoes.html',next:'Conferir apenas metadados de configuração; nunca revelar credenciais ao navegador.'});
group('dev-deploy infra-vercel',{kind:'vercel',page:'engenharia.html',next:'Comparar SHA implantado e main, CI, quota e últimas execuções. Deploys precisam de aprovação.'});
group('infra-git',{kind:'github',page:'engenharia.html',next:'Conferir PRs, checks e branches com token de acesso autorizado.'});
group('infra-supabase',{kind:'supabase',page:'infraestrutura.html',next:'Checar memória, disco, conexões, backups e políticas; métricas ausentes nunca são saudáveis.'});
group('infra-backup',{kind:'backup',page:'infraestrutura.html',next:'Inspecionar configuração e validar restauração em ambiente isolado antes de homologar.'});
group('infra-jobs',{kind:'jobs',page:'atividade.html',next:'Confirmar scheduler, novas linhas dev_job_runs e dev_metric_snapshots no banco.'});
group('integracoes',{probe:'integracoes',page:'integracoes.html',next:'Usar o catálogo existente para consultar provedores individualmente; não alterar OAuth.'});
group('int-rd',{probe:'integracoes',provider:'rd_station',page:'integracoes.html',next:'Executar reteste RD no módulo Integrações, conferir OAuth, funis, paginação e contagens.'});
group('int-ca',{probe:'integracoes',provider:'conta_azul',page:'integracoes.html',next:'Consultar integração Conta Azul; testar leitura e conciliação sem mutação de parcelas.'});
group('int-meta',{page:'integracoes.html',next:'Meta Ads depende de contrato/API com insights e permissão válida; sem chave não há monitoramento homologado.'});
group('int-google',{page:'integracoes.html',next:'Configurar o conector de agenda antes de testar eventos; nenhum sync novo é disparado pelo mapa.'});
group('int-gemini',{kind:'secrets',provider:'gemini',page:'integracoes.html',next:'Testar chamada Gemini pelo módulo Integrações, monitorar quotas e privacidade da requisição.'});
group('marketing mkt-mapa mkt-atribuicao mkt-roi mkt-forecast mkt-funil',{scope:'excluded',page:'marketing-senha.html',next:'Marketing em evolução: não homologar o painel administrativo nem ativar integrações sem contrato e dados.',feature:'Apenas navegação técnica, sem alterar painel Marketing.'});
group('bi bi-pipeline',{kind:'bi',page:'bi.html',next:'Validar registros, pipelines e refresh do dataset com acesso de leitura ao BI.'});
group('bi-modelagem bi-reunioes bi-financeiro bi-qualidade',{page:'bi.html',next:'Confrontar linhas brutas, medidas e fonte oficial; sem dataset conectado não há valor confirmado.'});
group('mobile mob-android mob-update mob-ios mob-push',{kind:'mobile',page:'app-cliente.html',next:'Firebase/Play/App Store e Cloud Build: conectar serviço no cofre e comprovar release/aparelho real.'});
group('seguranca',{kind:'security',page:'dev-acessos.html',next:'Inspecionar RBAC, RLS, logs e configuração de sessão; não testar com clientes reais.'});
group('sec-sessoes',{kind:'dev',page:'dev-acessos.html',next:'Teste negativo de viewer/operator/dev e expiração de sessão em ambiente isolado.'});
group('sec-rls',{page:'dev-acessos.html',next:'Service role ignora RLS; executar verificações separadas com token de usuário de testes e Supabase Advisors.'});
group('sec-auditoria',{kind:'audit',page:'atividade.html',next:'Confirmar persistência de eventos com data, autor e request ID; não considerar logs somente no navegador.'});
group('sec-privacidade',{page:'dev-acessos.html',next:'Realizar revisão de acesso, consentimento, retenção e LGPD antes do aceite.'});
group('roadmap roadmap-checklist roadmap-qa roadmap-hml roadmap-riscos roadmap-aceite',{kind:'qa',page:'problemas.html',next:'Usar o checklist oficial e registrar evidência objetiva no ambiente correto antes de concluir.'});

// Current request explicitly includes Admin and Marketing; replace prior exclusions.
const {SPEC,shapeMatches}=require('./ecosystem-catalog');
for(const [id,spec] of Object.entries(SPEC)){
 if(!REGISTRY[id])throw Error('Unmapped operational node '+id);
 Object.assign(REGISTRY[id],spec);
 if(spec.reads.length)REGISTRY[id].probe=null;
}
const memo=(context,key,run)=>{
 if(!context)return run();
 if(!context.has(key))context.set(key,Promise.resolve().then(run));
 return context.get(key);
};
async function contractChecks(def,actor,context,year){
 return Promise.all(def.reads.map(async source=>{
  const path=source.path.replace('{year}',String(year));
  const r=await memo(context,'remote:'+path,()=>sraFetch(path,{method:'GET',actor:{id:actor.id,role:'viewer'},timeoutMs:10000}));
  const expectedRejection=source.expectedStatus&&r.status===source.expectedStatus&&shapeMatches(r.data,source.shape);
  let state=expectedRejection?'responsive':r.notConfigured?'not_configured':!r.ok?([401,403,423].includes(r.status)?'blocked':r.status===404?'missing':'unavailable'):
   !shapeMatches(r.data,source.shape)?'error':r.data.disponivel===false||['aguardando_integracao','awaiting_integration'].includes(r.data.status)?'not_tested':'responsive';
  if(source.id==='config'&&state==='responsive'&&def.configuration?.container==='configuracoes'){
   const valid=def.configuration.fields.every(f=>{const v=r.data.configuracoes?.[f.column];return f.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)});
   if(!valid)state='error';
  }
  if(source.id==='marketingGate'&&r.ok&&r.data.configurada===false)state='not_configured';
  if(source.id==='bi'&&r.ok&&(!r.data.collection||r.data.collection.state==='not_configured'||!r.data.metrics))state='not_tested';
  const counts=[];
  if(state==='responsive')for(const [key,value] of Object.entries(r.data||{}))if(Array.isArray(value))counts.push(key+': '+value.length);
  const evidence=state==='responsive'?'Contrato de '+source.label.toLowerCase()+' validado · HTTP '+r.status+(counts.length?' · '+counts.join(' · '):''):
   state==='not_tested'?'O backend informa que esta função ainda não está conectada/implementada.':
   state==='blocked'?'Leitura recusada pelo contrato de acesso · HTTP '+r.status+'.':
   state==='missing'?'Rota ausente no backend consultado (HTTP 404): '+path+'. Implemente o contrato no React ou atualize a origem do módulo; não é falha de token.':
   state==='not_configured'?'Conector M2M não configurado; a existência da rota não foi verificada.':
   state==='error'?'Resposta HTTP '+r.status+' não corresponde ao contrato esperado.':
   'Fonte não confirmada · HTTP '+(r.status||'rede')+'.';
  return result('contract:'+source.id,source.label,state,evidence,path,{httpStatus:r.status||null,latencyMs:r.ms??null,level:'contract',contractValid:state==='responsive'});
 }));
}

const safeRoute=href=>typeof href==='string'&&/^[a-z0-9][a-z0-9-]*\.html$/.test(href);
const localLinks=def=>{
 const base=[{label:'Abrir painel de '+def.title,href:def.page}];
 const x=[];
 if(def.kind==='freshness'||def.kind==='jobs'||def.kind==='supabase'||def.kind==='backup')
  x.push({label:'Métricas e infraestrutura',href:'infraestrutura.html'});
 if(['qa','security','audit'].includes(def.kind))x.push({label:'Central de ocorrências',href:'problemas.html'});
 if(def.scope!=='excluded'&&['integracoes','int-rd','int-ca','int-meta','int-google','int-gemini'].includes(def.id))x.push({label:'Credenciais e testes',href:'integracoes.html'});
 if(def.scope!=='excluded'&&['mobile','secrets','github','vercel'].includes(def.kind))
  x.push({label:'Configurar credenciais autorizadas',href:'conexoes.html'});
 if(['dev-deploy','infra-git','infra-vercel'].includes(def.id))x.push({label:'Deploys e CI',href:'engenharia.html'});
 return [...base,...x].filter((x,i,arr)=>safeRoute(x.href)&&arr.findIndex(y=>y.href===x.href)===i);
};
const result=(id,label,state,evidence,source,more={})=>({id,label,state,evidence,source,checkedAt:new Date().toISOString(),...more});
async function runProbe(def,actor){
 const p=PROBES.get(def.probe);
 if(!p)return null;
 const route=typeof p.path==='function'?p.path():p.path;
 // Hard-coded catalog, GET only. App/Admin read permission still enforced by the upstream.
 const r=await sraFetch(route,{method:'GET',actor:{id:actor.id,role:'viewer'},timeoutMs:12000});
 let state='error';
 if(r.notConfigured)state='not_configured';
 else if(r.ok)state='responsive';
 else if([401,403].includes(r.status))state='blocked';
 else if(r.status===0)state='unavailable';
 return result('upstream:'+def.probe,p.label,state,
  r.notConfigured?'Conector M2M não configurado.':r.ok?
    'HTTP '+r.status+'; endpoint respondeu, sem validar jornada/negócio.':
    'HTTP '+(r.status||'rede')+'; '+String(r.erro||'fonte não respondeu').slice(0,170),
  route,{httpStatus:r.status||null,latencyMs:r.ms??null,level:'connectivity'});
}
// Provider-specific status from the React integration registry. The response
// carries only safe operational flags. Do not return credentials or provider
// payloads from the M2M backend to the browser.
async function providerDiagnostic(def,actor,context){
 if(!def.provider)return null;
 const r=await memo(context,'remote:/api/admin/integrations/status',()=>sraFetch('/api/admin/integrations/status',{
  method:'GET',actor:{id:actor.id,role:'viewer'},timeoutMs:10000
 }));
 if(r.notConfigured)return result('provider:'+def.provider,'Integração '+def.provider,'not_configured',
  'Conector técnico com o React não configurado.','/api/admin/integrations/status',{level:'configuration'});
 if(!r.ok)return result('provider:'+def.provider,'Integração '+def.provider,
  [401,403].includes(r.status)?'blocked':'unavailable',
  'Não foi possível ler o catálogo de integrações · HTTP '+(r.status||'rede')+'.',
  '/api/admin/integrations/status',{httpStatus:r.status||null,level:'connectivity'});
 const list=Array.isArray(r.data?.integracoes)?r.data.integracoes:[];
 const match=list.find(x=>x?.id===def.provider);
 if(!match)return result('provider:'+def.provider,'Integração '+def.provider,'missing',
  'Provedor não encontrado no catálogo retornado pelo React.','/api/admin/integrations/status',{level:'contract'});
 let state='not_tested';
 const last=match.ultimaVerificacao||null;
 const age=last?Date.now()-Date.parse(last):Infinity;
 const recent=Number.isFinite(age)&&age>=0&&age<=24*3600000;
 if(match.persistenciaPronta===false)state='error';
 else if(match.credenciaisConfiguradas===false)state='not_configured';
 else if(['erro_autenticacao','erro_configuracao','indisponivel'].includes(match.estadoValidacao))state='error';
 else if(match.conexaoLiveVerificada===true)state=(recent||def.provider==='web_push')?'responsive':'stale';
 const evidence='Credenciais '+(match.credenciaisConfiguradas===true?'presentes':match.credenciaisConfiguradas===false?'ausentes':'não confirmadas')+
  ' · persistência '+(match.persistenciaPronta===true?'pronta':match.persistenciaPronta===false?'indisponível':'desconhecida')+
  ' · teste '+(match.estadoValidacao||'não informado')+
  ' · atividade '+(match.ativo===true?'ativa':'não confirmada')+
  (last?' · último teste '+last:' · sem teste com data')+
  '. Mesmo conectado, requer conferência da integração inteira e das contagens.';
 return result('provider:'+def.provider,match.nome||def.provider,state,evidence,
  '/api/admin/integrations/status',{level:'provider-specific',lastAt:last,
  httpStatus:r.status||null,latencyMs:r.ms??null});
}
async function special(def,context){
 try{
  if(def.kind==='freshness'||def.kind==='jobs'){
   const f=await telemetryFreshness();
   const checks=f.sources.filter(x=>def.kind==='freshness'||x.key==='jobs'||x.key==='infra');
   return checks.map(x=>result('freshness:'+x.key,x.label,x.state==='recent'?'responsive':x.state,
    x.explanation+(x.lastAt?' Última leitura: '+x.lastAt:''),'dev_metric_snapshots / dev_job_runs',{level:'telemetry',lastAt:x.lastAt}));
  }
  if(def.kind==='secrets'){
   const groups=await catalogStatus();
   const focus=def.id==='int-gemini'?groups.filter(x=>x.id==='dev_ai'):groups;
   const total=focus.reduce((n,g)=>n+g.fields.length,0),configured=focus.reduce((n,g)=>n+g.fields.filter(f=>f.configured).length,0);
   return [result('vault','Cofre de integrações',total===0?'unavailable':configured===0?'not_configured':'responsive',
    configured+'/'+total+' campos cadastrados (cofre ou variáveis de ambiente). Não comprova autenticação no provedor.',
    'catálogo protegido do Dev Console',{level:'configuration'})];
  }
  if(def.kind==='audit'){
   const rows=await rest('dev_audit_logs?select=created_at&order=created_at.desc&limit=1',{method:'GET'});
   const at=rows?.[0]?.created_at||null;return[result('audit','Persistência de auditoria',at?'responsive':'missing',
    at?'Último registro: '+at+'. Leitura não atesta completude dos eventos.':'Nenhum registro de auditoria encontrado.',
    'dev_audit_logs',{level:'telemetry',lastAt:at})];
  }
  if(def.kind==='dev'){
   const rows=await rest('dev_users?select=id&limit=1',{method:'GET'});
   return[result('dev','Supabase técnico',Array.isArray(rows)?'responsive':'unavailable',
    'Consulta autenticada ao banco técnico concluída; autenticação, funções e deploy não testados.',
    'dev_users',{level:'connectivity'})];
  }
  if(def.kind==='mobile'){
   const {getModuleOperations}=require('./module-operations');
   const data=await memo(context,'operation:stores',()=>getModuleOperations('stores'));
   const keys={'mob-android':['play'],'mob-ios':['apple'],'mob-update':['cloud'],'mob-push':['firebase']}[def.id]||['firebase','play','apple','cloud'];
   return keys.map(key=>{const p=data?.providers?.[key];const state=!p||p.configured===false?'not_configured':p.state==='error'?'error':['observed','authenticated'].includes(p.state)?'responsive':'not_tested';
    return result('mobile:'+key,'Provedor mobile · '+key,state,p?.reason||p?.note||p?.message||'Confira o resultado do provedor no drawer mobile.','API '+key,{level:'provider',lastAt:p?.observedAt||null})});
  }
  if(def.kind==='github'||def.kind==='vercel'||def.kind==='supabase'){
   const key={github:'github',vercel:'vercel',supabase:'supabase',mobile:'stores'}[def.kind];
   const {getModuleOperations}=require('./module-operations');
   const p=await getModuleOperations(key);
   let state=p?.configured===false?'not_configured':p?.providerOk===true?'responsive':'unavailable';
   if(key==='github'&&p?.providerOk===true)state=p.state==='observed'?'responsive':p.state==='ci_failed'?'error':'not_tested';
   if(key==='stores')state='partial';
   return[result(key,'Provedor '+key,state,
    key==='stores'?'Conexões consultadas individualmente; confirme cada provedor no drawer de Aplicativos.':
      p?.providerOk?(key==='github'?(p.ci?.reason||'CI sem evidência de aprovação no SHA atual.'):'API do provedor respondeu. Ainda exige avaliação das métricas/versão e E2E.'):
      String(p?.warning||'Sem resposta comprovada.').slice(0,160),
    'module-ops · '+key,{level:'provider'})];
  }
  if(def.kind==='backup')return[result('backup','Restauração de backup','not_tested',
    'Consulta de metadados não prova recuperação. Nenhuma restauração foi executada.',
    'procedimento de restauração',{level:'manual'})];
  if(def.kind==='auth')return[result('auth','Autenticação da cliente','not_tested',
    'Não há um contrato de passkey/biometria confirmado no aplicativo publicado. Exige implementação e teste no dispositivo.',
    'Contrato de autenticação no aplicativo',{level:'contract'})];
  if(def.kind==='qa')return[result('qa','Checklist e QA','not_tested',
    'Somente os cenários com provas na ferramenta de QA podem ser concluídos.',
    'documentação / registro de testes',{level:'manual'})];
  return null;
 }catch{return[result('module','Consulta do módulo','unavailable','Erro na consulta técnica; estado não comprovado.',
  'Dev Console',{level:'connectivity'})]}
}
function contractEvidenceVerified(checks){
 const required=checks.filter(x=>x.state!=='historical');
 return required.length>0&&required.every(x=>x.state==='responsive'&&x.level!=='configuration');
}
async function inspectNode(nodeId,actor,options={}){
 const id=String(nodeId||'');
 if(!Object.hasOwn(REGISTRY,id))return null;
 const def=REGISTRY[id],checkedAt=new Date().toISOString();
 const year=Number(options.year||new Date().getFullYear());
 if(!Number.isInteger(year)||year<2020||year>2100)throw Error('ECOSYSTEM_YEAR_INVALID');
 const context=options.context;
 const functionalQA=require('./ecosystem-functional-qa');
 const qa=functionalQA.evidenceFor(id,await memo(context,'functional-history',()=>functionalQA.history()));
 const extra=def.kind==='qa'?[result('coverage','Cobertura operacional dos módulos','responsive',Object.keys(REGISTRY).length+' módulos registrados; execute a verificação completa para consultar as fontes.','Catálogo operacional',{level:'configuration'})]:def.kind==='rbac'?[result('rbac','Papéis técnicos e permissões','responsive',
  'Papel autenticado: '+String(actor.role||'desconhecido')+'. Permissões validadas pelo servidor em cada ação.','RBAC do Dev Console',{level:'contract'})]:
  (def.kind==='feature'||def.kind==='security'||def.kind==='ui'||def.kind==='bi')?null:
  await memo(context,'special:'+def.kind+':'+(['secrets','mobile'].includes(def.kind)?def.id:''),()=>special(def,context));
 const checks=(await Promise.all([contractChecks(def,actor,context,year),
  def.provider?memo(context,'provider:'+def.provider,()=>providerDiagnostic(def,actor,context)):null,
  Promise.resolve(extra)])).flat().filter(Boolean);
 if(!checks.length)checks.push(result('no_probes','Teste específico','not_tested',
  'Ainda não existe contrato de diagnóstico que comprove esta função ponta a ponta. Nenhum teste inventado.',
  'mapa / contrato técnico',{level:'manual'}));
 // Generic GET shape is insufficient for high-risk business/security workflows.
// These checks remain unverified until a dedicated independent functional proof
// (RLS negative tests, billing dispatch, CRM-meeting reconciliation or Ads insights).
 const requiresIndependentQA={
  'sec-rls':'Testar isolamento RLS com dois tokens autenticados de QA e acesso cruzado negado.',
  'fin-campanhas':'Executar campanha com destinatário QA autorizado e conferir fila, deduplicação e entrega sem cobranças em massa.',
  'bi-reunioes':'Conciliar reuniões brutas RD vs. dataset, datas, origem e responsável em amostra representativa.',
  'int-meta':'Consultar Insights da Meta com escopo concedido, conta real permitida e relatório de atribuição rastreável.'
 };
 if(requiresIndependentQA[id]&&!checks.some(x=>x.id==='functional-proof'&&x.state==='responsive'))
  checks.push(result('functional-proof','QA independente obrigatório','not_tested',
   requiresIndependentQA[id],'Teste E2E específico e evidência persistida',{level:'manual'}));
 const hasBad=checks.some(x=>['error','unavailable'].includes(x.state)),
  hasMissing=checks.some(x=>['not_configured','blocked','missing','stale','not_tested'].includes(x.state));
 const contractVerified=contractEvidenceVerified(checks);
 const functionalVerified=qa.moduleApproved&&contractVerified;
 const state=hasBad||hasMissing?'attention':functionalVerified?'functional':contractVerified?'partial':'pending';
 return{ok:true,node:id,title:def.title,state,checkedAt,feature:def.feature,
  verification:functionalVerified?'Gravação e releitura da auditoria comprovadas com ator, identificador e data. Aprovação restrita à auditoria técnica.':contractVerified?'Consultas e contratos deste módulo verificados. QA de alteração, usuário e dispositivo ainda precisa dos cenários indicados.':
   'Este módulo tem bloqueios ou testes pendentes; consulte cada fonte antes de alterar configurações.',
  checks,readOnly:true,next:def.next,contractVerified,functionalVerified,qa,
  capabilities:def.functions.map(name=>({name,available:checks.some(x=>x.state==='responsive'&&x.level!=='manual')&&(!def.provider||!name.startsWith('Configurar')||checks.some(x=>x.id==='provider:'+def.provider&&x.state==='responsive')),type:'module_operation',detail:def.next})),
  configuration:def.configuration||null,editor:def.editor||null,
  testAction:null,links:localLinks(def),year};
}
async function inspectAll(actor,options={}){
 const started=Date.now(),context=new Map(),nodes=[];
 const ids=Object.keys(REGISTRY);let cursor=0;
 async function run(){while(cursor<ids.length){const id=ids[cursor++];try{nodes.push(await inspectNode(id,actor,{...options,context}))}
  catch{nodes.push({ok:false,node:id,title:REGISTRY[id].title,state:'attention',contractVerified:false,functionalVerified:false,
   checks:[result('failed','Consulta do módulo','unavailable','Não foi possível executar este diagnóstico.','Dev Console',{level:'contract'})]})}}}
 await Promise.all(Array.from({length:4},run));
 nodes.sort((a,b)=>ids.indexOf(a.node)-ids.indexOf(b.node));
 const counts={total:nodes.length,verified:nodes.filter(n=>n.contractVerified).length,
  attention:nodes.filter(n=>n.state==='attention').length,pending:nodes.filter(n=>n.state==='pending').length,functional:nodes.filter(n=>n.functionalVerified).length};
 return{ok:true,asOf:new Date().toISOString(),durationMs:Date.now()-started,nodes,counts,
  note:'Cada módulo usa suas fontes e contratos. Relatório somente leitura: não executa pagamentos, mensagens, mudanças de permissão, restauração ou publicação de lojas.'};
}

module.exports={REGISTRY,inspectNode,inspectAll,contractChecks,contractEvidenceVerified};


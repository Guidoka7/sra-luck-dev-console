/* Sra. Luck — mapa do ecossistema, baseado no HTML de planejamento fornecido.
   Diferencia status de implementação de saúde observada. Sem evidência => neutro.
   Ações de alteração são disponibilizadas SOMENTE mediante contrato backend
   identificado e permissão confirmada, nunca por switches cosméticos. */
(() => {
 'use strict';
 const status = {
  ok:{label:'Conexão técnica validada · QA funcional pendente',tone:'#65e3bf',key:'ok'},
  warn:{label:'Atenção',tone:'#edbd6b',key:'warn'},
  bad:{label:'Falha observada',tone:'#fc7081',key:'bad'},
  unknown:{label:'Sem evidência',tone:'#7993a7',key:'unknown'}
 };
 const observed = {};
 // Cada fonte técnica tem uma evidência própria: alertas do mesmo ciclo prevalecem,
 // mas uma nova varredura pode recuperar um nó de vermelho/amarelo para verde.
 const evidenceByNode=Object.create(null);
 // Provider readiness is not the same thing as connectivity health or QA E2E.
 const implementationChecks=Object.create(null);
 function getImplementation(id){
  const node=byId[id];
  if(!node)return {state:'normal',label:'',reason:''};
  const canonical=byId[node.targetId]||node;
  return window.EcoAvailability?.assess(node,canonical,implementationChecks[canonical.id])||
   {state:'normal',label:'',reason:''};
 }
 function captureProviderReadiness(id,report){
  if(!byId[id])return;
  const check=(report.checks||[]).find(x=>x&&typeof x.id==='string'&&
   x.id.startsWith('provider:')&&x.level==='provider-specific');
  if(check)implementationChecks[id]={state:check.state,level:check.level};
  else delete implementationChecks[id];
 }
 const strength={unknown:0,ok:1,warn:2,bad:3};
 window.ecoHealth = observed;
 let selectedHealth = 'cliente-login';
 let verifying=false;
 let currentData = {problems:null,infra:null,ready:null,at:null};
 const $ = id=>document.getElementById(id);
 const esc = v=>DC.esc(v);
 function setObserved(id,state,note,proof){
  if(!Object.hasOwn(byId,id) || !status[state])return;
  const source=String(proof||'inspector');
  const records=evidenceByNode[id]||(evidenceByNode[id]=Object.create(null));
  records[source]={state,note:String(note||''),proof:source,observedAt:new Date().toISOString()};
  // Nunca promover um nó por evidência indireta: prevalece a pior prova específica
  // no mesmo ciclo; cada fonte substitui sua leitura anterior, não acumula alertas.
  const worst=Object.values(records).sort((a,b)=>strength[b.state]-strength[a.state])[0];
  observed[id]={...status[worst.state],note:worst.note,proof:worst.proof,observedAt:worst.observedAt};
 }
 function resetEvidence(){
  for(const id of Object.keys(implementationChecks))delete implementationChecks[id];
  for(const id of Object.keys(evidenceByNode))delete evidenceByNode[id];
  for(const id of Object.keys(observed))delete observed[id];
 }
 const getHealth=id=>observed[id]||{...status.unknown,note:'Nenhum teste específico e autenticado desta função foi encontrado.'};
 function toneFromProbe(test){
  if(!test || test.naoConfigurado) return null;
  if(test.ok===true&&test.naoConfigurado!==true)return 'ok';
  if([401,403].includes(Number(test.status)))return 'warn';
  return Number(test.status)>=500?'bad':test.ok===false?'warn':null;
 }
 function updateView(){
  if(typeof selected==='string')selectedHealth=selected;
  document.querySelectorAll('#world .node').forEach(g=>{
   const id=g.getAttribute('data-node-id');
   const entry=byId[id];
   if(!entry)return;
   const h=getHealth(id),implementation=getImplementation(id);
   g.dataset.health=h.key;
   g.dataset.implementation=implementation.state;
   g.setAttribute('aria-label',entry.title+(implementation.label?' — '+implementation.label:'')+' — '+h.label);
   const marker=g.querySelector('circle:not([stroke])');
   if(marker)marker.setAttribute('fill',h.tone);
  });
  document.querySelectorAll('#world .edges path[data-target]').forEach(path=>{
   const h=getHealth(path.getAttribute('data-target'));
   path.setAttribute('stroke',h.key==='unknown'?'#526a81':h.tone);
   path.setAttribute('opacity',h.key==='unknown'?'0.27':h.key==='bad'?'0.9':'0.66');
  });
  window.EcoConnections?.decorate(byId,observed,selectedHealth,getImplementation);
  const label=$('live-state');
  const monitored=Object.values(observed).filter(item=>item.key!=='unknown').length;
  if(label)label.textContent=monitored?monitored+' nós com evidências técnicas':'Sem leitura comprovada';
  const id=selectedHealth==='root'?'cliente':selectedHealth;
  const h=getHealth(id);
  const badge=$('detail-status');
  if(badge){badge.textContent=h.label;badge.style.color=h.tone;badge.style.borderColor=h.tone+'66'}
  const evidence=$('health-evidence');
  if(evidence)evidence.textContent=h.note+(h.proof?' · Fonte: '+h.proof:'');
  const availability=$('implementation-evidence'),implementation=getImplementation(id);
  if(availability){
   availability.hidden=implementation.state!=='pending';
   availability.textContent=implementation.state==='pending'?
    implementation.label+' · '+implementation.reason+' Clique para abrir as configurações disponíveis.':'';
  }
 }
 const oldSelect=select;
 select=function(id){selectedHealth=id;oldSelect(id);updateView()};
 const oldDraw=draw;
 draw=function(){oldDraw();updateView()};
 async function verify(){
  if(verifying)return;
  verifying=true;
  const label=$('live-state');if(label)label.textContent='Verificando…';
  const btn=$('refreshHealth');if(btn){btn.disabled=true;btn.textContent='↻ Verificando…'}
  try{
   if(!await DC.guard()){if(label)label.textContent='Autenticação necessária';return}
   const [p,i,r,h]=await Promise.all([
    DC.api('/api/problemas',{timeout:25000}),
    DC.api('/api/infra-overview',{timeout:25000}),
    DC.api('/api/ready',{timeout:12000}),
    DC.api('/api/infra-scan?mode=ecosystem-report',{timeout:65000})
   ]);
   currentData={problems:p,infra:i,ready:r};
   resetEvidence();
   // Verde = conectividade técnica específica observada, não conclusão de QA E2E.
   // /api/ready é do próprio Console (não do React).
   if(r?.ok&&r.data?.ok===true&&r.data?.checks?.database===true)
    setObserved('console','ok','Prontidão e banco do Dev Console responderam; os fluxos de negócio ainda exigem QA.','/api/ready · Dev Console');
   else if(r?.status>=500)setObserved('console','bad','Prontidão do Dev Console retornou HTTP '+r.status+'.','/api/ready');
   // Aproveita somente os resultados realmente consultados pela Central de Problemas.
   const sourceNodes={
    app:['cliente'],v46:['cliente-jornada'],previsoes:['cliente-liberacao'],
    financeiroResumo:['financeiro','fin-contas'],
    validacoes:['fin-liberacao'],notificacoes:['cliente-notificacoes'],
    vapid:['mob-push'],integracoes:['integracoes']
   };
   const sourceStatus=f=>{
    if(f.naoConfigurado)return 'unknown';
    if(f.ok===true&&Number(f.status)>=200&&Number(f.status)<300)return 'ok';
    if(Number(f.status)>=500)return 'bad';
    if([401,403,404,429].includes(Number(f.status))||f.ok===false)return 'warn';
    return 'unknown';
   };
   const fontes=p?.ok?p.data?.fontes:[];
   if(Array.isArray(fontes)){
    for(const f of fontes){
     const nodes=sourceNodes[f.id]||[];
     const state=sourceStatus(f);
     const message=state==='ok'?'Endpoint técnico '+f.label+' respondeu HTTP '+f.status+'. Login, valores e jornadas ainda exigem teste funcional.':
      state==='bad'?'Falha HTTP '+f.status+' observada no endpoint '+f.label+'.':
      'Diagnóstico parcial/sem autorização do endpoint '+f.label+' (HTTP '+(f.status||'rede')+').';
     for(const node of nodes)setObserved(node,state,message,'/api/problemas · '+f.id);
    }
    const exact=(ids)=>fontes.find(f=>ids.includes(String(f.id||'').toLowerCase()))||null;
    const app=exact(['app']);
    if(app&&!app.ok)setObserved('cliente',sourceStatus(app),'A consulta do endpoint de monitoramento do App não confirmou funcionamento (HTTP '+(app.status||'rede')+').','/api/problemas · app');
    const login=exact(['cliente-login','login-cliente','client-login','login']);
    if(login)setObserved('cliente-login',toneFromProbe(login)||'unknown',login.ok?'Teste de login executado com sucesso. Não confirma segurança de todas as sessões.':'Teste de login reportou falha.','/api/problemas · login');
    const agenda=exact(['agenda','agendamento']);
    if(agenda)setObserved('cliente-jornada',toneFromProbe(agenda)||'unknown',agenda.ok?'Fluxo de agenda respondeu ao teste.':'Fluxo de agenda não respondeu.','/api/problemas · agenda');
   }
   const inf=i?.ok?i.data:null;
   if(inf){
    const providers=inf.providers||{};
    for(const [id,key] of [['infra-supabase','supabase'],['infra-vercel','vercel'],['infra-backup','backups']]){
     const x=providers[key];
     if(x && x.configured!==false && typeof x.ok==='boolean'){
      const state=x.ok&&key!=='backups'?'ok':'warn';
      setObserved(id,state,x.ok?
       (key==='backups'?'API de backups respondeu; restauração e retenção NÃO foram comprovadas.':
       'Conexão técnica com a API '+key+' respondeu; não comprova saúde de todas as métricas, banco ou funcionalidades.'):
       'API de observabilidade do provedor falhou. Isso não comprova queda do serviço.','/api/infra-overview · '+key);
     }
    }
    const signals=Array.isArray(inf.signals)?inf.signals:[];
    if(signals.length){
     const s=signals.filter(x=>x.source==='supabase');
     if(s.some(x=>x.state==='critical'))setObserved('infra-supabase','bad','Há pelo menos uma métrica crítica do banco.','/api/infra-overview');
     else if(s.some(x=>x.state==='warning'))setObserved('infra-supabase','warn','Há métrica do banco acima do alerta.','/api/infra-overview');
    }
   }
   // Matriz automática na abertura e em cada nova varredura: somente IDs
   // explicitamente correlacionados; demais 66 nós permanecem neutros.
   if(h?.ok&&h.data?.ok){if(Array.isArray(h.data.nodes))window.ecoUseNodeReport?.(h.data);else window.ecoUseMatrixReport?.(h.data)}

   // Problemas conhecidos podem degradar um nó, mas NÃO levam irmãos a verde.
   if(p?.ok && Array.isArray(p.data?.problemas)){
    const problems=p.data.problemas;
    const byDomain=[
     ['cliente',['app','cliente']],['financeiro',['financeiro']],
     ['integracoes',['integracoes']],['infra',['infraestrutura']]
    ];
    for(const [id,domains] of byDomain){
     const matches=problems.filter(x=>domains.includes(String(x.dominio||'').toLowerCase()));
     if(matches.some(x=>['critical','high'].includes(x.severidade)))
      setObserved(id,'bad',matches.length+' problema(s) reportado(s) no módulo, incluindo severidade alta/crítica.','/api/problemas');
     else if(matches.length)setObserved(id,'warn',matches.length+' problema(s) ou aviso(s) reportado(s) pelo monitoramento.','/api/problemas');
    }
   }
   // Pais só recebem verde por prova direta; nenhuma agregação otimista.
   if(!p?.ok || !i?.ok || !h?.ok){$('live-state').textContent='Monitoramento parcial';}
   draw();updateView();
  }catch(e){
   if(label)label.textContent='Sem leitura atual';
   DC.toast('Não foi possível consultar os testes do mapa; o sistema não será marcado como saudável.',true);
  }finally{
   verifying=false;
   if(btn){btn.disabled=false;btn.textContent='↻ Verificar'}
  }
 }
 const moduleLinks={
  cliente:'app-cliente.html', 'cliente-login':'app-cliente.html', 'cliente-contrato':'app-cliente.html','cliente-jornada':'app-cliente.html',
  admin:'sistema.html',financeiro:'financeiro.html',console:'visao-geral.html','dev-overview':'visao-geral.html',
  infra:'infraestrutura.html','infra-supabase':'infraestrutura.html','infra-vercel':'infraestrutura.html',
  integracoes:'integracoes.html','int-rd':'integracoes.html','int-ca':'integracoes.html',
  marketing:'marketing-senha.html',bi:'bi.html',notificacoes:'notificacoes.html',mobile:'app-cliente.html',seguranca:'dev-acessos.html',roadmap:'problemas.html'
 };
 function destination(id){let s=id;while(s && !moduleLinks[s])s=parents[s];return moduleLinks[s]||'visao-geral.html'}
const moduleProbes={
  'int-rd':{url:'/api/connections-secrets',label:'Verificar metadados do cofre (sem revelar credenciais)',
    note:'Não altera OAuth, tokens nem funis do RD Station. Para conferir importações, use Integrações.'},
  'int-ca':{url:'/api/connections-secrets',label:'Verificar metadados de conexão (somente leitura)',
    note:'Não grava valores financeiros nem renova OAuth automaticamente.'},
  'integracoes':{url:'/api/connections-secrets',label:'Consultar estado do cofre técnico',
    note:'Resposta positiva não comprova que cada provedor esteja operando.'},
  'infra-supabase':{url:'/api/infra-scan?mode=dev-supabase',label:'Consultar métricas da infraestrutura',
    note:'Verifique o carimbo de data e hora da métrica.'},
  'infra-vercel':{url:'/api/infra-scan?mode=vercel',label:'Consultar conexão Vercel',
    note:'Deploy pronto não comprova os fluxos do aplicativo.'},
  'infra':{url:'/api/infra-scan?mode=freshness',label:'Verificar frescor das evidências',
    note:'Dados antigos não comprovam falha do serviço; podem indicar problema no coletor.'},
  'cliente':{url:'/api/problemas',label:'Consultar diagnósticos do aplicativo',
    note:'Sinal de disponibilidade não comprova fluxo completo do cliente.'},
  'cliente-notificacoes':{url:'/api/problemas',label:'Consultar alertas registrados',
    note:'Preserva Web Push/VAPID; não dispara nenhuma mensagem.'},
  'admin':{url:'/api/problemas',label:'Consultar problemas do Admin',
    note:'Não edita clientes nem dados administrativos.'},
  'bi':{url:'/api/infra-scan?mode=freshness',label:'Verificar fontes técnicas',
    note:'Não substitui o status de refresh do dataset Power BI.'},
  'financeiro':{url:'/api/problemas',label:'Consultar ocorrências financeiras',
    note:'Nenhuma baixa ou pagamento será executado.'},
  'seguranca':{url:'/api/problemas',label:'Consultar alertas registrados',
    note:'Sem leitura de senhas, tokens ou credenciais.'}
 };
 function ordinaryDrawer(id){
  const n=byId[id];if(!n)return;
  const h=getHealth(id),link=destination(id),probe=moduleProbes[id]||null;
  const warning='As ações abaixo são diagnósticos e links para módulos já existentes. Configurações só serão liberadas quando os endpoints autorizarem explicitamente.';
  const html='<div class="eco-drawer"><div class="eco-drawer-kicker">INSPECTOR / '+esc(id.toUpperCase())+'</div>'+
   '<div class="eco-drawer-hero"><strong>'+esc(n.title)+'</strong><p>'+esc(n.summary||'Sem descrição disponível')+'</p></div>'+
   '<div class="eco-note"><b style="color:'+h.tone+'">'+esc(h.label)+'</b> · '+esc(h.note)+'</div>'+
   '<div class="eco-drawer-subheading">O que este módulo permite verificar</div>'+
   '<div class="eco-drawer-tasks">'+(n.actions||[]).map((task,i)=>'<div><b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(task)+'</span></div>').join('')+'</div>'+
   (probe?'<div class="eco-note">'+esc(probe.note)+'</div>':'<div class="eco-note">Não há teste específico autorizado para este nó. O status permanecerá sem evidência até haver um endpoint homologado.</div>')+
   '<div class="eco-note" id="ecoProbeResult" role="status">'+esc(warning)+'</div></div>';
  const footer='<a class="dc-btn primary" href="'+esc(link)+'">Abrir módulo existente ↗</a>'+
     (probe?'<button class="dc-btn" id="ecoVerifyInDrawer" type="button">Consultar evidência real</button>':'');
  const ov=DC.openDrawer(n.title,html,{footer});
  ov.querySelector('.dc-drawer')?.classList.add('wide','eco-feature-drawer');
  const verifyBtn=ov.querySelector('#ecoVerifyInDrawer'),result=ov.querySelector('#ecoProbeResult');
  if(verifyBtn&&result&&probe)verifyBtn.addEventListener('click',async()=>{
    verifyBtn.disabled=true;result.textContent='Consultando a origem protegida…';
    const r=await DC.api(probe.url,{timeout:17000});
    const at=new Date().toLocaleString('pt-BR');
    result.textContent=(r.ok?'Consulta concluída':'Não foi possível consultar')+
      ' · '+at+' · '+(r.status?'HTTP '+r.status:'falha de rede')+
      ' · '+r.ms+'ms'+(r.requestId?' · Request ID: '+r.requestId:'')+
      '. '+(r.error||probe.note)+' Esta leitura não altera o sistema nem confirma o fluxo completo.';
    verifyBtn.disabled=false;
  });
 }
 // Rich status reflects only the exact evidence returned by that node.
 // A successful GET is an amber partial diagnostic, never full-green E2E.
 window.ecoReportNodeEvidence=(id,report)=>{
  if(!report||report.node!==id)return;
  captureProviderReadiness(id,report);
  const s=report.state;
  if(s==='excluded')setObserved(id,'unknown','Módulo excluído da homologação neste ciclo.','Inspector do Dev');
  else if(s==='attention'){
   const failed=(report.checks||[]).some(x=>['error','unavailable'].includes(x.state));
   setObserved(id,failed?'bad':'warn','Evidência específica de falha ou atenção. Abra o inspector para conferir a fonte e o horário.','/api/infra-scan · ecosystem-node');
  }else if(s==='partial'){
   const confirmed=(report.checks||[]).some(x=>x.state==='responsive'&&
    (['connectivity','provider-specific','provider','telemetry'].includes(x.level)||(x.level==='contract'&&x.contractValid===true)));
   setObserved(id,confirmed?'ok':'warn',
    confirmed?'A origem técnica deste módulo respondeu ao teste específico. QA da funcionalidade ainda pendente.':
     'A consulta foi parcial e não comprovou conectividade do recurso completo.',
    '/api/infra-scan · ecosystem-node');
  }
  else setObserved(id,'unknown','Sem testes completos deste recurso.','/api/infra-scan · ecosystem-node');
  updateView();
 };
 // A matriz autenticada atualiza somente os nós associados à prova específica.
 // Não distribuir "API respondeu" para módulos sem relação direta.
 window.ecoUseMatrixReport=report=>{
  if(!report?.ok||!Array.isArray(report.items))return;
  const mapping={
    dev_database:['console'],
    collectors:['dev-health','infra-jobs'],
    'ops:github':['infra-git'],
    'ops:audit':['sec-auditoria'],
    'vault:sra':['dev-secrets','sec-segredos'],
    'mobile:firebase':['mob-push'],
    'mobile:play':['mob-android'],
    'mobile:appstore':['mob-ios'],
    react_ready:['cliente'],
    client_auth:['cliente-login'],
    vercel:['infra-vercel','dev-deploy'],
    mobile_credentials:['mobile'],
    crm:['int-rd'],
    payments:['fin-ca'],
    webpush:['mob-push'],
    stores:['mob-android','mob-ios'],
    cloud:['mob-update'],
    'integration:rd_station':['int-rd'],
    'integration:conta_azul':['int-ca','fin-ca'],
    'integration:web_push':['mob-push','cliente-notificacoes'],
    'integration:gemini':['int-gemini'],
    'integration:meta_ads':['int-meta'],
    'integration:google_calendar':['int-google']
  };
  for(const result of report.items){
   const ids=mapping[result.id]||[];
   let state='unknown';
   if(result.status==='observed')state='ok';
   else if(result.status==='failed')state='bad';
   else if(result.status==='stale')state='warn';
   else if(result.status==='configured_unverified')state='warn';
   else if(result.status==='unverified' && !String(result.id).startsWith('ops:'))state='warn';
   // Sem chave / teste específico pendente continua cinza.
   const note=String(result.evidence||'')+' · '+String(result.next||'');
   for(const id of ids){
    // Uma configuração incompleta não certifica a função; cinza significa sem teste.
    // Não deixar readiness remoto da API colorir o login individual.
    if(result.id==='react_ready'&&id==='cliente')setObserved(id,state,
     'API do React respondeu ao readiness; login e demais fluxos da cliente ainda não homologados. '+note,
     String(result.source||'matriz de homologação'));
    else setObserved(id,state,note,String(result.source||'matriz de homologação'));
   }
  }
  updateView();
 };
 window.ecoUseNodeReport=report=>{
  if(!report?.ok||!Array.isArray(report.nodes))return;
  resetEvidence();
  for(const node of report.nodes)window.ecoReportNodeEvidence(node.node,node);
  draw();updateView();
 };
 window.openEcosystemNode=(id,viewId,skipDeep=false)=>{
  if(id==='root'){$('homologateAll')?.click();return}
  if(byId[id]?.targetId){viewId=id;id=byId[id].targetId}
  // Views are navigation, not new technical integrations or fake evidence.
  // The final card routes to the canonical module contract; no extra API endpoints.
  const visual=byId[viewId||id];
  if(window.EcoPwaControls?.open(visual?.id||id))return;
  if(!skipDeep&&window.EcoAppDeep?.open(visual?.id||id,id))return;
  if(!skipDeep&&window.EcoAxisControls?.open(visual?.id||id))return;
  if(visual?.viewOnly&&visual.children?.length){
   expanded.add(visual.id);window.ecoFocusConnection?.(visual.id);return;
  }
  if(typeof selected==='string'&&selected!==id&&!viewId&&byId[id])window.ecoFocusConnection?.(id);
  selectedHealth=viewId||id;
  // Web Push demands its own provider evidence, not the native-store operations drawer.
  if(viewId==='nav-webpush-vapid'&&window.openEcosystemDiagnostics?.(id,'Web Push · VAPID e assinatura'))return;
  if(id==='cliente-login'||id==='mob-biometria'){window.openEcosystemDiagnostics?.(id,byId[id]?.title||id);return}
  if(window.openEcosystemOperations?.(id))return;
  if(window.openEcosystemDiagnostics?.(id,byId[id]?.title||id))return;
  ordinaryDrawer(id);
 };
 $('inspectNode').onclick=()=>window.openEcosystemNode(selectedHealth);
 $('refreshHealth').onclick=verify;
 selectedHealth=typeof selected==='string'?selected:'cliente';
 updateView();
 verify();
 // Releitura moderada: não consultar 66 endpoints a cada clique nem saturar o banco.
 // O mapa mantém os últimos indicadores até a próxima leitura visível/autorizada.
 window.setInterval(()=>{if(document.visibilityState==='visible')verify()},300000);
})();


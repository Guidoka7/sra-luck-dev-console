/* Deep operational surfaces for all non-client ecosystem axes.
 * Only existing, allowlisted backend contract IDs can be inspected or mutated.
 * No local-only toggles or automatic side-effects on view/open.
 */
(()=>{
 'use strict';
 const api='/api/infra-scan?mode=ecosystem-node&node=';
 const profile={
  admin:{title:'Operação administrativa',intro:'Cadastros, agenda, SDR e atendimento. O painel Admin em desenvolvimento permanece fora do aceite E2E.',
   sections:[['Cadastros e contratos','admin-clientes'],['Funil e SDR','admin-comercial'],['Agenda e responsáveis','admin-agenda'],['Atendimento e documentos','admin-atendimento'],['Indicadores','admin-metricas']],
   configs:['admin-agenda'],warning:'O Admin não está homologado neste ciclo. Abrir esta central não executa alterações no painel administrativo.'},
  financeiro:{title:'Financeiro e cobrança',intro:'Recebíveis, validação documental, conciliação, elegibilidade e régua financeira.',
   sections:[['Recebíveis e vencimentos','fin-contas'],['Comprovantes e divergências','fin-conciliacao'],['Regras de liberação','fin-liberacao'],['Conta Azul, apenas conectividade','fin-ca'],['Campanhas e notificações','fin-campanhas']],
   configs:['fin-liberacao','fin-campanhas'],warning:'Nenhuma consulta efetua baixa, aprova comprovante ou dispara cobrança.'},
  console:{title:'Dev Console',intro:'Observabilidade, permissões técnicas, conexões e versão efetivamente implantada.',
   sections:[['Erros e métricas','dev-health'],['Painéis e módulos','dev-drawers'],['Segredos mascarados','dev-secrets'],['Implantações e ambiente','dev-deploy']],
   configs:[],warning:'Respostas da API não certificam CI aprovado, segurança nem deploy da main.'},
  infra:{title:'Infraestrutura e dados',intro:'Métricas de Supabase, Vercel, GitHub, rotinas, restauração e Power BI.',
   sections:[['CI por commit','infra-git'],['Versão na Vercel','infra-vercel'],['Métricas Supabase','infra-supabase'],['Backup e restauração','infra-backup'],['Agendadores e filas','infra-jobs'],['Power BI e auditoria','bi']],
   configs:[],warning:'Backups não são restaurados por este painel. Restauração exige teste em banco isolado.'},
  integracoes:{title:'Integrações externas',intro:'Cada conector usa sua própria origem, credenciais mascaradas e testes de provedor.',
   sections:[['RD Station CRM','int-rd'],['Conta Azul OAuth','int-ca'],['Meta Ads','int-meta'],['Google Calendar','int-google'],['Gemini','int-gemini']],
   configs:['int-rd','int-ca','int-gemini'],warning:'Provedor sem token ou contrato não pode ser marcado conectado por um HTTP genérico.'},
  marketing:{title:'Marketing evolutivo',intro:'Mapa por localização confirmada, origem do CRM, previsão, investimento e funil.',
   sections:[['Vendas por cidade e UF','mkt-mapa'],['Origem e campanhas','mkt-atribuicao'],['Investimento/Meta Ads','mkt-roi'],['Calendário anual','mkt-forecast'],['Funis e oportunidades','mkt-funil']],
   configs:['mkt-roi','mkt-forecast','marketing'],warning:'O painel comercial/Marketing em desenvolvimento não será homologado por uma consulta estrutural.'},
  notificacoes:{title:'Notificações',intro:'Web Push e FCM, rotinas e limites. Configurações compartilhadas pela central de notificações React.',
   sections:[['Web Push e assinatura','cliente-notificacoes'],['Firebase / FCM','mob-push'],['Campanhas e lotes','fin-campanhas']],
   configs:['cliente-notificacoes','fin-campanhas'],warning:'Ativar notificações financeiras pode produzir mensagens no ciclo programado. Nunca enviar lotes ao abrir o inspector.'},
  mobile:{title:'Distribuição e dispositivos',intro:'Android, iOS, atualização, biometria e diagnóstico Firebase/lojas.',
   sections:[['Android e APK','mob-android'],['iOS e TestFlight','mob-ios'],['Atualizações','mob-update'],['FCM e Web Push','mob-push'],['PIN e biometria','mob-biometria']],
   configs:[],warning:'A validação de credenciais FCM usa validate_only. Entrega real requer dispositivo QA.'},
  seguranca:{title:'Segurança e acesso',intro:'Papéis, RLS, rotas, auditoria e credenciais sob princípio do menor privilégio.',
   sections:[['Sessões e perfis','sec-sessoes'],['RLS e isolamento','sec-rls'],['Cofre e chaves','sec-segredos'],['Auditoria persistida','sec-auditoria'],['Privacidade de documentos','sec-privacidade']],
   configs:[],warning:'RLS habilitada não prova isolamento entre clientes; a verificação exige testes negativos com tokens QA.'},
  roadmap:{title:'Homologação e entregas',intro:'Contratos operacionais, QA de alterações, riscos e critérios de aceite.',
   sections:[['Checklist técnico','roadmap-checklist'],['Testes funcionais','roadmap-qa'],['Ambiente homologado','roadmap-hml'],['Riscos priorizados','roadmap-riscos'],['Evidência e aceite','roadmap-aceite'],['Auditoria de QA persistida','sec-auditoria']],
   configs:[],warning:'CI, commit, merge, deploy e HTTP 200 não aprovam automaticamente os 66 módulos.'}
 };
 const routeViews={notificacoes:'cliente-notificacoes','nav-webpush':'cliente-notificacoes','nav-firebase':'mob-push'};
 const allowedOps=new Set(['infra-git','infra-vercel','infra-supabase','dev-deploy','mobile','mob-android','mob-ios','mob-update','mob-push']);
 const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=String(value);return n};
 const authorized=permission=>{
  const user=DC.currentUser;
  return user?.role==='owner'||user?.permissions?.includes('*')||user?.permissions?.includes(permission);
 };
 function axisOf(id){
  let current=id;const visited=new Set();
  while(parents[current]&&parents[current]!=='root'&&!visited.has(current)){visited.add(current);current=parents[current]}
  return profile[current]?current:profile[id]?id:null;
 }
 function canonical(id){return byId[id]?.targetId||routeViews[id]||id}
 function button(label,callback,enabled=true){
  const b=el('button','dc-btn',label);b.type='button';b.disabled=!enabled;if(enabled)b.addEventListener('click',callback);return b;
 }
 function titleAndIntro(root,axis,id){
  root.append(el('p','eco-axis-kicker','OPERAÇÕES / '+axis.title.toUpperCase()));
  root.append(el('h3','eco-axis-title',byId[id]?.title||axis.title));
  root.append(el('p','eco-axis-intro',byId[id]?.summary||axis.intro));
  root.append(el('p','eco-axis-warning',axis.warning));
 }
 function readableCheck(c){
  const name=el('strong','',c.label||c.id||'Fonte');
  const st=el('span','eco-axis-check-state',String(c.state||'não testado').replaceAll('_',' '));
  st.dataset.state=c.state||'unknown';
  const row=el('div','eco-axis-check');
  row.append(name,st,el('small','',c.evidence||'Sem evidência específica'));
  const detail=[c.source,c.httpStatus?'HTTP '+c.httpStatus:null,Number.isFinite(c.latencyMs)?c.latencyMs+' ms':null].filter(Boolean).join(' · ');
  if(detail)row.append(el('small','eco-axis-muted',detail));
  return row;
 }
 function open(id){
  if(!byId[id])return false;
  const providerFor={ 'int-rd':'rd_station','int-ca':'conta_azul','fin-ca':'conta_azul','int-gemini':'gemini','int-meta':'meta_ads','int-google':'google_calendar','admin-comercial':'rd_station','nav-webpush-vapid':'web_push','nav-webpush-sub':'web_push' };
  if(providerFor[id]&&window.EcoProviderCenter?.open){void window.EcoProviderCenter.open(providerFor[id]);return true}
  const axisId=axisOf(id),axis=axisId&&profile[axisId];
  if(!axis)return false;
  const target=canonical(id),mode=byId[id]?.viewOnly===true?'Visão vinculada ao módulo '+target:'Contrato técnico '+target;
  const ov=DC.openDrawer(byId[id].title,'',{footer:'<span class="eco-axis-footer">Consulta protegida · sem mutações automáticas</span>'});
  ov.querySelector('.dc-drawer')?.classList.add('wide','eco-axis-drawer');
  const parent=ov.querySelector('.dc-drawer-body');
  const body=el('div','eco-axis');
  parent.replaceChildren(body);titleAndIntro(body,axis,id);
  const modeEl=el('p','eco-axis-source',mode+' · referência do backend');
  body.append(modeEl);
  const controls=el('div','eco-axis-tabs');
  const content=el('section','eco-axis-content');content.setAttribute('role','region');
  body.append(controls,content);
  let report=null,request=0,tab='overview';
  const tabs=[['overview','Operação'],['evidence','Evidências'],['settings','Configurações'],['qa','QA e aceite']];
  async function query(idToCheck=target){
   const r=await DC.api(api+encodeURIComponent(idToCheck),{timeout:29000});
   if(!r.ok||r.data?.ok!==true||r.data?.node!==idToCheck)return null;
   window.ecoReportNodeEvidence?.(idToCheck,r.data);
   return r.data;
  }
  function openNeighbor(targetId){
   const real=canonical(targetId);
   if(!byId[real])return;
   window.openEcosystemNode?.(real,real);
  }
  function renderOverview(){
   content.append(el('h3','','Funções reais do eixo'));
   const grid=el('div','eco-axis-grid');
   for(const [label,itemId] of axis.sections){
    const card=el('article','eco-axis-card');card.append(el('strong','',label));
    const desc=byId[itemId]?.summary||'Consultar o contrato e a fonte deste módulo';
    card.append(el('p','',desc));
    const c=el('div','eco-axis-card-actions');
    c.append(button('Abrir módulo',()=>openNeighbor(itemId)));
    c.append(button('Consultar fonte',async()=>{
     const status=el('p','eco-axis-live','Consultando…');card.append(status);
     const r=await query(itemId);
     status.textContent=r?'Resultado: '+r.state+' · '+r.checks.filter(x=>x.state==='responsive').length+'/'+r.checks.length+' verificações responderam. QA funcional '+(r.functionalVerified?'comprovado.':'não comprovado.'):'Falha ou acesso negado. Nenhuma função aprovada.';
    }));
    card.append(c);grid.append(card);
   }
   content.append(grid);
   if(report){
    const info=el('div','eco-axis-summary');
    info.append(el('strong','','Contrato do módulo selecionado'));
    info.append(el('span','',report.title+' · '+report.state+' · '+(report.contractVerified?'Contrato verificado':'Sem contrato integral')+' · '+(report.functionalVerified?'QA funcional comprovado':'QA funcional pendente')));
    content.append(info);
    const caps=el('div','eco-axis-caps');
    for(const cap of report.capabilities||[])caps.append(el('p','', (cap.available?'◉ ':'○ ')+cap.name+' — '+(cap.available?'Consulta técnica disponível.':'Ainda não confirmada.')));
    content.append(caps);
   }
   if(allowedOps.has(target)){
    const key={'infra-supabase':'supabase','infra-vercel':'vercel','infra-git':'github',
     'dev-deploy':'vercel','mobile':'stores','mob-android':'stores','mob-ios':'stores',
     'mob-update':'stores','mob-push':'stores'}[target];
    const panel=el('div','eco-axis-embedded-ops'),entry=el('section','eco-axis-setting');
    entry.append(el('strong','','Operações e configurações do provedor · no próprio drawer'));
    const load=button('Carregar painel técnico',async()=>{
     if(!key)return;
     load.disabled=true;panel.replaceChildren(el('p','eco-axis-source','Consultando '+key+' com a fonte real…'));
     try{
      const response=await DC.api('/api/infra-scan?mode=module-ops&module='+encodeURIComponent(key),{timeout:30000});
      if(!panel.isConnected)return;
      if(!response.ok||!response.data){panel.textContent='Não foi possível confirmar a fonte. Nenhum controle foi habilitado.';return}
      window.EcoModuleOperations?.render?.(response.data,panel,key,target,true);
     }catch{panel.textContent='O diagnóstico técnico falhou; configuração não confirmada.'}
     finally{load.disabled=false}
    });
    entry.append(load,panel);content.append(entry);
   }
   if(report?.editor)content.append(button('Configurar '+report.editor+' aqui no drawer',()=>window.EcoProviderCenter?.open?.(report.editor),authorized('integrations.view')));
  }
  function renderEvidence(){
   content.append(el('h3','','Evidência independente por fonte'));
   if(!report){content.append(el('p','eco-axis-warning','Leitura não confirmada. Nenhuma conclusão operacional.'));return}
   content.append(el('p','eco-axis-intro',report.verification||'Sem prova.'),
    el('p','eco-axis-source','Consultado em '+(report.checkedAt||'horário ausente')+' · ambiente de origem definido no backend'));
   const list=el('div','eco-axis-checks');
   for(const c of report.checks||[])list.append(readableCheck(c));
   content.append(list);
   content.append(button('Abrir diagnóstico completo',()=>window.openEcosystemDiagnostics?.(target,report.title)));
  }
  async function loadConfiguration(source,mount,trigger){
   trigger.disabled=true;mount.replaceChildren(el('p','eco-axis-intro','Consultando o contrato real e permissões…'));
   try{
    const r=source===target?report:await query(source);
    if(!mount.isConnected)return;
    if(!r?.configuration&&!r?.editor){mount.replaceChildren(el('p','eco-axis-warning','Este módulo não possui configuração editável confirmada. O diagnóstico permanece apenas de leitura.'));return}
    mount.replaceChildren();
    window.EcoModuleSettings?.render?.(mount,r);
   }catch{mount.replaceChildren(el('p','eco-axis-warning','O servidor não confirmou essa configuração.'))}
   finally{trigger.disabled=false}
  }
  function renderSettings(){
   content.append(el('h3','','Configurações existentes no sistema'));
   content.append(el('p','eco-axis-intro','Somente formulários publicados pelo backend são editáveis. A gravação exige permissão, confirmação, concorrência verificada e releitura.'));
   const sources=[target,...(axis.configs||[])].filter((x,i,a)=>a.indexOf(x)===i);
   let available=0;
   for(const source of sources){
    const known=source===target?report:null;
    // Other sources are resolved by fetching their authenticated, allowlisted contract.
    const wrap=el('section','eco-axis-setting');
    const name=byId[source]?.title||source;
    wrap.append(el('strong','',name));
    if(source===target&&!known?.configuration&&!known?.editor){
     wrap.append(el('p','eco-axis-muted','Não há editor cadastrado neste contrato.'));content.append(wrap);continue;
    }
    available++;
    const result=el('div','eco-axis-setting-result');
    const b=button('Carregar configuração real',()=>loadConfiguration(source,result,b));
    wrap.append(b,result);content.append(wrap);
   }
   if(!available)content.append(el('p','eco-axis-warning','Nenhum controle editável foi validado para este eixo. Use os módulos relacionados para inspecionar fontes e pendências.'));
   // Links para outras páginas não são necessários: cada serviço é operado no próprio drawer.
  }
  function renderQA(){
   content.append(el('h3','','QA e critério de aceite'));
   if(!report?.qa){content.append(el('p','eco-axis-warning','Plano de QA não retornado. Nenhum cenário aprovado.'));return}
   const qa=report.qa;
   content.append(el('p','eco-axis-intro',qa.note||'A execução isolada não aprova todo o módulo.'));
   if(qa.moduleApproved)content.append(el('p','eco-axis-confirmed','Existe evidência funcional persistida para um cenário autorizado; confira o escopo.'));
   else content.append(el('p','eco-axis-warning','Nenhum aceite funcional completo foi comprovado.'));
   for(const requirement of qa.requirements||[]){
    const c=el('article','eco-axis-qa-card');
    c.append(el('strong','',requirement.label||'Requisito'),
     el('p','',requirement.evidenceRequired||'Exige prova na fonte real'));
    content.append(c);
   }
   for(const scenario of qa.scenarios||[]){
    const c=el('article','eco-axis-qa-card');c.append(el('strong','',scenario.label));
    if(!scenario.executable){c.append(el('p','','QA de alteração exige uma mudança real autorizada, confirmada por releitura.'));content.append(c);continue}
    const result=el('p','eco-axis-result','Pronto para reteste específico, sem aprovar automaticamente o módulo.');result.setAttribute('role','status');
    const run=button('Executar teste autorizado',async()=>{
     if(!window.confirm('Executar o cenário real '+scenario.label+'? O resultado e o ator serão registrados na auditoria.'))return;
     run.disabled=true;result.textContent='Executando a fonte autorizada…';
     try{
      const r=await DC.api('/api/infra-scan?mode=ecosystem-qa-run',
       {method:'POST',body:{node:target,scenario:scenario.id},timeout:55000});
      if(!r.ok||!r.data?.report){result.textContent='Teste não confirmado: '+(r.error||'HTTP '+r.status);return}
      result.textContent=(r.data.report.passed?'Cenário passou':'Cenário falhou')+
       ' · '+(r.data.evidenceSaved?'auditoria persistida '+r.data.evidence.id:'SEM prova de persistência')+
       ' · nenhuma aprovação automática de módulo.';
      const verified=await query();
      if(verified)report=verified;
     }catch{result.textContent='Falha não confirmada. Inspecione a auditoria antes de repetir.'}
     finally{run.disabled=false}
    },authorized(scenario.permission));
    c.append(run,result);content.append(c);
   }
   for(const r of qa.results||[]){
    const row=el('p','eco-axis-source',(r.passed?'PASSOU':'FALHOU')+' · '+r.label+' · '+r.finishedAt+' · evidencia '+r.id);
    content.append(row);
   }
  }
  function show(next){
   tab=next;content.replaceChildren();
   for(const b of controls.children){const active=b.dataset.tab===next;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active))}
   if(next==='overview')renderOverview();
   if(next==='evidence')renderEvidence();
   if(next==='settings')renderSettings();
   if(next==='qa')renderQA();
  }
  for(const [key,label] of tabs){
   const b=button(label,()=>show(key));b.dataset.tab=key;b.setAttribute('role','tab');controls.append(b);
  }
  controls.setAttribute('role','tablist');
  show('overview');
  const footer=el('div','eco-axis-refresh');
  const status=el('span','eco-axis-source','Consultando fontes autenticadas…');
  const refresh=button('↻ Reconsultar contrato',async()=>{
   const seq=++request;refresh.disabled=true;status.textContent='Consultando…';
   try{const x=await query();if(seq!==request||!body.isConnected)return;
    report=x;status.textContent=x?'Consultado '+x.checkedAt+' · '+x.state:'A fonte não confirmou os dados.';
    show(tab);
   }catch{if(seq===request){report=null;status.textContent='Sem resposta confirmada';show(tab)}}
   finally{if(seq===request)refresh.disabled=false}
  });
  footer.append(refresh,status);body.append(footer);
  refresh.click();
  return true;
 }
 window.EcoAxisControls={open,profile,canonical};
 if(typeof module!=='undefined'&&module.exports)module.exports={profile,canonical};
})();

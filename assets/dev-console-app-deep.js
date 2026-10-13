/* App da Cliente — deep inspectors with real server contracts.
 * Navigation groups are UI-only. No fictitious toggle or false E2E badge.
 */
(()=>{
 'use strict';
 const api='/api/infra-scan?mode=ecosystem-node&node=';
 const make=(tag,cls,value)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;
 };
 const sectionTitles={
  'cliente':'APP DA CLIENTE · CENTRO DE CONTROLE',
  'nav-app-platforms':'DISTRIBUIÇÃO POR PLATAFORMA',
  'nav-app-core':'MESMA ORIGEM · TRÊS APLICATIVOS',
  'nav-pwa':'PWA · NAVEGADOR',
  'nav-android':'ANDROID · APK / PLAY CONSOLE',
  'nav-ios':'iOS · TESTFLIGHT / APP STORE',
  'nav-app-rules':'REGRAS DO BACKEND COMPARTILHADO',
  'nav-app-processes':'PROCESSOS FINANCEIROS E OPERACIONAIS',
  'nav-app-settings':'CONFIGURAÇÃO GERAL · TRÊS PLATAFORMAS'
 };
 const configSources={
  'nav-app-rules':['cliente-login','cliente-liberacao','admin-agenda'],
  'nav-app-settings':['cliente-login']
 };
 const focusTargets=new Set([...Object.keys(sectionTitles)]);
 const labels={
  functional:'QA funcional comprovado',
  partial:'Consulta técnica parcial',
  attention:'Exige atenção',
  pending:'Sem prova funcional',
  excluded:'Fora do escopo'
 };
 function open(id,canonicalId){
  const node=byId[id];
  if(!node||(!focusTargets.has(id)&&!(node.viewOnly&&node.qaManual)))return false;
  const isGroup=focusTargets.has(id);
  const content=make('div','eco-deep');
  content.append(make('div','eco-deep-kicker',sectionTitles[id]||'CONTRATO FUNCIONAL · TESTE PENDENTE'));
  content.append(make('p','eco-deep-intro',node.summary||'Esta função requer conferência técnica específica.'));
  const note=make('p','eco-deep-clarifier',
   'O status de API mede somente a fonte consultada. Nenhuma mudança de pagamento, senha, PIN, recibo ou permissão é presumida.');
  content.append(note);
  const branch=make('div','eco-deep-grid');
  const children=isGroup?(node.children||[]):[node];
  const openRelated=(n)=>{
   if(window.EcoPwaControls?.open(n.id))return;
   if(n.children?.length){window.ecoFocusConnection?.(n.id);open(n.id,n.id);return}
   if(n.viewOnly&&n.qaManual){window.openEcosystemNode?.(n.targetId,n.id,true);return}
   window.openEcosystemNode?.(n.targetId||n.id,n.id,true);
  };
  function card(n){
   const c=make('article','eco-deep-card');
   const header=make('div','eco-deep-card-heading');
   header.append(make('strong','',n.title));
   let seq=0;
   const status=make('span','eco-deep-status','Não consultado');
   header.append(status);c.append(header);
   c.append(make('p','eco-deep-card-desc',n.summary||'Consulte o módulo para ver o contrato e a origem da evidência.'));
   const manual=n.qaManual===true&&!window.EcoPwaControls?.views[n.id];
   if(manual)c.append(make('p','eco-deep-warn','Não existe controle editável específico confirmado. A verificação vinculada não aprova este fluxo.'));
   const actions=make('div','eco-deep-card-actions');
   const target=n.targetId||n.id;
   const mode=n.children?.length?'Explorar submódulos':manual?'Ver diagnóstico relacionado':'Abrir módulo e configurações';
   const action=make('button','dc-btn',mode);action.type='button';
   action.addEventListener('click',()=>openRelated(n));actions.append(action);
   if(!n.children?.length){
    const probe=make('button','dc-btn','Consultar evidência real');probe.type='button';
    const proof=make('div','eco-deep-proof','');proof.setAttribute('role','status');
    probe.addEventListener('click',async()=>{
     const ticket=++seq;probe.disabled=true;status.textContent='Consultando…';
     try{
      if(!await DC.guard()){status.textContent='Sessão requerida';return}
      const pwa=Boolean(window.EcoPwaControls?.views[n.id]);
      const result=await DC.api(pwa?'/api/infra-scan?mode=ecosystem-pwa&node='+encodeURIComponent(n.id):api+encodeURIComponent(target),{timeout:29000});
      if(ticket!==seq||!c.isConnected)return;
      if(!result.ok||!result.data?.ok){
       status.textContent='Não confirmado';
       proof.textContent=result.error||'O servidor não retornou diagnóstico válido. Nenhum fluxo aprovado.';
       return;
      }
      const report=result.data;
      status.textContent=labels[report.state]||'Não comprovado';
      status.dataset.state=report.state||'pending';
      proof.replaceChildren();
      for(const check of report.checks||[]){
       const row=make('div','eco-deep-proof-row');
       row.append(make('strong','',check.label||check.id||'Verificação'));
       row.append(make('span','',check.state+' · '+(check.evidence||'Sem resultado')+' · '+(check.source||'Origem não confirmada')));
       proof.append(row);
      }
      // The existing indicator is updated only from that canonical, authenticated report.
      window.ecoReportNodeEvidence?.(pwa?n.id:target,report);
      if(report.configuration&&!manual&&!actions.querySelector('[data-real-settings]')){
       const attach=make('button','dc-btn','Carregar campos reais deste módulo');attach.dataset.realSettings='1';
       attach.type='button';attach.addEventListener('click',()=>{
        attach.remove();window.EcoModuleSettings?.render?.(proof,report);
       });actions.append(attach);
      }
     }catch{if(ticket===seq){status.textContent='Erro na consulta';proof.textContent='Falha na leitura. Nenhuma confirmação disponível.'}}
     finally{probe.disabled=false}
    });
    actions.append(probe);c.append(actions,proof);
   }else c.append(actions);
   return c;
  }
  children.forEach(n=>branch.append(card(n)));
  content.append(branch);
  if(configSources[id]){
   const config=make('section','eco-deep-config');
   config.append(make('h3','','Alterações autorizadas pelo backend'));
   config.append(make('p','',
    'Estes editores usam os campos reais do React e verificam a gravação por releitura. Sem autorização, ficam somente para consulta.'));
   const options=make('div','eco-deep-config-actions');
   for(const source of configSources[id]){
    const label={ 'cliente-login':'Acesso da cliente (parcela e procedimento)',
     'cliente-liberacao':'Percentuais mínimos por plano',
     'admin-agenda':'Prazo e teto de liberação' }[source]||source;
    const btn=make('button','dc-btn',label);btn.type='button';
    const mount=make('div','eco-deep-config-mount');
    btn.addEventListener('click',async()=>{
     if(!await DC.guard())return;
     btn.disabled=true;mount.replaceChildren(make('p','','Consultando contrato e permissões…'));
     try{
      const result=await DC.api(api+encodeURIComponent(source),{timeout:29000});
      if(!result.ok||!result.data?.configuration){
       mount.replaceChildren(make('p','eco-deep-warn','Configuração não confirmada no servidor. Nada será editado.'));return;
      }
      mount.replaceChildren();window.EcoModuleSettings?.render?.(mount,result.data);
      window.ecoReportNodeEvidence?.(source,result.data);
     }catch{mount.replaceChildren(make('p','eco-deep-warn','Não foi possível consultar o editor real.'))}
     finally{btn.disabled=false}
    });options.append(btn,mount);
   }
   config.append(options);content.append(config);
  }
  const footer=make('div','eco-deep-footer');
  footer.append(make('span','','Diagnóstico específico · leitura protegida · sem ações financeiras automáticas'));
  content.append(footer);
  const ov=DC.openDrawer(node.title,'',{});
  ov.querySelector('.dc-drawer-body')?.replaceChildren(content);
  ov.querySelector('.dc-drawer')?.classList.add('wide','eco-deep-drawer');
  return true;
 }
 window.EcoAppDeep={open};
})();

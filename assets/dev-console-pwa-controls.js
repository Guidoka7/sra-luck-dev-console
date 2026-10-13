/* PWA controls must operate on the application origin, never on the Console SW. */
(()=>{'use strict';
 const views={
  'nav-pwa-deploy':{title:'Versão e deploy PWA',device:'version'},
  'nav-pwa-worker':{title:'Service Worker e cache',device:'worker'},
  'nav-pwa-install':{title:'Instalar no dispositivo',device:'install'},
  'nav-pwa-webpush':{title:'Permissões Web Push',device:'push'},
  'nav-pwa-session':{title:'Sessão e expiração web',device:'session'}
 };
 const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
 function open(id){
  const view=views[id];if(!view)return false;
  const root=el('section');root.className='eco-deep';
  root.append(el('p','Origem e recursos publicados do PWA; controles de dispositivo são executados no aplicativo.'));
  const status=el('p','Consultando a origem configurada…');status.setAttribute('role','status');
  const results=el('div'),actions=el('div');actions.className='eco-deep-card-actions';
  const retry=el('button','Consultar novamente');retry.type='button';retry.className='dc-btn';
  root.append(status,results,actions,retry);
  const overlay=DC.openDrawer(view.title,'',{});overlay.querySelector('.dc-drawer-body')?.replaceChildren(root);
  async function load(){
   retry.disabled=true;actions.replaceChildren();results.replaceChildren();status.textContent='Consultando…';
   try{
    const r=await DC.api('/api/infra-scan?mode=ecosystem-pwa&node='+encodeURIComponent(id),{timeout:25000});
    if(!root.isConnected)return;
    if(!r.ok||r.data?.node!==id){status.textContent=r.error||'Não foi possível consultar este controle.';return}
    const report=r.data;status.textContent=report.origin?'Aplicativo: '+report.origin+' · '+report.checkedAt:'Origem não configurada.';
    for(const check of report.checks||[]){const row=el('article');row.className='eco-module-test';row.append(el('strong',check.label),el('p',check.evidence));results.append(row)}
    window.ecoReportNodeEvidence?.(id,report);
    if(report.origin&&report.deviceToolsAvailable){
     const url=new URL(report.origin);if(!['https:','http:'].includes(url.protocol))throw Error('Origem inválida');
     const link=el('a',id==='nav-pwa-install'?'Instalar no navegador deste dispositivo':'Abrir controles no aplicativo');
     link.href=url.origin+'/pwa-diagnostico.html?controle='+view.device;link.target='_blank';link.rel='noopener noreferrer';link.className='dc-btn primary';actions.append(link);
    }else{const link=el('a','Configurar conexão com o aplicativo');link.href='conexoes.html';link.className='dc-btn';actions.append(link)}
    if(id==='nav-pwa-webpush'){
     const b=el('button','Configurar provedor Web Push / VAPID');b.type='button';b.className='dc-btn';
     b.addEventListener('click',()=>window.EcoProviderCenter?.open('web_push'));actions.append(b);
    }
    if(id==='nav-pwa-deploy'){
     const b=el('button','Consultar versão e deployments');b.type='button';b.className='dc-btn';
     b.addEventListener('click',()=>window.openEcosystemNode?.('infra-vercel','infra-vercel'));actions.append(b);
    }
   }catch{status.textContent='Falha ao consultar o PWA. Tente novamente.'}finally{retry.disabled=false}
  }
  retry.addEventListener('click',load);void load();return true;
 }
 window.EcoPwaControls={open,views};
})();

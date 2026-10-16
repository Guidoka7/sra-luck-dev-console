/* Firebase FCM na área de Integrações, reutilizando o cofre e as rotas oficiais existentes. */
(()=>{
'use strict';
let cached=null,lastAt=0;
const API='/api/infra-scan?mode=mobile-firebase-status';
const esc=s=>DC.esc(String(s??''));
const verified=d=>d?.providers?.firebase && typeof d.providers.firebase==='object';
async function load(force=false){
 if(!force&&cached && Date.now()-lastAt<300000)return cached;
 let r;try{r=await DC.api(API,{timeout:11000})}catch{cached=null;return null;}
 if(!r?.ok||!verified(r.data)){cached=null;return null;}
 cached=r.data;lastAt=Date.now();return cached;
}
function normalize(data){return DCIntegrationReports.normalizeFirebase(data);}
function card(data){return normalize(data);}
async function updateScreen(data){
 if(typeof I!=='undefined'&&I.status){
  const all=I.status.integracoes||[];
  I.status.integracoes=[...all.filter(x=>x.id!=='firebase'),normalize(data)];
  I.firebase=data;
  if(typeof renderServices==='function')renderServices();
  if(typeof summary==='function')summary();
 }
}
async function test(btn){
 const r=await DC.action(btn,async()=>{
  const d=await load(true);
  await updateScreen(d);
  return{ok:Boolean(d),data:d};
 });
 const x=normalize(r?.ok?r.data:null);
 const info=DCIntegrationReports.summary(x);
 DC.toast(info.title+'. '+info.description,!r?.ok||x.estado!=='firebase_autenticado');
 return r;
}
function open(){
 const data=(typeof I!=='undefined'?I.firebase:null)||cached;
 const x=normalize(data);
 const s=DCIntegrationReports.summary(x);
 const state=x.estado==='firebase_autenticado'?'Credencial autenticada · entrega não testada':
   x.estado==='firebase_erro'?'Não autenticado':'Sem comprovação de autenticação';
 const overview='<div class="dc-int-firebase-summary"><div class="dc-int-firebase-head">'+
  '<div class="dc-int-firebase-brand"><img src="assets/logos/firebase.svg" alt="Logo Firebase" loading="lazy"/>'+
  '<strong>Firebase Cloud Messaging (FCM)</strong></div><span>'+esc(state)+'</span></div>'+
  '<p>'+esc(s.description)+'</p>'+
  '<div class="dc-int-readable-facts"><div><small>Projeto</small><b>'+esc(x.projectId||data?.providers?.firebase?.reactSource?.projectId||'Não confirmado')+'</b></div>'+
  '<div><small>Envio de push</small><b>Não comprovado</b></div>'+
  '<div><small>Entrega no aparelho</small><b>Não comprovada</b></div></div>'+
  '<p class="dc-int-readable-note">O Firebase já tem rotas de diagnóstico técnico no Console. Este painel usa o mesmo cofre e as mesmas permissões, sem criar outra credencial.</p>'+ 
  '<button class="dc-btn primary" type="button" data-fcm-open-credentials>Cadastrar / atualizar chaves</button><button class="dc-btn" type="button" data-open-shared-push>Templates e funções do Push</button></div>'; 
 const footer='<button class="dc-btn primary" type="button" data-fcm-recheck>Reverificar autenticação</button>';
 const ov=DCIntegracoes.abrirLivre('firebase','Firebase · Cloud Messaging',[
  ['visao','Visão geral',overview],
  ['credenciais','Configuração e teste','<div data-fcm-secrets></div><div data-fcm-qa-panel></div><div data-firebase-tools></div>'],
  ['historico','Limites da verificação','<div class="dc-note">A autenticação OAuth é a única evidência de conexão deste diagnóstico. Nem a credencial salva nem o HTTP 200 de validate_only comprovam notificação entregue ao dispositivo. Para QA real, utilize um aparelho autorizado e confirme o recebimento.</div>'+
   '<details><summary>Detalhes técnicos</summary><pre>'+esc(JSON.stringify({state:x.mobileState,checkedAt:x.ultimaVerificacao,notificationDelivery:x.notificationDelivery},null,2))+'</pre></details>']
 ],footer);
 if(!ov)return;
 ov.querySelector('[data-fcm-open-credentials]')?.addEventListener('click',()=>{
  ov.querySelector('.dc-int-drawer-nav [data-aba="credenciais"]')?.click();
 });
 const vaultHost=ov.querySelector('[data-fcm-secrets]');
 if(vaultHost&&window.DCFirebaseCredentials){
  void DCFirebaseCredentials.render(vaultHost,{
   afterSave:async()=>{
    const fresh=await load(true);
    await updateScreen(fresh);
   }
  });
 }
 const qaHost=ov.querySelector('[data-fcm-qa-panel]');
 if(qaHost&&window.DCFcmQA?.mount)window.DCFcmQA.mount(qaHost);
 const host=ov.querySelector('[data-firebase-tools]');
 if(host&&window.renderMobileOps){
  host.dataset.platformContext='integration-firebase';
  window.renderMobileOps(data||{providers:{}},host,'integration-firebase',true);
 }
 ov.querySelector('[data-fcm-recheck]')?.addEventListener('click',async e=>{
  const r=await test(e.currentTarget);
  if(!r?.ok)return;
  // Atualiza a apresentação, mas não fecha o drawer enquanto houver edições no cofre.
  const s2=DCIntegrationReports.summary(normalize(r.data));
  const desc=ov.querySelector('.dc-int-firebase-summary p');
  if(desc)desc.textContent=s2.description;
  const stateElement=ov.querySelector('.dc-int-firebase-head span');
  if(stateElement)stateElement.textContent=s2.title;
  const host2=ov.querySelector('[data-firebase-tools]');
  if(host2?.isConnected&&window.renderMobileOps)window.renderMobileOps(r.data,host2,'integration-firebase',true);
 });
 window.lucide?.createIcons();
}
window.DCIntegrationFirebase={load,normalize,card,test,open,updateScreen};
})();

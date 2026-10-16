/* Envio FCM de homologação: aparelho salvo uma vez no cofre, envio por um clique.
 * Não armazena token no navegador, na URL ou em logs.
 */
(()=>{
'use strict';
const API='/api/infra-scan?mode=mobile-fcm-qa';
const field=(tag,cls,text)=>{
 const e=document.createElement(tag);
 if(cls)e.className=cls;
 if(text!==undefined)e.textContent=text;
 return e;
};
function mount(root){
 if(!root)return;
 root.replaceChildren();
 const card=field('section','dc-fcm-qa-panel');
 card.append(field('h4','dc-fcm-qa-heading','Notificação real de teste · Android QA'));
 card.append(field('p','dc-fcm-qa-desc',
  'Cadastre seu APK de teste uma única vez. Depois envie quantas notificações precisar, com um toque, sem copiar token novamente.'));
 const info=field('p','dc-fcm-qa-state','Verificando aparelho cadastrado…');
 info.setAttribute('role','status');
 const register=field('div','dc-fcm-qa-registration');
 const label=field('label','','Token FCM do APK de homologação');
 const token=field('input','dc-input');
 token.type='password';
 token.maxLength=4096;
 token.autocomplete='off';
 token.spellcheck=false;
 token.placeholder='Cole o token FCM somente neste cadastro';
 token.setAttribute('aria-label','Token FCM do aparelho QA');
 const save=field('button','dc-btn','Salvar aparelho QA');
 save.type='button';
 label.append(token);
 register.append(label,save);
 const controls=field('div','dc-fcm-qa-send-controls');
 const send=field('button','dc-btn primary','Enviar teste agora');
 send.type='button';
 send.disabled=true;
 const change=field('button','dc-btn','Trocar aparelho QA');
 change.type='button';
 const received=field('button','dc-btn','Confirmar recebimento no Android');
 received.type='button';
 received.hidden=true;
 controls.append(send,change);
 const result=field('p','dc-fcm-qa-result','');
 result.setAttribute('role','status');
 card.append(info,register,controls,result,received);
 card.append(field('p','dc-fcm-qa-caption',
  'Envio exclusivo ao aparelho QA cadastrado. Sem limite diário ou intervalo impostos pelo Console; permanecem as cotas do Firebase. O aceite do Firebase não comprova recebimento no Android.'));
 root.append(card);
 let configured=false,opened=false,busy=false,validStatus=false;
 const view=()=>{
  register.hidden=configured&&!opened;
  controls.hidden=!configured;
  send.disabled=busy||!configured||!validStatus;
  save.disabled=busy||!validStatus;
  change.disabled=busy;
  received.disabled=busy;
 };
 const setBusy=v=>{busy=v;view()};
 const refresh=async()=>{
  try{
   const r=await DC.api(API,{timeout:14000});
   validStatus=Boolean(r?.ok&&r.data?.enabled===true);
   configured=Boolean(validStatus&&r.data?.configured===true);
   if(!validStatus){
    info.textContent='Não foi possível conferir o cadastro QA. Verifique a sessão e tente novamente.';
    result.textContent='';
   }else if(configured){
    info.textContent='Aparelho QA salvo no cofre criptografado. Pronto para enviar testes.';
    opened=false;
   }else{
    info.textContent='Nenhum aparelho QA salvo ainda. Cadastre o token uma vez para começar.';
    opened=true;
   }
  }catch{
   validStatus=false;configured=false;opened=false;
   info.textContent='Cofre indisponível ou sessão expirada. Reabra as integrações.';
  }
  view();
 };
 save.addEventListener('click',async()=>{
  if(busy||!validStatus)return;
  const deviceToken=token.value.trim();
  if(!/^[A-Za-z0-9_:\-.]{32,4096}$/.test(deviceToken)){
   result.textContent='Cole um token FCM válido gerado pelo APK da Sra. Luck.';return;
  }
  setBusy(true);result.textContent='Validando no Firebase e salvando o aparelho no cofre…';
  try{
   const r=await DC.api(API,{method:'POST',body:{action:'enroll',deviceToken},timeout:37000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar o cadastro.';
   if(r?.ok&&r.data?.deviceAuthorized===true){
    token.value='';
    await refresh();
    result.textContent='Aparelho salvo! A partir de agora, toque em Enviar teste agora sempre que quiser.';
   }
  }catch{result.textContent='Cadastro sem confirmação. Não envie o token novamente até verificar seu estado.'}
  finally{setBusy(false)}
 });
 change.addEventListener('click',()=>{
  opened=!opened;
  token.value='';
  result.textContent=opened?'Cole o token do novo APK e toque em Salvar aparelho QA.':'';
  view();
 });
 send.addEventListener('click',async()=>{
  if(busy||!validStatus||!configured)return;
  setBusy(true);
  received.hidden=true;
  result.textContent='Enviando ao aparelho QA salvo…';
  try{
   // Intentionally sends NO token: the server reads only its encrypted QA vault.
   const r=await DC.api(API,{method:'POST',body:{action:'send'},timeout:37000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar a tentativa. Confira a auditoria.';
   if(r?.ok&&r.data?.acceptedByFcm===true){
    received.hidden=false;
    result.textContent='Firebase aceitou o envio. Confira a notificação no Android.';
   }
  }catch{result.textContent='Resultado do envio desconhecido. Confira o Android e a auditoria antes de repetir.'}
  finally{setBusy(false)}
 });
 received.addEventListener('click',async()=>{
  if(busy)return;
  setBusy(true);
  result.textContent='Registrando confirmação visual do recebimento…';
  try{
   const r=await DC.api(API,{method:'POST',body:{action:'received'},timeout:20000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível registrar a confirmação.';
   if(r?.ok&&r.data?.confirmedByTester)received.hidden=true;
  }catch{result.textContent='Não foi possível registrar a confirmação visual.'}
  finally{setBusy(false)}
 });
 view();void refresh();
}
if(typeof window!=='undefined')window.DCFcmQA={mount};
})();

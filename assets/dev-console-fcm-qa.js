/* Envio FCM QA explicitamente manual. Nenhum token é enviado a logs ou relatórios. */
(()=>{
'use strict';
const API='/api/infra-scan?mode=mobile-fcm-qa';
const field=(kind,cls,txt)=>{const e=document.createElement(kind);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
function mount(root){
 const box=field('details','ops-mobile-config dc-fcm-qa-panel');
 box.append(field('summary','','Envio real para um aparelho QA · confirmação obrigatória'));
 const content=field('div','ops-mobile-test');
 content.append(field('p','ops-subtle','Somente teste manual para UM token explicitamente autorizado. Nunca envia mensagens para clientes, listas ou campanhas. Até 3 envios em 24 horas, com intervalo mínimo de 1 hora.'));
 const token=field('input','dc-input');
 token.type='password';token.maxLength=4096;token.autocomplete='off';token.placeholder='Token FCM do APK de homologação';
 token.setAttribute('aria-label','Token FCM do aparelho de homologação');
 const info=field('p','ops-mobile-secret-feedback','Consultando autorização do dispositivo…');info.setAttribute('role','status');
 const buttons=field('div','dc-fcm-qa-buttons');
 const enroll=field('button','dc-btn','Autorizar este aparelho QA');
 const send=field('button','dc-btn primary','Enviar notificação real de teste');
 enroll.type=send.type='button';send.disabled=true;
 const receive=field('button','dc-btn','Marcar recebimento confirmado no celular');
 receive.type='button';receive.hidden=true;
 const message=field('div','dc-fcm-qa-result');
 message.setAttribute('role','status');
 let authorized=false;
 const loading=(state)=>{enroll.disabled=state;send.disabled=state||!authorized;};
 async function refresh(){
  try{
   const r=await DC.api(API,{timeout:12000});
   authorized=Boolean(r?.ok&&r.data?.configured&&r.data?.enabled);
   info.textContent=r?.ok?(authorized?
    'Um aparelho QA já está autorizado. Informe o token desse mesmo aparelho para testar.':
    'Nenhum aparelho QA autorizado. Primeiro autorize o dispositivo com seu token FCM.'):
    'O status de autorização não pôde ser confirmado. Confira sua sessão e permissões.';
  }catch{authorized=false;info.textContent='Autorização QA indisponível neste momento.';}
  send.disabled=!authorized;
 }
 async function call(action,phrase){
  const deviceToken=token.value.trim();
  if(!deviceToken){message.textContent='Cole primeiro o token FCM do APK de homologação.';return;}
  if(!/^[A-Za-z0-9_:\-.]{32,4096}$/.test(deviceToken)){
   message.textContent='Token inválido. Recopie o token FCM do aparelho QA.';return;
  }
  const confirmed=window.prompt(action==='send'?
   'ATENÇÃO: uma notificação REAL será enviada somente ao aparelho QA autorizado. Digite ENVIAR TESTE FCM para confirmar.':
   'Confirme que o token pertence ao APK de homologação. Digite AUTORIZAR DISPOSITIVO QA para autorizar.');
  if(confirmed!==phrase){message.textContent='Operação cancelada: confirmação não corresponde.';return;}
  loading(true);receive.hidden=true;message.textContent='Aguardando confirmação do servidor…';
  try{
   const r=await DC.api(API,{method:'POST',body:{action,deviceToken,confirmation:confirmed},timeout:37000});
   message.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar o resultado. Não repita automaticamente.';
   if(r?.ok&&r.data?.ok){
    token.value='';
    if(action==='enroll')await refresh();
    if(action==='send'){
     receive.hidden=false;
     message.textContent='Firebase aceitou a mensagem do QA. Confirme visualmente no telefone: essa resposta NÃO comprova entrega.';
    }
   }
  }catch{
   message.textContent='A solicitação não teve resultado confirmado. Não clique novamente sem conferir a auditoria.';
  }finally{loading(false);}
 }
 enroll.addEventListener('click',()=>void call('enroll','AUTORIZAR DISPOSITIVO QA'));
 send.addEventListener('click',()=>void call('send','ENVIAR TESTE FCM'));
 receive.addEventListener('click',async()=>{
  const phrase=window.prompt('Você viu a notificação no APK Android? Digite CONFIRMO RECEBIMENTO para registrar sua verificação manual.');
  if(phrase!=='CONFIRMO RECEBIMENTO'){message.textContent='Confirmação de recebimento cancelada.';return;}
  receive.disabled=true;message.textContent='Registrando sua confirmação na auditoria técnica…';
  try{
   const r=await DC.api(API,{method:'POST',body:{action:'received'},timeout:20000});
   message.textContent=r?.data?.reason||r?.error||'Não foi possível registrar a confirmação manual.';
   if(r?.ok&&r?.data?.confirmedByTester)receive.hidden=true;
  }catch{message.textContent='Não foi possível confirmar o registro. Consulte a auditoria antes de tentar novamente.';}
  finally{receive.disabled=false;}
 });
 buttons.append(enroll,send);content.append(token,buttons,info,message,receive);
 content.append(field('p','ops-subtle','O título e o texto da mensagem são fixos. Este teste não muda regras de notificações, clientes ou CRM. Não compartilhe o token em prints.'));
 box.append(content);root.append(box);void refresh();
}
window.DCFcmQA={mount};
})();

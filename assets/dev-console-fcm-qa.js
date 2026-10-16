/* Firebase QA: cadastrar vários aparelhos, selecionar um e enviar com um clique.
 * O navegador recebe apenas ID/nome; nunca recebe tokens já cadastrados.
 */
(()=>{
'use strict';
const API='/api/infra-scan?mode=mobile-fcm-qa';
const field=(tag,cls,text)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
};
function mount(root){
 if(!root)return;
 root.replaceChildren();
 const card=field('section','dc-fcm-qa-panel');
 card.append(field('h4','dc-fcm-qa-heading','Notificações de teste · Aparelhos Android QA'));
 card.append(field('p','dc-fcm-qa-desc','Salve quantos aparelhos de homologação precisar. Escolha um destinatário e envie com um clique, sem repetir o token.'));
 const info=field('p','dc-fcm-qa-state','Conferindo aparelhos cadastrados…');
 info.setAttribute('role','status');
 const registry=field('div','dc-fcm-qa-device-selector');
 const deviceLabel=field('label','','Aparelho que receberá a notificação');
 const selection=field('select','dc-input');
 selection.setAttribute('aria-label','Selecionar aparelho QA');
 deviceLabel.append(selection);
 registry.append(deviceLabel);
 const register=field('div','dc-fcm-qa-registration');
 const nameLabel=field('label','','Nome do aparelho (opcional)');
 const name=field('input','dc-input');
 name.type='text';name.maxLength=50;name.autocomplete='off';
 name.placeholder='Ex.: Android Guilherme';
 nameLabel.append(name);
 const tokenLabel=field('label','','Token FCM do novo aparelho QA');
 const token=field('input','dc-input');
 token.type='password';token.autocomplete='off';token.spellcheck=false;
 token.maxLength=4096;token.placeholder='Cole o token somente no cadastro';
 token.setAttribute('aria-label','Token FCM do novo aparelho QA');
 tokenLabel.append(token);
 const save=field('button','dc-btn','Salvar aparelho QA');
 save.type='button';
 register.append(nameLabel,tokenLabel,save);
 const controls=field('div','dc-fcm-qa-send-controls');
 const send=field('button','dc-btn primary','Enviar teste agora');
 send.type='button';
 const add=field('button','dc-btn','Salvar outro aparelho QA');
 add.type='button';
 controls.append(send,add);
 const received=field('button','dc-btn','Confirmar recebimento no Android');
 received.type='button';received.hidden=true;
 const result=field('p','dc-fcm-qa-result','');
 result.setAttribute('role','status');
 card.append(info,registry,register,controls,result,received);
 card.append(field('p','dc-fcm-qa-caption',
  'Cada toque envia somente para o aparelho selecionado. Tokens protegidos no cofre; sem limite de testes imposto pelo Console. A aceitação do Firebase não comprova entrega.'));
 root.append(card);
 let devices=[],selectedId='',opened=false,ready=false,busy=false;
 const view=()=>{
  const hasDevice=devices.some(d=>d.id===selectedId);
  registry.hidden=!ready||devices.length===0;
  register.hidden=!ready||!opened;
  controls.hidden=!ready||devices.length===0;
  send.disabled=busy||!ready||!hasDevice;
  add.disabled=busy||!ready;
  selection.disabled=busy||!ready;
  save.disabled=busy||!ready;
  received.disabled=busy;
 };
 const updateOptions=()=>{
  selection.replaceChildren();
  for(const device of devices){
   const opt=field('option','',device.name);
   opt.value=device.id;
   selection.append(opt);
  }
  if(devices.some(d=>d.id===selectedId))selection.value=selectedId;
 };
 const setBusy=v=>{busy=v;view();};
 async function refresh(preferred){
  try{
   const r=await DC.api(API,{timeout:14000});
   ready=Boolean(r?.ok&&r.data?.enabled===true);
   devices=ready&&Array.isArray(r.data?.devices)?r.data.devices.filter(d=>
    typeof d?.id==='string'&&typeof d?.name==='string'):[];
   if(preferred&&devices.some(d=>d.id===preferred))selectedId=preferred;
   else if(!devices.some(d=>d.id===selectedId))selectedId=devices[0]?.id||'';
   info.textContent=ready?(devices.length?
    (devices.length===1?'1 aparelho QA salvo no cofre.':'Aparelhos QA salvos no cofre: '+devices.length+'.')+' Escolha qual receberá o teste.':
    'Nenhum aparelho QA cadastrado. Salve o primeiro abaixo.'):
    'Não foi possível consultar os aparelhos QA. Verifique sua sessão e permissões.';
   if(ready)opened=devices.length===0;
  }catch{
   ready=false;devices=[];selectedId='';opened=false;
   info.textContent='Não foi possível consultar os aparelhos QA. Reabra o painel.';
  }
  updateOptions();view();
 }
 selection.addEventListener('change',()=>{
  selectedId=selection.value;
  received.hidden=true;
  result.textContent='';
  view();
 });
 add.addEventListener('click',()=>{
  opened=!opened;
  token.value='';name.value='';
  result.textContent=opened?'Preencha o token do novo aparelho e toque em Salvar aparelho QA. Os anteriores serão mantidos.':'';
  view();
 });
 save.addEventListener('click',async()=>{
  if(busy||!ready)return;
  const deviceToken=token.value.trim();
  const deviceName=name.value.trim();
  if(!/^[A-Za-z0-9_:\-.]{32,4096}$/.test(deviceToken)){
   result.textContent='Cole um token FCM válido do novo APK de teste.';return;
  }
  setBusy(true);result.textContent='Validando e adicionando aparelho no cofre…';
  try{
   const r=await DC.api(API,{method:'POST',
    body:{action:'enroll',deviceToken,deviceName},timeout:37000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar o cadastro.';
   if(r?.ok&&r.data?.deviceAuthorized){
    token.value='';name.value='';
    await refresh(r.data.deviceId);
    result.textContent='Aparelho salvo! Os dispositivos anteriores continuam cadastrados.';
   }
  }catch{result.textContent='Cadastro não confirmado. Consulte o status antes de repetir.';}
  finally{setBusy(false);}
 });
 send.addEventListener('click',async()=>{
  if(busy||!ready||!devices.some(d=>d.id===selectedId))return;
  setBusy(true);received.hidden=true;
  const selected=devices.find(d=>d.id===selectedId);
  result.textContent='Enviando teste para '+selected.name+'…';
  try{
   // Server resolves selected ID in the encrypted vault. Never submit a token.
   const r=await DC.api(API,{method:'POST',body:{action:'send',deviceId:selectedId},timeout:37000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar o envio. Verifique a auditoria.';
   if(r?.ok&&r.data?.acceptedByFcm===true){
    received.hidden=false;
    result.textContent='Firebase aceitou a mensagem destinada a '+selected.name+'. Confira o Android.';
   }
  }catch{result.textContent='Resultado incerto; confira o aparelho e a auditoria antes de repetir.';}
  finally{setBusy(false);}
 });
 received.addEventListener('click',async()=>{
  if(busy)return;
  setBusy(true);result.textContent='Registrando confirmação visual…';
  try{
   const r=await DC.api(API,{method:'POST',body:{action:'received'},timeout:20000});
   result.textContent=r?.data?.reason||r?.error||'Não foi possível confirmar o registro.';
   if(r?.ok&&r.data?.confirmedByTester)received.hidden=true;
  }catch{result.textContent='Falha ao registrar a conferência visual.';}
  finally{setBusy(false);}
 });
 view();void refresh();
}
if(typeof window!=='undefined')window.DCFcmQA={mount};
})();

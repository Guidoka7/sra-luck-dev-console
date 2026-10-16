/* Editor dedicado das credenciais Firebase, usando exclusivamente o cofre existente.
 * Um campo por operação; não preenche nem expõe a chave privada já armazenada.
 */
(()=>{
'use strict';
const VAULT='/api/connections-secrets';
const KEY_PROJECT='MOBILE_FIREBASE_PROJECT_ID';
const KEY_ACCOUNT='MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON';
const FIELDS=new Set([KEY_PROJECT,KEY_ACCOUNT]);
const esc=x=>window.DC.esc(String(x??''));
const el=(tag,cls,text)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
};
function shape(data){
 const group=data?.groups?.find(x=>x?.id==='mobile_firebase');
 const fields=group?.fields||[];
 return {
  available:Boolean(group),
  canManage:data?.podeGerenciar===true,
  project:fields.find(x=>x.key===KEY_PROJECT)||null,
  account:fields.find(x=>x.key===KEY_ACCOUNT)||null
 };
}
function checkAccount(raw,projectId){
 try{
  const x=JSON.parse(raw);
  if(x?.type!=='service_account'||!x.project_id||
     typeof x.client_email!=='string'||!x.client_email.endsWith('.iam.gserviceaccount.com')||
     typeof x.private_key!=='string'||!x.private_key.includes((['-----BEGIN','PRIVATE','KEY-----'].join(' '))))
   return 'Utilize o JSON de conta de serviço do Firebase, não o google-services.json do aplicativo.';
  if(projectId && x.project_id!==projectId)
   return 'O project_id do JSON não corresponde ao Project ID do Firebase informado.';
  return '';
 }catch{return 'O conteúdo colado não é um JSON válido. Use o arquivo inteiro da conta de serviço.';}
}
function accountProjectId(value){
 try{
  const x=JSON.parse(String(value||''));
  if(x?.type!=='service_account')return '';
  const project=String(x.project_id||'').trim();
  return /^[a-z][a-z0-9-]{4,60}$/.test(project)?project:'';
 }catch{return '';}
}
function validateField(key,value,projectId){
 if(!FIELDS.has(key))return 'Campo de credencial desconhecido.';
 if(!value)return 'Preencha o campo antes de salvar.';
 if(key===KEY_PROJECT&&!/^[a-z][a-z0-9-]{4,60}$/.test(value))return 'O Project ID precisa ser o identificador do Firebase, por exemplo sra-luck.';
 if(key===KEY_ACCOUNT)return checkAccount(value,projectId);
 return '';
}
function status(cred){
 if(!cred?.configured)return 'Ainda não cadastrada';
 if(cred.source==='cofre_dev')return 'Salva no cofre do Dev Console';
 if(cred.source==='variavel_ambiente')return 'Configurada por variável do servidor';
 return 'Configurada — origem não confirmada';
}
async function render(host,{afterSave}={}){
 if(!host)return;
 host.replaceChildren();
 const heading=el('div','dc-fcm-credentials-heading');
 heading.append(el('h4','','Cadastrar credenciais do Firebase'),el('p','','Use o Project ID e o JSON de uma conta de serviço do mesmo projeto. O JSON é armazenado cifrado; nenhum valor secreto existente é exibido.'));
 host.append(heading);
 const feedback=el('p','ops-mobile-secret-feedback','Conferindo seu acesso e o cofre…');
 feedback.setAttribute('role','status');
 host.append(feedback);
 let reply;
 try{reply=await DC.api(VAULT,{timeout:16000})}
 catch{reply={ok:false,error:'Não foi possível acessar o cofre.'};}
 if(!host.isConnected)return;
 if(!reply?.ok){
  feedback.textContent='Não foi possível abrir o cofre. '+String(reply?.data?.erro||reply?.error||'Tente novamente após conferir sua sessão.');
  const btn=el('button','dc-btn','Tentar novamente');btn.type='button';
  btn.onclick=()=>render(host,{afterSave});host.append(btn);return;
 }
 let info=shape(reply.data);
 if(!info.available||!info.project||!info.account){
  feedback.textContent='Os campos Firebase não foram encontrados no catálogo técnico. Nenhuma credencial foi alterada.';
  return;
 }
 if(!info.canManage){
  feedback.textContent='Seu perfil permite consultar o Firebase, mas não cadastrar chaves. É necessária a permissão connectors.manage (owner ou developer).';
  const a=el('a','dc-btn','Ver permissões do meu acesso');
  a.href='dev-acessos.html';host.append(a);
  host.append(el('p','dc-int-readable-note','Por segurança, o Console não permite que perfis operator ou viewer alterem credenciais técnicas sem autorização.'));
  return;
 }
 feedback.textContent='Você tem permissão para cadastrar credenciais. Cada campo é salvo separadamente.';
 const fields=[
  [KEY_PROJECT,'Firebase Project ID','text',info.project],
  [KEY_ACCOUNT,'Conta de serviço FCM · JSON','textarea',info.account]
 ];
 const form=el('div','dc-fcm-secret-form');
 let savedProject=String(info.project.visible||'').trim();
 let projectInput=null,accountInput=null,projectReview=null;
 const updateProjectReview=()=>{
  if(!projectReview || !accountInput || !projectInput)return;
  projectReview.replaceChildren();
  const jsonProject=accountProjectId(accountInput.value);
  if(!jsonProject)return;
  const current=savedProject || 'Ainda não cadastrado';
  if(jsonProject===savedProject){
   projectReview.append(el('p','dc-fcm-match-good','Projeto confirmado: o JSON pertence ao mesmo Project ID salvo ('+jsonProject+').'));
   return;
  }
  projectReview.append(
    el('p','dc-fcm-match-title','Os projetos estão diferentes.'),
    el('p','', 'Project ID salvo no cofre: '+current),
    el('p','', 'Project ID encontrado no JSON: '+jsonProject)
  );
  projectReview.append(el('p','', 'Confira se este JSON pertence ao projeto correto da Sra. Luck. A atualização do Project ID só ocorre depois da sua confirmação.'));
  const entered=projectInput.value.trim();
  if(entered===jsonProject){
   projectReview.append(el('p','dc-fcm-match-next','Agora clique em “Salvar Project ID”. Depois salve o JSON.'));
  }else{
   const button=el('button','dc-btn','Preencher Project ID a partir do JSON');
   button.type='button';
   button.addEventListener('click',()=>{
    projectInput.value=jsonProject;
    updateProjectReview();
    projectInput.focus?.();
   });
   projectReview.append(button);
  }
 };
 for(const [key,label,kind,meta] of fields){
  const block=el('div','dc-fcm-secret-field');
  const header=el('div','dc-fcm-secret-field-head');
  header.append(el('label','',label),el('span','dc-fcm-secret-state',status(meta)));
  block.append(header);
  const input=kind==='textarea'?el('textarea','dc-input'):el('input','dc-input');
  input.name=key;
  input.id='fcm-'+key.toLowerCase();
  header.querySelector('label').htmlFor=input.id;
  input.setAttribute('autocomplete','off');
  input.setAttribute('spellcheck','false');
  input.maxLength=kind==='textarea'?30000:240;
  if(kind==='textarea'){
   input.rows=9;
   input.placeholder='Cole aqui o conteúdo completo do arquivo JSON da conta de serviço do Firebase.';
   block.append(el('p','dc-int-readable-note','Este campo é uma chave privada. Nunca cole sua credencial em conversas ou prints. O arquivo google-services.json não serve para autenticar FCM HTTP v1.'));
  }else{
   input.type='text';
   input.placeholder=meta?.configured?'Preencha somente para substituir':'Ex.: sra-luck';
   // O Project ID não é confidencial; preferir campo vazio para evitar substituições acidentais.
  }
  if(key===KEY_PROJECT)projectInput=input;
  if(key===KEY_ACCOUNT){
   accountInput=input;
   projectReview=el('div','dc-fcm-project-review');
  }
  const controls=el('div','dc-fcm-secret-controls');
  const save=el('button','dc-btn primary',kind==='textarea'?'Salvar JSON com segurança':'Salvar Project ID');
  save.type='button';
  const statusLine=el('p','ops-mobile-secret-feedback','');
  statusLine.setAttribute('role','status');
  const doSave=async()=>{
   const value=input.value.trim();
   let projectId=savedProject;
   if(kind==='textarea'){
    const typedProject=form.querySelector('[name="'+KEY_PROJECT+'"]')?.value.trim();
    if(typedProject)projectId=typedProject;
   }
   const err=validateField(key,value,projectId);
   if(err){statusLine.textContent=err;return;}
   if(kind==='textarea' && projectId!==savedProject){
    statusLine.textContent='Primeiro salve o Project ID identificado no JSON. O cofre ainda contém outro projeto.';
    updateProjectReview();return;
   }
   if(kind==='textarea'&&!window.confirm('Salvar a conta de serviço Firebase no cofre técnico? Ela substituirá apenas a credencial FCM deste ambiente.'))return;
   if(key===KEY_PROJECT && savedProject && value!==savedProject &&
      !window.confirm('Atenção: substituir o Project ID atual ('+savedProject+') pelo projeto '+value+'? Confirme que este é o Firebase correto antes de continuar.'))return;
   save.disabled=true;
   statusLine.textContent='Salvando e confirmando no cofre…';
   try{
    const out=await DC.api(VAULT,{method:'POST',body:{action:'save',key,value},timeout:25000});
    const updated=shape(out?.data);
    const saved=(key===KEY_PROJECT?updated.project:updated.account);
    if(out?.ok&&saved?.configured&&saved?.source==='cofre_dev'){
     input.value='';
     statusLine.textContent='Credencial salva e confirmada no cofre. A autenticação Firebase precisa ser revalidada.';
     header.querySelector('.dc-fcm-secret-state').textContent='Salva no cofre do Dev Console';
     if(key===KEY_PROJECT){info.project.visible=value;savedProject=value;updateProjectReview();}
     if(typeof afterSave==='function')await afterSave();
    }else{
     statusLine.textContent=String(out?.data?.erro||out?.error||
       'Não foi possível confirmar o armazenamento da credencial. Ela não foi considerada salva.');
    }
   }catch{
    statusLine.textContent='A confirmação falhou. Reabra a aba e confira o estado antes de tentar novamente.';
   }finally{save.disabled=false;}
  };
  save.addEventListener('click',doSave);
  controls.append(save);
  block.append(input);
  if(key===KEY_ACCOUNT)block.append(projectReview);
  block.append(controls,statusLine);form.append(block);
 }
 host.append(form);
 projectInput?.addEventListener('input',updateProjectReview);
 accountInput?.addEventListener('input',updateProjectReview);
 host.append(el('p','dc-int-readable-note','Após salvar as duas credenciais, use “Reverificar autenticação”. O teste OAuth confirma apenas a autorização FCM, não a entrega da notificação no aparelho.'));
}
if(typeof module!=='undefined'&&module.exports)module.exports={shape,validateField,checkAccount,status,accountProjectId};
if(typeof window!=='undefined')window.DCFirebaseCredentials={render,shape,validateField};
})();

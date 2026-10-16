'use strict';
// Reuses the saved Firebase credential server-to-server. It never returns the JSON/key.
const {json,body,sameOrigin,methodNotAllowed}=require('./http');
const {requireSession,hasPermission}=require('./rbac');
const {getSecret}=require('./secrets');
const {sraFetch}=require('./problems');
const {parseAccount}=require('./mobile-providers');
const PATH='/api/admin/integrations/web-push/vapid';
function safeFirebase(f){if(!f||typeof f!=='object')return null;return {configurado:f.configurado===true,validado:f.validado===true,projeto:/^[a-z][a-z0-9-]{4,60}$/.test(f.projeto||'')?f.projeto:null,dispositivos:Number.isSafeInteger(f.dispositivos)&&f.dispositivos>=0?f.dispositivos:null,entregaComprovada:false};}
async function status(actor,deps={}){
 const read=deps.getSecret||getSecret,send=deps.sraFetch||sraFetch;
 const [raw,project,r]=await Promise.all([read('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON'),read('MOBILE_FIREBASE_PROJECT_ID'),send(PATH,{actor})]);
 return {ok:r.ok,adminDisponivel:r.ok,credencialSalva:Boolean(parseAccount(raw,project)),canConfigure:hasPermission(actor,'connectors.manage'),
  firebase:r.ok?safeFirebase(r.data?.firebase):null,compartilhado:r.data?.templatesCompartilhados===true};
}
async function integrate(actor,deps={}){
 const read=deps.getSecret||getSecret,send=deps.sraFetch||sraFetch;
 const preflight=await send(PATH,{actor});
 if(!preflight.ok||preflight.data?.templatesCompartilhados!==true)return {ok:false,codigo:'FCM_ADMIN_VERSION_REQUIRED',erro:'Publique a integração unificada no Admin antes de vincular a credencial Firebase.'};
 const [raw,project]=await Promise.all([read('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON'),read('MOBILE_FIREBASE_PROJECT_ID')]);
 const a=parseAccount(raw,project);if(!a)return {ok:false,codigo:'FCM_CREDENTIAL_REQUIRED',erro:'A credencial Firebase salva no Console está ausente ou não corresponde ao projeto.'};
 const account={type:'service_account',project_id:a.project,client_email:a.email,private_key:a.privateKey};
 const r=await send(PATH,{method:'POST',actor,timeoutMs:25000,body:{acao:'salvar_firebase',serviceAccountJson:JSON.stringify(account)}});
 if(!r.ok)return {ok:false,codigo:'FCM_ADMIN_CONFIG_FAILED',erro:'O Admin não confirmou a integração. Confira a versão publicada, o conector e as permissões Firebase.'};
 const confirmed=await send(PATH,{actor});
 const f=confirmed.data?.firebase;
 if(!confirmed.ok||f?.validado!==true||f?.projeto!==a.project||confirmed.data?.templatesCompartilhados!==true)
  return {ok:false,codigo:'FCM_ADMIN_NOT_CONFIRMED',erro:'A gravação foi solicitada, mas a releitura não confirmou o mesmo projeto validado. Nenhuma mensagem foi enviada.'};
 return {ok:true,firebase:safeFirebase(f),compartilhado:true,mensagem:'Firebase integrado aos mesmos templates, funções e regras do Web Push. Nenhuma mensagem foi enviada.'};
}
async function handler(req,res){
 if(!['GET','POST'].includes(req.method))return methodNotAllowed(res,['GET','POST']);
 if(req.method==='POST'&&!sameOrigin(req))return json(res,403,{ok:false,erro:'Origem não autorizada.'});
 const actor=await requireSession(req,res,req.method==='GET'?'integrations.view':'connectors.manage');if(!actor)return;
 try{
  if(req.method==='GET')return json(res,200,await status(actor));
  const input=await body(req,1024);if(input?.action!=='integrate'||Object.keys(input).some(k=>k!=='action'))return json(res,400,{ok:false,erro:'Ação inválida.'});
  const r=await integrate(actor);return json(res,r.ok?200:409,r);
 }catch{return json(res,503,{ok:false,erro:'Integração Firebase indisponível. Nenhuma mensagem foi enviada.'});}
}
module.exports={handler,status,integrate};

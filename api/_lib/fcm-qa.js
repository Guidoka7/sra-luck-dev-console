'use strict';
/**
 * Firebase QA: one durable approved Android device. The token is encrypted by
 * the existing Dev Console vault, NEVER returned, listed or logged.
 * There are no application-imposed daily quotas or cooldowns. No bulk sends.
 */
const {getSecret,saveSecret}=require('./secrets');
const {rest}=require('./supabase');
const {fcmDryRun,fcmRealSend}=require('./mobile-providers');
const SECRET_NAME='MOBILE_FIREBASE_QA_DEVICE_TOKEN';
const TOKEN=/^[A-Za-z0-9_:\-.]{32,4096}$/;
function result(ok,code,reason,extra={}){
 return {ok,code,reason,...extra};
}
function preconditions({environment,token},action){
 if(environment!=='production')
  return result(false,'QA_PRODUCTION_ONLY','O teste real só está disponível no Dev Console principal.');
 if(action==='enroll'&&!TOKEN.test(token||''))
  return result(false,'QA_TOKEN_INVALID','Informe um token FCM válido do APK de homologação.');
 return null;
}
async function handle(action,input,actorId,deps={}){
 const environment=deps.environment??process.env.VERCEL_ENV;
 const token=typeof input?.deviceToken==='string'?input.deviceToken.trim():'';
 const prerequisite=preconditions({environment,token},action);
 if(prerequisite)return prerequisite;
 const read=deps.readSecret||getSecret;
 const save=deps.saveSecret||saveSecret;
 const validate=deps.validate||fcmDryRun;
 const send=deps.send||fcmRealSend;
 const db=deps.rest||rest;
 if(action==='enroll'){
  const dry=await validate(token);
  if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false)
   return result(false,'QA_VALIDATION_FAILED','O Firebase não validou esse token; confira se pertence ao APK e projeto corretos.');
  // Successful validation before storing the credential. No raw token in audit.
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_device.save_intent',
   resource:'mobile_firebase',resource_id:'qa_device',
   details:{validated:true,encryptedVault:true,rawTokenLogged:false}
  })});
  await save(SECRET_NAME,token,actorId);
  // Fail closed if the vault did not persist the new token.
  const saved=await read(SECRET_NAME,{fallback:false});
  if(saved!==token)
   return result(false,'QA_SAVE_NOT_CONFIRMED','O cofre não confirmou o cadastro. Verifique antes de tentar novamente.');
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_device.authorized',
   resource:'mobile_firebase',resource_id:'qa_device',
   details:{validated:true,encryptedVault:true,rawTokenLogged:false}
  })});
  return result(true,'QA_DEVICE_SAVED','Aparelho QA cadastrado no cofre. Nos próximos testes basta tocar em Enviar teste.',
    {deviceAuthorized:true,deliveryConfirmed:false,sent:false});
 }
 if(action!=='send')return result(false,'QA_ACTION_INVALID','Ação desconhecida.');
 // Sender comes EXCLUSIVELY from encrypted server-side vault, never the request.
 const saved=await read(SECRET_NAME,{fallback:false});
 if(!TOKEN.test(saved||''))
  return result(false,'QA_DEVICE_NOT_REGISTERED','Cadastre uma vez o token do aparelho QA para habilitar o envio direto.');
 const dry=await validate(saved);
 if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false)
  return result(false,'QA_PREFLIGHT_FAILED','O Firebase não confirmou o aparelho QA neste teste. Nenhuma notificação foi enviada.');
 // Audit BEFORE outbound send. If audit unavailable, never send.
 await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
  actor_user_id:actorId,action:'mobile.fcm.qa_send.intent',
  resource:'mobile_firebase',resource_id:'qa_device',
  details:{mode:'manual_single_registered_device',notification:'Sra. Luck — Teste de notificação',
    deliveryConfirmed:false,rawTokenLogged:false}
 })});
 let sent;
 try{sent=await send(saved)}
 catch{sent=result(false,'QA_SEND_FAILED','Não foi possível confirmar a aceitação pelo Firebase. Não repita automaticamente.');}
 try{
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_send.result',
   resource:'mobile_firebase',resource_id:'qa_device',
   details:{acceptedByFcm:sent?.acceptedByFcm===true,httpStatus:sent?.httpStatus||null,
    deliveryConfirmed:false}
  })});
 }catch{} // No automatic retry; sending may have succeeded.
 return {...result(sent?.acceptedByFcm===true,sent?.code||(sent?.acceptedByFcm?'QA_ACCEPTED':'QA_REJECTED'),
    sent?.reason||(sent?.acceptedByFcm?'Firebase aceitou a mensagem; confira no Android.':'Firebase não confirmou a aceitação.')),
  acceptedByFcm:sent?.acceptedByFcm===true,delivered:false,deliveryConfirmed:false,
  sent:sent?.acceptedByFcm===true,httpStatus:sent?.httpStatus||null};
}
async function confirmReceipt(actorId,deps={}){
 const now=deps.now?deps.now():Date.now();
 if((deps.environment??process.env.VERCEL_ENV)!=='production'){
  return result(false,'QA_PRODUCTION_ONLY','Confirmação do aparelho QA indisponível em Preview.');
 }
 const db=deps.rest||rest;
 const url='dev_audit_logs?action=eq.mobile.fcm.qa_send.result&actor_user_id=eq.'+
  encodeURIComponent(actorId)+'&resource=eq.mobile_firebase&created_at=gte.'+
  encodeURIComponent(new Date(now-15*60000).toISOString())+
  '&select=details,created_at&order=created_at.desc&limit=1';
 const latest=await db(url,{method:'GET'});
 if(!Array.isArray(latest)||latest[0]?.details?.acceptedByFcm!==true){
  return result(false,'QA_NOT_ACCEPTED','Não há envio aceito pelo Firebase nos últimos 15 minutos para confirmar.');
 }
 // Deliberately a HUMAN attestation, never an FCM delivery receipt.
 await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
  actor_user_id:actorId,action:'mobile.fcm.qa_delivery.manually_confirmed',
  resource:'mobile_firebase',resource_id:'qa_device',
  details:{confirmedByTester:true,source:'manual_android_visual_check',fcmDeliveryReceipt:false}
 })});
 return result(true,'QA_MANUAL_RECEIPT_RECORDED',
  'Confirmação visual registrada na auditoria. Isso é um relato do testador, não comprovante técnico de entrega do Firebase.',
  {confirmedByTester:true,fcmDeliveryReceipt:false});
}


async function status(deps={}){
 const environment=deps.environment??process.env.VERCEL_ENV;
 const read=deps.readSecret||getSecret;
 const saved=environment==='production'?await read(SECRET_NAME,{fallback:false}):null;
 return {ok:true,configured:TOKEN.test(saved||''),singleDeviceOnly:true,
  enabled:environment==='production',unlimitedTests:true,
  delivered:false,confirmationRequired:false,requiresTokenOnEverySend:false};
}
module.exports={handle,status,confirmReceipt,preconditions};

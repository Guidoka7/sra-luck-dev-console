'use strict';
/**
 * Firebase QA: manual one-device registration and real send. Never reuses
 * this route for customer notifications, bulk sends or automatic jobs.
 */
const crypto=require('node:crypto');
const {getSecret,saveSecret}=require('./secrets');
const {rest}=require('./supabase');
const {fcmDryRun,fcmRealSend}=require('./mobile-providers');
const SECRET_NAME='MOBILE_FIREBASE_QA_DEVICE_SHA256';
const ENROLL_CONFIRM='AUTORIZAR DISPOSITIVO QA';
const SEND_CONFIRM='ENVIAR TESTE FCM';
const TOKEN=/^[A-Za-z0-9_:\-.]{32,4096}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const HOUR=3600000;
const DAY=86400000;
function fingerprint(token){
 return crypto.createHash('sha256').update('sra-luck:android-fcm-qa:v1:').update(token).digest('hex');
}
function equivalent(a,b){
 const left=Buffer.from(String(a||'')),right=Buffer.from(String(b||''));
 return left.length===right.length&&left.length===64&&crypto.timingSafeEqual(left,right);
}
function result(ok,code,reason,extra={}){
 return {ok,code,reason,...extra};
}
function preconditions({environment,token,confirmation},action){
 if(environment!=='production')return result(false,'QA_PRODUCTION_ONLY','O teste real só pode ser autorizado no Dev Console principal, nunca em Preview.');
 if(!TOKEN.test(token||''))return result(false,'QA_TOKEN_INVALID','Informe um token FCM válido do APK de homologação.');
 if(confirmation!==(action==='enroll'?ENROLL_CONFIRM:SEND_CONFIRM))return result(false,'QA_CONFIRMATION_REQUIRED','Confirmação do teste não corresponde ao solicitado.');
 return null;
}
function requestsPath(since){
 return 'dev_audit_logs?action=eq.mobile.fcm.qa_send.intent&created_at=gte.'+
   encodeURIComponent(new Date(since).toISOString())+
   '&select=id,created_at&order=created_at.desc&limit=10';
}
async function handle(action,input,actorId,deps={}){
 const now=deps.now?deps.now():Date.now();
 const environment=deps.environment??process.env.VERCEL_ENV;
 const token=typeof input?.deviceToken==='string'?input.deviceToken.trim():'';
 const confirmation=typeof input?.confirmation==='string'?input.confirmation:'';
 const prerequisite=preconditions({environment,token,confirmation},action);
 if(prerequisite)return prerequisite;
 const read=deps.readSecret||getSecret;
 const save=deps.saveSecret||saveSecret;
 const validate=deps.validate||fcmDryRun;
 const send=deps.send||fcmRealSend;
 const db=deps.rest||rest;
 const hash=fingerprint(token);
 if(action==='enroll'){
  const dry=await validate(token);
  if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false){
   return result(false,'QA_VALIDATION_FAILED','O Firebase não validou esse token. Faça o teste validate_only primeiro.');
  }
  // Store only a deterministic digest, never the raw device token.
  await save(SECRET_NAME,hash,actorId);
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_device.authorized',resource:'mobile_firebase',resource_id:'qa_device',
   details:{validated:true,rawTokenStored:false}
  })});
  return result(true,'QA_DEVICE_AUTHORIZED','Dispositivo QA autorizado. Somente esse token poderá receber a notificação manual de teste.',
    {deviceAuthorized:true,deliveryConfirmed:false,sent:false});
 }
 if(action!=='send')return result(false,'QA_ACTION_INVALID','Ação não reconhecida.');
 const stored=await read(SECRET_NAME,{fallback:false});
 if(!DIGEST.test(stored||'')||!equivalent(stored,hash)){
  return result(false,'QA_DEVICE_NOT_AUTHORIZED','O token informado não é o dispositivo QA autorizado. Autorize primeiro o aparelho correto.');
 }
 // Never send without a fresh positive validate_only, recorded to neither DB nor logs.
 const dry=await validate(token);
 if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false){
  return result(false,'QA_PREFLIGHT_FAILED','O Firebase não confirmou o token nesta tentativa. Nenhuma notificação foi enviada.');
 }
 // A shared daily budget, not just per operator; fail-closed if audit store is offline.
 const entries=await db(requestsPath(now-DAY),{method:'GET'});
 if(!Array.isArray(entries))throw new Error('QA_RATE_UNAVAILABLE');
 if(entries.length>=3)return result(false,'QA_DAILY_LIMIT','Limite de três envios reais de QA em 24 horas atingido.');
 const latest=entries.length?new Date(entries[0].created_at).getTime():0;
 if(Number.isFinite(latest)&&latest>now-HOUR){
  return result(false,'QA_COOLDOWN','Aguarde uma hora entre testes reais de notificação.');
 }
 // Audit intent MUST persist before Google is contacted, otherwise deny sending.
 await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
  actor_user_id:actorId,action:'mobile.fcm.qa_send.intent',resource:'mobile_firebase',resource_id:'qa_device',
  details:{mode:'manual_single_device',notification:'Sra. Luck — Teste de notificação',deliveryConfirmed:false,rawTokenStored:false}
 })});
 let sent;
 try{sent=await send(token)}
 catch{sent=result(false,'QA_SEND_FAILED','Não foi possível confirmar a aceitação pelo Firebase. Não repita automaticamente.');}
 try{
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_send.result',resource:'mobile_firebase',resource_id:'qa_device',
   details:{acceptedByFcm:sent?.acceptedByFcm===true,httpStatus:sent?.httpStatus||null,deliveryConfirmed:false}
  })});
 }catch{} // Never re-send on audit response failure.
 return {...result(sent?.acceptedByFcm===true,sent?.code||(sent?.acceptedByFcm?'QA_ACCEPTED':'QA_REJECTED'),
    sent?.reason||(sent?.acceptedByFcm?'Firebase aceitou a mensagem; confirme visualmente no aparelho.':'Firebase não confirmou a aceitação.')),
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
 const digest=environment==='production'?await read(SECRET_NAME,{fallback:false}):null;
 return {ok:true,configured:DIGEST.test(digest||''),singleDeviceOnly:true,
  enabled:environment==='production',maxPerDay:3,cooldownMinutes:60,
  delivered:false,confirmationRequired:true};
}
module.exports={handle,status,confirmReceipt,preconditions,fingerprint,equivalent,ENROLL_CONFIRM,SEND_CONFIRM};

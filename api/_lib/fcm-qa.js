'use strict';
/**
 * Firebase QA: multiple saved test devices, one recipient per manual send.
 * Tokens are stored only in the existing AES-256-GCM vault and NEVER returned
 * to the browser, stored in logs or accepted as a send recipient parameter.
 */
const crypto=require('node:crypto');
const {getSecret,saveSecret}=require('./secrets');
const {rest}=require('./supabase');
const {fcmDryRun,fcmRealSend}=require('./mobile-providers');
const LIST_KEY='MOBILE_FIREBASE_QA_DEVICES_JSON';
const LEGACY_KEY='MOBILE_FIREBASE_QA_DEVICE_TOKEN';
const TOKEN=/^[A-Za-z0-9_:\-.]{32,4096}$/;
const ID=/^(?:legacy|[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const DEVICE_NAME=/^[\p{L}\p{N} ._-]{1,50}$/u;
const MAX_DEVICES=100;
function result(ok,code,reason,extra={}){
 return {ok,code,reason,...extra};
}
function preconditions({environment,token},action){
 if(environment!=='production')return result(false,'QA_PRODUCTION_ONLY','Cadastro e envio real estão disponíveis apenas no Console principal.');
 if(action==='enroll'&&!TOKEN.test(token||''))return result(false,'QA_TOKEN_INVALID','Informe um token FCM válido de aparelho de homologação.');
 return null;
}
function cleanName(raw,number){
 const name=typeof raw==='string'?raw.trim():'';
 if(!name)return 'Android QA '+number;
 return DEVICE_NAME.test(name)?name:null;
}
function publicDevice(item){
 return {id:item.id,name:item.name,addedAt:item.addedAt||null};
}
async function readDevices(reader){
 const raw=await reader(LIST_KEY,{fallback:false});
 if(raw){
  const parsed=JSON.parse(raw);
  if(!parsed||parsed.version!==1||!Array.isArray(parsed.devices)||parsed.devices.length>MAX_DEVICES||
    parsed.devices.some(d=>!d||!ID.test(d.id||'')||!DEVICE_NAME.test(d.name||'')||!TOKEN.test(d.token||''))) {
   throw new Error('QA_DEVICES_VAULT_CORRUPT');
  }
  if(new Set(parsed.devices.map(d=>d.id)).size!==parsed.devices.length ||
     new Set(parsed.devices.map(d=>d.token)).size!==parsed.devices.length)throw new Error('QA_DEVICES_DUPLICATE');
  return parsed.devices;
 }
 // Backwards compatible with existing previously saved QA token: do not lose it.
 const old=await reader(LEGACY_KEY,{fallback:false});
 return TOKEN.test(old||'')?[{id:'legacy',name:'Android QA anterior',token:old,addedAt:null}]:[];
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
  const existing=await readDevices(read);
  const name=cleanName(input?.deviceName,existing.length+1);
  if(!name)return result(false,'QA_NAME_INVALID','Use um nome de até 50 caracteres, sem símbolos especiais.');
  const duplicate=existing.find(d=>d.token===token);
  if(duplicate)return result(true,'QA_DEVICE_ALREADY_SAVED','Este aparelho já está cadastrado. Basta selecioná-lo para enviar testes.',
   {deviceAuthorized:true,deviceId:duplicate.id,devices:existing.map(publicDevice),sent:false});
  if(existing.length>=MAX_DEVICES)return result(false,'QA_DEVICE_CAPACITY','O cofre atingiu a capacidade de aparelhos QA cadastrados.');
  const dry=await validate(token);
  if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false)
   return result(false,'QA_VALIDATION_FAILED','O Firebase não validou o token; confira o APK e o projeto.');
  const newDevice={id:crypto.randomUUID(),name,token,addedAt:new Date(deps.now?deps.now():Date.now()).toISOString()};
  const devices=[...existing,newDevice];
  // Fail-closed: record intent before any vault mutation.
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_device.save_intent',resource:'mobile_firebase',
   resource_id:newDevice.id,details:{validated:true,deviceName:name,encryptedVault:true,rawTokenLogged:false}
  })});
  await save(LIST_KEY,JSON.stringify({version:1,devices}),actorId);
  const confirmed=await readDevices(read);
  if(confirmed.length!==devices.length||confirmed.some((d,i)=>d.id!==devices[i].id||d.token!==devices[i].token))
   return result(false,'QA_SAVE_NOT_CONFIRMED','Não foi possível confirmar todos os aparelhos no cofre. Consulte antes de repetir.');
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_device.authorized',resource:'mobile_firebase',
   resource_id:newDevice.id,details:{deviceName:name,deviceCount:devices.length,encryptedVault:true,rawTokenLogged:false}
  })});
  return result(true,'QA_DEVICE_SAVED','Aparelho QA adicionado com sucesso, sem substituir os anteriores.',
   {deviceAuthorized:true,deviceId:newDevice.id,devices:confirmed.map(publicDevice),sent:false});
 }
 if(action!=='send')return result(false,'QA_ACTION_INVALID','Ação QA desconhecida.');
 const devices=await readDevices(read);
 const id=typeof input?.deviceId==='string'?input.deviceId:'';
 const device=devices.find(d=>d.id===id);
 if(!device)return result(false,'QA_DEVICE_NOT_FOUND','Selecione um dos aparelhos QA cadastrados para enviar.');
 const dry=await validate(device.token);
 if(!dry?.ok||dry.validateOnly!==true||dry.sent!==false)
  return result(false,'QA_PREFLIGHT_FAILED','O Firebase não confirmou esse aparelho. Nenhuma notificação foi enviada.');
 await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
  actor_user_id:actorId,action:'mobile.fcm.qa_send.intent',resource:'mobile_firebase',
  resource_id:device.id,details:{mode:'manual_single_registered_device',
   notification:'Sra. Luck — Teste de notificação',deviceName:device.name,deliveryConfirmed:false,rawTokenLogged:false}
 })});
 let sent;
 try{sent=await send(device.token)}
 catch{sent=result(false,'QA_SEND_FAILED','Não foi possível confirmar o aceite do Firebase. Não repita automaticamente.');}
 try{
  await db('dev_audit_logs',{method:'POST',body:JSON.stringify({
   actor_user_id:actorId,action:'mobile.fcm.qa_send.result',resource:'mobile_firebase',
   resource_id:device.id,details:{deviceName:device.name,acceptedByFcm:sent?.acceptedByFcm===true,
    httpStatus:sent?.httpStatus||null,deliveryConfirmed:false}
  })});
 }catch{} // The send may have succeeded; never auto retry.
 return {...result(sent?.acceptedByFcm===true,sent?.code||(sent?.acceptedByFcm?'QA_ACCEPTED':'QA_REJECTED'),
  sent?.reason||(sent?.acceptedByFcm?'Firebase aceitou a mensagem; confira no Android.':'Firebase não confirmou a aceitação.')),
  acceptedByFcm:sent?.acceptedByFcm===true,deviceId:device.id,delivered:false,deliveryConfirmed:false,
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
 const reader=deps.readSecret||getSecret;
 const devices=environment==='production'?await readDevices(reader):[];
 return {ok:true,configured:devices.length>0,devices:devices.map(publicDevice),deviceCount:devices.length,
  singleDevicePerSend:true,enabled:environment==='production',unlimitedTests:true,
  delivered:false,confirmationRequired:false,requiresTokenOnEverySend:false};
}
module.exports={handle,status,confirmReceipt,preconditions,readDevices,publicDevice,MAX_DEVICES};

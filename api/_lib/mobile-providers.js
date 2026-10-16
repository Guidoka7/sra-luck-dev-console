/* Operações mobile Sra. Luck: APIs oficiais, sem leitura de segredo em respostas.
 * Os IDs do Firebase cliente no repo React NÃO equivalem a credencial de envio.
 */
const crypto=require('node:crypto');
const {getSecret}=require('./secrets');
const b64=v=>Buffer.from(v).toString('base64url');
const GOOGLE_PROJECT=/^[a-z][a-z0-9-]{4,60}$/;
const BUNDLE=/^[a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9_-]+)+$/;
const PACKAGE=/^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const REGION=/^(?:global|[a-z]+(?:-[a-z0-9]+){1,4})$/;
const timeout=12000;
function parseAccount(raw,expectedProject){
 try{
  const a=JSON.parse(String(raw||''));
  if(a.type!=='service_account'||!GOOGLE_PROJECT.test(a.project_id)||!String(a.client_email).endsWith('.iam.gserviceaccount.com')||
   !String(a.private_key).includes((['-----BEGIN','PRIVATE','KEY-----'].join(' '))))return null;
  if(expectedProject&&a.project_id!==expectedProject)return null;
  return{project:a.project_id,email:a.client_email,privateKey:a.private_key};
 }catch{return null;}
}
function result(provider,configured,reason,extra={}){
 return{provider,configured,state:configured?'unverified':'not_configured',checkedAt:new Date().toISOString(),reason,...extra};
}
async function googleAccess(account,scope){
 const now=Math.floor(Date.now()/1000);
 const claim={iss:account.email,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3400};
 const payload=b64(JSON.stringify({alg:'RS256',typ:'JWT'}))+'.'+b64(JSON.stringify(claim));
 const signature=crypto.sign('RSA-SHA256',Buffer.from(payload),account.privateKey).toString('base64url');
 const body=new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:payload+'.'+signature});
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(timeout),
  headers:{'Content-Type':'application/x-www-form-urlencoded'},body:body.toString()});
 if(!response.ok)throw Object.assign(new Error('OAuth Google HTTP '+response.status),{httpStatus:response.status});
 const data=await response.json();
 if(!data.access_token)throw new Error('Google OAuth sem access_token');
 return data.access_token;
}
async function fetchJson(url,headers={}){
 const response=await fetch(url,{headers:{Accept:'application/json',...headers},signal:AbortSignal.timeout(timeout),redirect:'error'});
 const data=await response.json().catch(()=>({}));
 return{ok:response.ok,status:response.status,data};
}
const errorInfo=e=>String(e?.message||'Falha na comunicação').replace(/(Bearer|access_token|private_key)[^ ]+/gi,'[credencial protegida]').slice(0,150);

async function firebase(){
 const [projectId,secret]=await Promise.all([getSecret('MOBILE_FIREBASE_PROJECT_ID'),getSecret('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON')]);
 const account=parseAccount(secret,projectId||undefined);
 if(!projectId&&!secret)return result('firebase',false,'Firebase cliente já identificado no React (projeto sra-luck), mas a credencial de diagnóstico do Dev não está conectada.',{reactSource:{projectId:'sra-luck',androidPackage:'br.com.sraluck.app',nature:'identificadores no código; não é diagnóstico da produção'}});
 if(!account||!GOOGLE_PROJECT.test(projectId||''))return result('firebase',false,'Configure no cofre o Project ID e uma conta de serviço FCM válida para validar acesso; não alteramos a credencial do React.');
 try{
  await googleAccess(account,'https://www.googleapis.com/auth/firebase.messaging');
  return{...result('firebase',true,'OAuth FCM obtido. A entrega não foi testada.',{projectId,auth:'verified',notificationDelivery:'unverified'}),state:'authenticated'};
 }catch(e){return {...result('firebase',true,'A credencial não passou na autenticação OAuth.',{projectId,auth:'failed',notificationDelivery:'unverified',httpStatus:e.httpStatus||null}),state:'error'};}
}
async function fcmDryRun(deviceToken){
 if(!/^[A-Za-z0-9_:\-.]{32,4096}$/.test(deviceToken||''))return{ok:false,code:'INVALID_TEST_TOKEN',reason:'Informe um token FCM válido de dispositivo de homologação.'};
 const [projectId,secret]=await Promise.all([getSecret('MOBILE_FIREBASE_PROJECT_ID'),getSecret('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON')]);
 const account=parseAccount(secret,projectId||undefined);
 if(!account||!GOOGLE_PROJECT.test(projectId||''))return{ok:false,code:'NOT_CONFIGURED',reason:'A credencial FCM do Dev não foi configurada.'};
 try{
  const token=await googleAccess(account,'https://www.googleapis.com/auth/firebase.messaging');
  const response=await fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(projectId)+'/messages:send',{
   method:'POST',signal:AbortSignal.timeout(timeout),redirect:'error',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({validate_only:true,message:{token:deviceToken,notification:{title:'Teste FCM · Sra. Luck',body:'Validação sem entrega'}}})
  });
  return{ok:response.ok,httpStatus:response.status,validateOnly:true,sent:false,
   reason:response.ok?'Solicitação FCM validada (validate_only). Nenhuma notificação foi enviada; a entrega no aparelho ainda exige QA.':'FCM recusou a validação. Verifique token de teste, IAM e projeto do Firebase.'};
 }catch(e){return{ok:false,validateOnly:true,sent:false,reason:'Falha segura ao executar o dry-run: '+errorInfo(e)}}
}
/**
 * The only real send supported by Dev Console: fixed QA notification to ONE
 * specifically authorised token. Audience checks and auditing live in fcm-qa.js.
 * Never take notification title/body or extra recipients from the client.
 */
async function fcmRealSend(deviceToken){
 if(!/^[A-Za-z0-9_:\-.]{32,4096}$/.test(deviceToken||'')){
  return {ok:false,acceptedByFcm:false,code:'INVALID_TEST_TOKEN',reason:'Token FCM inválido.'};
 }
 const [projectId,secret]=await Promise.all([
  getSecret('MOBILE_FIREBASE_PROJECT_ID'),getSecret('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON')
 ]);
 const account=parseAccount(secret,projectId||undefined);
 if(!account||!GOOGLE_PROJECT.test(projectId||'')){
  return {ok:false,acceptedByFcm:false,code:'NOT_CONFIGURED',reason:'Firebase não está configurado corretamente no cofre.'};
 }
 try{
  const token=await googleAccess(account,'https://www.googleapis.com/auth/firebase.messaging');
  const response=await fetch('https://fcm.googleapis.com/v1/projects/'+encodeURIComponent(projectId)+'/messages:send',{
   method:'POST',signal:AbortSignal.timeout(timeout),redirect:'error',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({
    message:{
     token:deviceToken,
     notification:{title:'Sra. Luck — Teste de notificação',body:'Sua conexão com o Firebase está funcionando!'},
     android:{priority:'high'}
    }
   })
  });
  if(!response.ok)return{
   ok:false,acceptedByFcm:false,httpStatus:response.status,code:'QA_FCM_REJECTED',
   reason:'Firebase recusou o envio. Confira a permissão e o projeto FCM. Não repita automaticamente.'
  };
  const payload=await response.json().catch(()=>({}));
  if(typeof payload?.name!=='string'||!payload.name.startsWith('projects/'+projectId+'/messages/')){
   return {ok:false,acceptedByFcm:false,httpStatus:response.status,code:'QA_FCM_RESPONSE_UNVERIFIED',
    reason:'A resposta do Firebase não confirmou um identificador de mensagem. Não repita automaticamente.'};
  }
  return {ok:true,acceptedByFcm:true,httpStatus:response.status,code:'QA_FCM_ACCEPTED',
   reason:'Firebase aceitou a mensagem para o dispositivo QA. Confira no Android: o recebimento ainda não foi comprovado.'};
 }catch{
  return {ok:false,acceptedByFcm:false,code:'QA_FCM_REQUEST_FAILED',
   reason:'Não foi possível confirmar o resultado do envio. Não repita automaticamente.'};
 }
}

// Google Play tracks are only available inside an Edit session. A temporary
// edit is opened, read and deleted; it is NEVER committed or used for uploads.
async function readPlayTracks(packageName,token,fetcher=fetch){
 const root='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+encodeURIComponent(packageName)+'/edits';
 const headers={Authorization:'Bearer '+token,Accept:'application/json'};
 const invoke=async(method,url)=>{
  const response=await fetcher(url,{method,headers:{...headers,...(method==='POST'?{'Content-Type':'application/json'}:{})},
   ...(method==='POST'?{body:'{}'}:{}),signal:AbortSignal.timeout(timeout),redirect:'error'});
  const data=await response.json().catch(()=>({}));
  return{ok:response.ok,status:response.status,data};
 };
 const opened=await invoke('POST',root);
 if(!opened.ok||!opened.data?.id)return{ok:false,stage:'open_edit',httpStatus:opened.status,tracks:[],cleanupConfirmed:false};
 const id=String(opened.data.id);
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(id))return{ok:false,stage:'invalid_edit_id',httpStatus:null,tracks:[],cleanupConfirmed:false};
 let response={ok:false,stage:'list_tracks',httpStatus:null,tracks:[],cleanupConfirmed:false};
 try{
  const fetched=await invoke('GET',root+'/'+encodeURIComponent(id)+'/tracks');
  response={...response,ok:fetched.ok,httpStatus:fetched.status,
   tracks:fetched.ok?(fetched.data?.tracks||[]).map(x=>({
     track:x.track||'UNKNOWN',
     releases:(x.releases||[]).slice(0,15).map(y=>({
      name:y.name||null,versionCodes:(y.versionCodes||[]).map(String).slice(0,20),
      state:y.status||'UNSPECIFIED',rolloutPercent:Number.isFinite(Number(y.userFraction))?Math.round(Number(y.userFraction)*100):null
     }))
   })).slice(0,30):[]};
 }finally{
  // No commit occurs. Deleting the temporary edit avoids accumulation.
  try{const cleaned=await invoke('DELETE',root+'/'+encodeURIComponent(id));response.cleanupConfirmed=cleaned.ok;}
  catch{response.cleanupConfirmed=false}
 }
 return response;
}
async function play(){
 const [pack,raw]=await Promise.all([getSecret('MOBILE_PLAY_PACKAGE'),getSecret('MOBILE_PLAY_SERVICE_ACCOUNT_JSON')]);
 if(!pack||!raw)return result('play',false,'Preencha package ID e conta de serviço autorizada no Google Play Console.');
 if(!PACKAGE.test(pack))return result('play',false,'Package ID inválido.');
 const a=parseAccount(raw);if(!a)return result('play',false,'Conta de serviço Play inválida.');
 try{
  const token=await googleAccess(a,'https://www.googleapis.com/auth/androidpublisher');
  const p=await readPlayTracks(pack,token);
  return{...result('play',true,p.ok?'Faixas e versões oficiais consultadas; nenhum envio ou publicação.':
    'A Google Play API não confirmou acesso às faixas do app.',{
      packageName:pack,tracks:p.tracks,httpStatus:p.httpStatus,cleanupConfirmed:p.cleanupConfirmed,readStage:p.stage||null
    }),state:p.ok&&p.cleanupConfirmed?'observed':p.ok?'attention':'error'};
 }catch(e){return{...result('play',true,'Google Play API não pôde ser consultada.',{packageName:pack,httpStatus:e?.httpStatus||null}),state:'error'};}
}
async function appleJwt(){
 const [bundle,issuer,kid,p8]=await Promise.all(['MOBILE_APPLE_BUNDLE_ID','MOBILE_APPLE_ISSUER_ID','MOBILE_APPLE_KEY_ID','MOBILE_APPLE_PRIVATE_KEY'].map(k=>getSecret(k)));
 if(!bundle||!issuer||!kid||!p8)return null;
 if(!BUNDLE.test(bundle)||!/^[a-fA-F0-9-]{36}$/.test(issuer)||!/^[A-Z0-9]{8,16}$/.test(kid))return null;
 const now=Math.floor(Date.now()/1000);
 const payload=b64(JSON.stringify({alg:'ES256',kid,typ:'JWT'}))+'.'+b64(JSON.stringify({iss:issuer,iat:now,exp:now+900,aud:'appstoreconnect-v1'}));
 try{return{bundle,token:payload+'.'+crypto.sign('sha256',Buffer.from(payload),{key:p8,dsaEncoding:'ieee-p1363'}).toString('base64url')}}
 catch{return null}
}
async function apple(){
 const creds=await appleJwt();
 if(!creds)return result('apple',false,'Configure Bundle ID, Issuer ID, Key ID e chave .p8 da App Store Connect.');
 try{
  const headers={Authorization:'Bearer '+creds.token};
  const search=await fetchJson('https://api.appstoreconnect.apple.com/v1/apps?filter%5BbundleId%5D='+encodeURIComponent(creds.bundle)+'&limit=1',headers);
  if(!search.ok)return{...result('apple',true,'App Store Connect retornou HTTP '+search.status,{bundleId:creds.bundle,httpStatus:search.status}),state:'error'};
  const id=search.data?.data?.[0]?.id;
  if(!id)return{...result('apple',true,'Credencial autenticada, mas o Bundle ID ainda não corresponde a um app da conta.',{bundleId:creds.bundle}),state:'no_app'};
  const response=await fetchJson('https://api.appstoreconnect.apple.com/v1/apps/'+encodeURIComponent(id)+'/appStoreVersions?fields%5BappStoreVersions%5D=versionString,appVersionState,platform&limit=10',headers);
  return{...result('apple',true,response.ok?'Versões retornadas pela Apple.':'Consulta de versões HTTP '+response.status,{
   bundleId:creds.bundle,httpStatus:response.status,
   versions:response.ok?(response.data?.data||[]).map(x=>({version:x.attributes?.versionString||'—',
     state:x.attributes?.appVersionState||'UNKNOWN',platform:x.attributes?.platform||'IOS'})):[]}),state:response.ok?'observed':'error'};
 }catch{return{...result('apple',true,'Falha no acesso App Store Connect (OAuth ES256).'),state:'error'}}
}
async function cloudBuild(){
 const [project,location,secret]=await Promise.all(['MOBILE_GCLOUD_PROJECT_ID','MOBILE_GCLOUD_LOCATION','MOBILE_GCLOUD_SERVICE_ACCOUNT_JSON'].map(k=>getSecret(k)));
 if(!project||!location||!secret)return result('cloud',false,'Configure projeto, região e conta de serviço Cloud Build para ler execuções.');
 if(!GOOGLE_PROJECT.test(project)||!REGION.test(location))return result('cloud',false,'Projeto ou região inválidos.');
 const a=parseAccount(secret);if(!a)return result('cloud',false,'Credencial Google Cloud inválida.');
 try{
  const tok=await googleAccess(a,'https://www.googleapis.com/auth/cloud-platform');
  const url='https://cloudbuild.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/locations/'+encodeURIComponent(location)+'/builds?pageSize=10';
  const r=await fetchJson(url,{Authorization:'Bearer '+tok});
  const trigger=await require('./mobile-cloud-control').inspect();
  return{...result('cloud',true,r.ok?'Cloud Build respondeu com execuções reais.':'Cloud Build HTTP '+r.status,{projectId:project,location,httpStatus:r.status,
   builds:r.ok?(r.data?.builds||[]).map(x=>({id:x.id,status:x.status,createTime:x.createTime,finishTime:x.finishTime||null,logUrl:x.logUrl||null})):[],trigger}),
   state:r.ok?'observed':'error'};
 }catch{return{...result('cloud',true,'Não foi possível consultar o Cloud Build.'),state:'error'};}
}
async function mobileStatus(){
 const [f,p,a,c]=await Promise.allSettled([firebase(),play(),apple(),cloudBuild()]);
 const vals=[f,p,a,c].map((x,i)=>x.status==='fulfilled'?x.value:result(['firebase','play','apple','cloud'][i],false,'Falha inesperada na consulta'));
 return{module:'stores',observedAt:new Date().toISOString(),state:'observed_partial',configured:vals.some(x=>x.configured),
  providers:Object.fromEntries(vals.map(x=>[x.provider,x])),
  releasePolicy:{android:'manual_qa',ios:'not_implemented',automaticPublishing:false,
   explanation:'O repositório React possui apenas workflow Android QA por workflow_dispatch e PR. Não existe pipeline AAB/iOS de produção homologado. Google Cloud Build é serviço de build, não publicação automática nas lojas.'},
  note:'FCM tem credenciais próprias no backend React; existência no código não comprova entrega. As lojas exibem apenas respostas oficiais autenticadas.'};
}
module.exports={mobileStatus,firebase,googleAccess,parseAccount,fcmDryRun,fcmRealSend,readPlayTracks};

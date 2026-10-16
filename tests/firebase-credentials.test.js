'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {parseHTML}=require('linkedom');
const credential=require('../assets/dev-console-firebase-credentials.js');

function fields(manage){
 return {ok:true,data:{podeGerenciar:manage,groups:[{id:'mobile_firebase',fields:[
  {key:'MOBILE_FIREBASE_PROJECT_ID',label:'Firebase Project ID',configured:false,source:'nao_configurado'},
  {key:'MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',label:'Conta de serviço',configured:false,source:'nao_configurado'}
 ]}]}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(manage=true) {
 const {window,document}=parseHTML('<html><body><div id="host"></div></body></html>');
 let calls=[];
 window.DC={esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),
  api:async(url,opts)=>{
   calls.push({url,action:opts?.body?.action,key:opts?.body?.key});
   if(opts?.method==='POST') {
    if(opts.body.key==='MOBILE_FIREBASE_PROJECT_ID')
      return {ok:true,data:{groups:[{id:'mobile_firebase',fields:[
       {key:'MOBILE_FIREBASE_PROJECT_ID',configured:true,source:'cofre_dev'},
       {key:'MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',configured:false,source:'nao_configurado'}
      ]}]}};
    return {ok:true,data:{groups:[{id:'mobile_firebase',fields:[
      {key:'MOBILE_FIREBASE_PROJECT_ID',configured:true,source:'cofre_dev'},
      {key:'MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',configured:true,source:'cofre_dev'}
    ]}]}};
   }
   return fields(manage);
  }
 };
 window.confirm=()=>true;
 global.window=window;global.document=document;
 window.DCFirebaseCredentials= {render:null};
 delete require.cache[require.resolve('../assets/dev-console-firebase-credentials.js')];
 window.DCFirebaseCredentials=require('../assets/dev-console-firebase-credentials.js')&&window.DCFirebaseCredentials;
 const host=document.querySelector('#host');
 return {window,document,host,calls};
}
test('Firebase: valida Project ID e rejeita google-services.json antes de salvar',()=>{
 assert.match(credential.validateField('MOBILE_FIREBASE_PROJECT_ID','wrong ID'),/Project ID/);
 assert.match(credential.validateField('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON','{"project_id":"sra-luck"}','sra-luck'),/google-services.json/);
 const valid={type:'service_account',project_id:'sra-luck',client_email:'test@sra-luck.iam.gserviceaccount.com',private_key:`${['-----BEGIN','PRIVATE','KEY-----'].join(' ')}\nTEST\n${['-----END','PRIVATE','KEY-----'].join(' ')}`};
 assert.equal(credential.validateField('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',JSON.stringify(valid),'sra-luck'),'');
 assert.match(credential.validateField('MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',JSON.stringify({...valid,project_id:'other-project'}),'sra-luck'),/não corresponde/);
});
test('Firebase: permissão negada não libera inputs nem grava credencial',async()=>{
 const s=setup(false);
 await s.window.DCFirebaseCredentials.render(s.host);
 assert.match(s.host.textContent,/connectors.manage/);
 assert.equal(s.host.querySelectorAll('input,textarea').length,0);
 assert.equal(s.calls.filter(x=>x.action==='save').length,0);
});
test('Firebase: exibe Project ID e JSON sem níveis escondidos, salva individualmente e limpa o JSON',async()=>{
 const s=setup(true);
 await s.window.DCFirebaseCredentials.render(s.host);
 const project=s.host.querySelector('input[name="MOBILE_FIREBASE_PROJECT_ID"]');
 const json=s.host.querySelector('textarea[name="MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON"]');
 assert.ok(project);assert.ok(json);
 project.value='sra-luck';
 s.host.querySelectorAll('button')[0].click();
 await tick();await tick();
 assert.ok(s.calls.some(x=>x.key==='MOBILE_FIREBASE_PROJECT_ID'));
 assert.equal(project.value,'');
 const token=JSON.stringify({type:'service_account',project_id:'sra-luck',client_email:'test@sra-luck.iam.gserviceaccount.com',private_key:`${['-----BEGIN','PRIVATE','KEY-----'].join(' ')}\nTEST\n${['-----END','PRIVATE','KEY-----'].join(' ')}`});
 json.value=token;
 s.host.querySelectorAll('button')[1].click();
 await tick();await tick();
 assert.ok(s.calls.some(x=>x.key==='MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON'));
 assert.equal(json.value,'');
 assert.doesNotMatch(s.host.textContent,/TEST/);
});
test('Integrações inclui editor dedicado e mantém as checagens de autorização e cofre',()=>{
 const page=fs.readFileSync(require.resolve('../integracoes.html'),'utf8');
 const form=fs.readFileSync(require.resolve('../assets/dev-console-integracoes-firebase.js'),'utf8');
 const route=fs.readFileSync(require.resolve('../api/infra-scan.js'),'utf8');
 assert.match(page,/dev-console-firebase-credentials\.js/);
 assert.match(form,/data-fcm-secrets/);
 assert.match(form,/data-fcm-open-credentials/);
 assert.match(route,/requireSession\(req,res,'connectors.manage'\)/);
 assert.match(route,/DEV_VAULT_INVALID_FIELD/);
});

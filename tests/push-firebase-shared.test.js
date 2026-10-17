'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {integrate,status}=require('../api/_lib/push-firebase');
const account={type:'service_account',project_id:'sra-luck-test',client_email:'sender@sra-luck-test.iam.gserviceaccount.com',private_key:['-----BEGIN', 'PRIVATE KEY-----\nTEST_ONLY_KEY\n-----END', 'PRIVATE KEY-----'].join(' ')};
const saved=async key=>key==='MOBILE_FIREBASE_PROJECT_ID'?'sra-luck-test':JSON.stringify(account);
const meta={configurado:true,validado:true,projeto:'sra-luck-test',dispositivos:2};
test('reuses saved account server-side and verifies the exact project by rereading',async()=>{
 const calls=[];const result=await integrate({role:'owner'},{getSecret:saved,sraFetch:async(path,options)=>{calls.push({path,options});return {ok:true,data:{firebase:meta,templatesCompartilhados:true}};}});
 assert.equal(result.ok,true);assert.equal(calls.length,3);assert.equal(calls[1].options.body.acao,'salvar_firebase');
 assert.deepEqual(JSON.parse(calls[1].options.body.serviceAccountJson),account);assert.ok(!JSON.stringify(result).includes('TEST_ONLY_KEY'));assert.equal(result.firebase.entregaComprovada,false);
});
test('does not copy the credential when the Admin has not published the shared contract',async()=>{
 let read=0;const result=await integrate({role:'owner'},{getSecret:async()=>{read++;return JSON.stringify(account)},sraFetch:async()=>({ok:true,data:{configurado:true}})});
 assert.equal(result.ok,false);assert.equal(result.codigo,'FCM_ADMIN_VERSION_REQUIRED');assert.equal(read,0);
});
test('a successful save without matching reread cannot declare the Firebase integrated',async()=>{
 let count=0;const result=await integrate({role:'owner'},{getSecret:saved,sraFetch:async()=>({ok:true,data:{templatesCompartilhados:true,firebase:++count===3?{...meta,projeto:'another-project'}:meta}})});
 assert.equal(result.ok,false);assert.equal(result.codigo,'FCM_ADMIN_NOT_CONFIRMED');
});
test('mismatched project or invalid saved account prevents sending credentials',async()=>{
 let writes=0;const result=await integrate({role:'owner'},{getSecret:async key=>key==='MOBILE_FIREBASE_PROJECT_ID'?'another-project':JSON.stringify(account),sraFetch:async(_,options)=>{if(options.method)writes++;return {ok:true,data:{templatesCompartilhados:true}};}});
 assert.equal(result.ok,false);assert.equal(writes,0);
});
test('status exposes only whitelisted metadata even if an upstream response contains private fields',async()=>{
 const r=await status({role:'viewer'},{getSecret:saved,sraFetch:async()=>({ok:true,data:{templatesCompartilhados:true,firebase:{...meta,private_key:'SHOULD_NOT_ESCAPE',token:'token'}}})});
 assert.equal(r.canConfigure,false);assert.ok(!JSON.stringify(r).includes('SHOULD_NOT_ESCAPE'));assert.ok(!JSON.stringify(r).includes('private_key'));
});

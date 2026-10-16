'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const qa=require('../api/_lib/fcm-qa');
const source=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const TOKEN='qaToken_1234567890123456789012345678901234567890';
const OTHER='anotherDevice_1234567890123456789012345678901234567';
const ACTOR='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const validation={ok:true,validateOnly:true,sent:false};
function mock(opts={}){
 let stored=opts.stored||null;
 const events=[],calls=[];
 const deps={
  environment:opts.environment||'production',now:()=>Date.parse('2026-10-16T18:00:00Z'),
  readSecret:async()=>stored,
  saveSecret:async(key,val,actor)=>{
   assert.equal(key,'MOBILE_FIREBASE_QA_DEVICE_TOKEN');
   assert.equal(actor,ACTOR);
   if(opts.failSave)throw new Error('Cofre indisponível');
   stored=val;
  },
  validate:async(token)=>{
   calls.push({type:'validate',token});
   return opts.validate||validation;
  },
  send:async(token)=>{
   calls.push({type:'send',token});
   return opts.sendResult||{acceptedByFcm:true,ok:true,httpStatus:200,code:'QA_FCM_ACCEPTED',
    reason:'Firebase aceitou a mensagem de QA.'};
  },
  rest:async(url,init)=>{
   if(opts.failAudit)throw new Error('Banco indisponível');
   assert.equal(init.method,'POST');
   const data=JSON.parse(init.body);
   assert.ok(!JSON.stringify(data).includes(TOKEN),'audit must not contain raw token');
   assert.ok(!JSON.stringify(data).includes(OTHER),'audit must not contain other token');
   events.push(data);
   calls.push({type:'audit',action:data.action});
   return [{id:'fake'}];
  }
 };
 return {deps,events,calls,getStored:()=>stored};
}
test('Preview bloqueia qualquer cadastro ou envio e não lê token',async()=>{
 const m=mock({environment:'preview'});
 for(const action of ['enroll','send']){
  const r=await qa.handle(action,{deviceToken:TOKEN},ACTOR,m.deps);
  assert.equal(r.code,'QA_PRODUCTION_ONLY');
 }
 assert.equal((await qa.status(m.deps)).configured,false);
 assert.deepEqual(m.calls,[]);
});
test('cadastrar token uma única vez no cofre; validar e auditar sem vazá-lo',async()=>{
 const m=mock();
 const r=await qa.handle('enroll',{deviceToken:TOKEN},ACTOR,m.deps);
 assert.equal(r.ok,true);
 assert.equal(r.deviceAuthorized,true);
 assert.equal(m.getStored(),TOKEN,'token is saved only in encrypted vault, not browser');
 assert.ok(m.calls.some(x=>x.type==='validate'));
 assert.equal(m.events[0].action,'mobile.fcm.qa_device.save_intent');
 assert.equal(m.events[1].action,'mobile.fcm.qa_device.authorized');
 assert.equal((await qa.status(m.deps)).configured,true);
 assert.equal((await qa.status(m.deps)).requiresTokenOnEverySend,false);
 assert.equal((await qa.status(m.deps)).unlimitedTests,true);
});
test('cadastrar não exige frase de confirmação e valida o token antes de salvá-lo',async()=>{
 const m=mock({validate:{ok:false,validateOnly:true,sent:false}});
 const r=await qa.handle('enroll',{deviceToken:TOKEN},ACTOR,m.deps);
 assert.equal(r.code,'QA_VALIDATION_FAILED');
 assert.equal(m.getStored(),null);
 assert.equal(m.events.length,0);
 const bad=await qa.handle('enroll',{deviceToken:'incorrect'},ACTOR,m.deps);
 assert.equal(bad.code,'QA_TOKEN_INVALID');
});
test('envio reutiliza o token do servidor e ignora campo arbitrário do cliente',async()=>{
 const m=mock();
 await qa.handle('enroll',{deviceToken:TOKEN},ACTOR,m.deps);
 const r=await qa.handle('send',{deviceToken:OTHER,confirmation:'',title:'Malicioso',
  recipients:[OTHER],body:'Mensagem não autorizada'},ACTOR,m.deps);
 assert.equal(r.ok,true);
 assert.equal(r.acceptedByFcm,true);
 assert.equal(r.delivered,false);
 assert.deepEqual(m.calls.filter(x=>x.type==='send').map(x=>x.token),[TOKEN]);
 assert.equal(m.events.filter(x=>x.action==='mobile.fcm.qa_send.intent').length,1);
 assert.ok(m.calls.findIndex(x=>x.action==='mobile.fcm.qa_send.intent')<
  m.calls.findIndex(x=>x.type==='send'),'audit must precede external send');
});
test('testes ilimitados sem cooldown ou limite diário no Console',async()=>{
 const m=mock({stored:TOKEN});
 for(let i=0;i<8;i++){
  const r=await qa.handle('send',{action:'send'},ACTOR,m.deps);
  assert.equal(r.ok,true,'attempt '+i);
 }
 assert.equal(m.calls.filter(x=>x.type==='send').length,8);
 assert.equal(m.events.filter(x=>x.action==='mobile.fcm.qa_send.intent').length,8);
});
test('aparelho pode ser trocado e envio posterior utiliza somente o novo token',async()=>{
 const m=mock({stored:TOKEN});
 await qa.handle('enroll',{deviceToken:OTHER},ACTOR,m.deps);
 assert.equal(m.getStored(),OTHER);
 await qa.handle('send',{},ACTOR,m.deps);
 assert.deepEqual(m.calls.filter(x=>x.type==='send').map(x=>x.token),[OTHER]);
});
test('falha de cofre, auditoria ou preflight não libera envio',async()=>{
 const empty=mock();
 assert.equal((await qa.handle('send',{},ACTOR,empty.deps)).code,'QA_DEVICE_NOT_REGISTERED');
 const invalid=mock({stored:TOKEN,validate:{ok:false,validateOnly:true,sent:false}});
 assert.equal((await qa.handle('send',{},ACTOR,invalid.deps)).code,'QA_PREFLIGHT_FAILED');
 assert.equal(invalid.calls.some(x=>x.type==='send'),false);
 const broken=mock({stored:TOKEN,failAudit:true});
 await assert.rejects(qa.handle('send',{},ACTOR,broken.deps),/Banco indisponível/);
 assert.equal(broken.calls.some(x=>x.type==='send'),false);
 const save=mock({failSave:true});
 await assert.rejects(qa.handle('enroll',{deviceToken:TOKEN},ACTOR,save.deps),/Cofre indisponível/);
});
test('auditoria de recebimento visual, jamais recibo técnico Firebase',async()=>{
 const m=mock();
 let allow=false;
 const rest=async(url,init)=>{
  if(init.method==='GET')return allow?[{details:{acceptedByFcm:true}}]:[];
  const row=JSON.parse(init.body);
  assert.equal(row.action,'mobile.fcm.qa_delivery.manually_confirmed');
  assert.equal(row.details.fcmDeliveryReceipt,false);
  return [{id:'fake'}];
 };
 assert.equal((await qa.confirmReceipt(ACTOR,{...m.deps,rest})).code,'QA_NOT_ACCEPTED');
 allow=true;
 const r=await qa.confirmReceipt(ACTOR,{...m.deps,rest});
 assert.equal(r.ok,true);
 assert.equal(r.fcmDeliveryReceipt,false);
});
test('Frontend: formulário aberto após credenciais, sem confirmação textual nem novo token por envio',()=>{
 const ui=source('assets/dev-console-fcm-qa.js');
 const integration=source('assets/dev-console-integracoes-firebase.js');
 const backend=source('api/_lib/fcm-qa.js');
 const secrets=source('api/_lib/secrets.js');
 const infra=source('api/infra-scan.js');
 assert.match(integration,/data-fcm-secrets><\/div><div data-fcm-qa-panel/);
 assert.match(integration,/window\.DCFcmQA\.mount/);
 assert.match(ui,/Enviar teste agora/);
 assert.match(ui,/Trocar aparelho QA/);
 assert.match(ui,/action:'send'/);
 assert.match(ui,/body:\{action:'send'\}/);
 assert.doesNotMatch(ui,/window\.(prompt|confirm)/);
 assert.doesNotMatch(ui,/maxPerDay|cooldown|60 minutos|3 envios/);
 assert.doesNotMatch(backend,/QA_DAILY_LIMIT|QA_COOLDOWN|requestsPath/);
 assert.match(secrets,/MOBILE_FIREBASE_QA_DEVICE_TOKEN/);
 assert.match(secrets,/if\(id==='mobile_fcm_qa'\)continue/);
 assert.match(infra,/QA_VAULT_DIRECT_WRITE_DENIED/);
 assert.match(infra,/requireSession\(req,res,'notifications.manage'\)/);
 assert.match(infra,/hasPermission\(actor,'connectors.manage'\)/);
 assert.match(infra,/sameOrigin\(req\)/);
 assert.match(backend,/mode:'manual_single_registered_device'/);
});
test('a implementação mantém texto fixo, sem envio em lote, QA Preview negado',()=>{
 const backend=source('api/_lib/mobile-providers.js');
 assert.match(backend,/async function fcmRealSend/);
 assert.match(backend,/Sra\. Luck — Teste de notificação/);
 assert.match(backend,/payload\.name/);
 assert.match(backend,/notification:\{title:/);
 assert.doesNotMatch(source('assets/dev-console-fcm-qa.js'),/\/api\/sra-proxy/);
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const qa=require('../api/_lib/fcm-qa');
const source=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const TOKEN='qaToken_1234567890123456789012345678901234567890';
const ACTOR='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const validation={ok:true,validateOnly:true,sent:false};
function mock(opts={}){
 let enrolled=null;
 const events=[],writes=[],calls=[];
 const deps={
  environment:'production',now:()=>Date.parse('2026-10-16T18:00:00Z'),
  readSecret:async()=>opts.overrideDigest??enrolled,
  saveSecret:async(key,val,actor)=>{assert.equal(key,'MOBILE_FIREBASE_QA_DEVICE_SHA256');assert.equal(actor,ACTOR);enrolled=val;},
  validate:async(token)=>{calls.push('validate');return opts.validate||validation},
  send:async(token)=>{calls.push('send');return {acceptedByFcm:true,ok:true,httpStatus:200,code:'QA_FCM_ACCEPTED',reason:'Firebase aceitou a mensagem de QA.'}},
  rest:async(path,init)=>{
   if(opts.failAudit)throw new Error('Banco indisponível');
   if(init.method==='GET'){assert.match(path,/mobile\.fcm\.qa_send\.intent/);return opts.previous||[]}
   assert.equal(init.method,'POST');
   const data=JSON.parse(init.body);
   assert.ok(!JSON.stringify(data).includes(TOKEN));
   events.push(data);writes.push(path);
   return [{id:'fake'}];
  }
 };
 return {deps,events,writes,calls,getDigest:()=>enrolled};
}
test('nenhum envio em Preview ou sem frase de confirmação',async()=>{
 const m=mock();
 const preview=await qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,{...m.deps,environment:'preview'});
 assert.equal(preview.ok,false);assert.match(preview.code,/PRODUCTION_ONLY/);
 const unconfirmed=await qa.handle('enroll',{deviceToken:TOKEN,confirmation:'sim'},ACTOR,m.deps);
 assert.equal(unconfirmed.ok,false);assert.deepEqual(m.calls,[]);
});
test('autorizar apenas um dispositivo após validate_only, guardando hash, não token',async()=>{
 const m=mock();
 const r=await qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,m.deps);
 assert.equal(r.ok,true);assert.equal(m.getDigest(),qa.fingerprint(TOKEN));
 assert.ok(!JSON.stringify(m.events).includes(TOKEN));
 assert.equal(m.events[0].action,'mobile.fcm.qa_device.authorized');
 assert.equal((await qa.status(m.deps)).configured,true);
});
test('validate_only sem confirmação não permite autorização de QA',async()=>{
 const m=mock({validate:{ok:true,validateOnly:false,sent:true}});
 const r=await qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,m.deps);
 assert.equal(r.ok,false);assert.equal(m.getDigest(),null);
});
test('envio real: exige mesmo token autorizado, valida, audita ANTES e nunca comprova entrega',async()=>{
 const m=mock();
 await qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,m.deps);
 const wrong=await qa.handle('send',{deviceToken:TOKEN+'z',confirmation:qa.SEND_CONFIRM},ACTOR,m.deps);
 assert.equal(wrong.ok,false);assert.equal(m.calls.includes('send'),false);
 const ok=await qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,m.deps);
 assert.equal(ok.ok,true);assert.equal(ok.acceptedByFcm,true);
 assert.equal(ok.deliveryConfirmed,false);assert.equal(ok.delivered,false);
 assert.ok(m.events.find(e=>e.action==='mobile.fcm.qa_send.intent'));
 assert.ok(m.events.find(e=>e.action==='mobile.fcm.qa_send.result'));
 assert.equal(m.calls.at(-1),'send');
});
test('rate limits: até 3 ao dia e ao menos 1h de intervalo',async()=>{
 const m=mock({previous:[
  {id:'test',created_at:'2026-10-16T17:50:00Z'}
 ]});
 await qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,m.deps);
 const r=await qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,m.deps);
 assert.equal(r.code,'QA_COOLDOWN');assert.equal(m.calls.includes('send'),false);
 const n=mock({previous:[{id:'a',created_at:'2026-10-16T13:00:00Z'},
  {id:'b',created_at:'2026-10-16T12:00:00Z'},{id:'c',created_at:'2026-10-15T20:00:00Z'}]});
 await qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,n.deps);
 const d=await qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,n.deps);
 assert.equal(d.code,'QA_DAILY_LIMIT');assert.equal(n.calls.includes('send'),false);
});
test('auditoria offline ou preflight inválido falha fechado sem chamar Google para enviar',async()=>{
 const m=mock({failAudit:true});
 await assert.rejects(qa.handle('enroll',{deviceToken:TOKEN,confirmation:qa.ENROLL_CONFIRM},ACTOR,m.deps),/Banco indisponível/);
 const pre=mock({validate:{ok:false,validateOnly:true,sent:false}});
 pre.deps.readSecret=async()=>qa.fingerprint(TOKEN);
 const out=await qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,pre.deps);
 assert.equal(out.code,'QA_PREFLIGHT_FAILED');assert.equal(pre.calls.includes('send'),false);
 const broken=mock({failAudit:true});broken.deps.readSecret=async()=>qa.fingerprint(TOKEN);
 await assert.rejects(qa.handle('send',{deviceToken:TOKEN,confirmation:qa.SEND_CONFIRM},ACTOR,broken.deps),/Banco indisponível/);
 assert.equal(broken.calls.includes('send'),false);
});
test('contrato de envio fixa mensagem, não publica clientes e exige direitos elevados',()=>{
 const backend=source('api/_lib/mobile-providers.js');
 const handler=source('api/infra-scan.js');
 const ui=source('assets/dev-console-fcm-qa.js');
 const catalog=source('api/_lib/secrets.js');
 assert.match(backend,/async function fcmRealSend/);
 assert.match(backend,/priority:'high'/);
 assert.match(backend,/Sra\. Luck — Teste de notificação/);
 assert.match(backend,/payload\.name/);
 assert.match(handler,/mode==='mobile-fcm-qa'/);
 assert.match(handler,/requireSession\(req,res,'notifications.manage'\)/);
 assert.match(handler,/hasPermission\(actor,'connectors.manage'\)/);
 assert.match(handler,/sameOrigin\(req\)/);
 assert.match(ui,/ENVIAR TESTE FCM/);
 assert.match(ui,/AUTORIZAR DISPOSITIVO QA/);
 assert.match(catalog,/MOBILE_FIREBASE_QA_DEVICE_SHA256/);
 assert.match(ui,/r\?\.data\?\.reason/);
 assert.doesNotMatch(ui,/FCM.*customer|\/api\/sra-proxy/);
});

test('recebimento é declaração humana com auditoria, nunca recibo técnico FCM',async()=>{
 const m=mock();
 const denied=await qa.confirmReceipt(ACTOR,{...m.deps,rest:async()=>[]});
 assert.equal(denied.ok,false);
 m.deps.rest=async(url,init)=>{
  if(init.method==='GET')return [{created_at:'2026-10-16T17:59:00Z',details:{acceptedByFcm:true}}];
  const row=JSON.parse(init.body);
  assert.equal(row.action,'mobile.fcm.qa_delivery.manually_confirmed');
  assert.equal(row.details.fcmDeliveryReceipt,false);
  assert.equal(row.details.confirmedByTester,true);
  return [{id:'fake'}];
 };
 const done=await qa.confirmReceipt(ACTOR,m.deps);
 assert.equal(done.ok,true);
 assert.equal(done.confirmedByTester,true);
 assert.equal(done.fcmDeliveryReceipt,false);
});
test('nunca registra recebimento se o Firebase não aceitou ou se Preview',async()=>{
 const m=mock();
 m.deps.rest=async()=>[{details:{acceptedByFcm:false}}];
 const denied=await qa.confirmReceipt(ACTOR,m.deps);
 assert.equal(denied.code,'QA_NOT_ACCEPTED');
 const preview=await qa.confirmReceipt(ACTOR,{...m.deps,environment:'preview'});
 assert.equal(preview.code,'QA_PRODUCTION_ONLY');
});

'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const qa=require('../api/_lib/fcm-qa');
const source=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const TOKEN='qaToken_1234567890123456789012345678901234567890';
const OTHER='otherDevice_123456789012345678901234567890123456';
const ACTOR='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const LIST='MOBILE_FIREBASE_QA_DEVICES_JSON';
const LEGACY='MOBILE_FIREBASE_QA_DEVICE_TOKEN';
const validation={ok:true,validateOnly:true,sent:false};
function mock(opts={}){
 const vault=new Map();
 if(opts.legacy)vault.set(LEGACY,TOKEN);
 if(opts.registry)vault.set(LIST,opts.registry);
 const events=[],calls=[];
 const deps={
  environment:opts.environment||'production',now:()=>Date.parse('2026-10-16T18:00:00Z'),
  readSecret:async(key)=>vault.get(key)||null,
  saveSecret:async(key,val,actor)=>{
   assert.equal(key,LIST);assert.equal(actor,ACTOR);
   if(opts.failSave)throw new Error('Cofre indisponível');
   vault.set(key,val);
  },
  validate:async(token)=>{calls.push({type:'validate',token});return opts.validate||validation;},
  send:async(token)=>{calls.push({type:'send',token});return opts.sendResult||
   {acceptedByFcm:true,ok:true,httpStatus:200,code:'QA_FCM_ACCEPTED',reason:'Firebase aceitou.'};},
  rest:async(url,init)=>{
   if(opts.failAudit)throw new Error('Banco indisponível');
   assert.equal(init.method,'POST');
   const data=JSON.parse(init.body);
   assert.ok(!JSON.stringify(data).includes(TOKEN),'audit exposed raw token');
   assert.ok(!JSON.stringify(data).includes(OTHER),'audit exposed another raw token');
   events.push(data);calls.push({type:'audit',action:data.action});
   return [{id:'fake'}];
  }
 };
 return {deps,events,calls,vault,getRegistry:()=>JSON.parse(vault.get(LIST)||'{"devices":[]}')};
}
async function register(m,token,name){
 const r=await qa.handle('enroll',{deviceToken:token,deviceName:name},ACTOR,m.deps);
 assert.equal(r.ok,true);
 return r.deviceId;
}
test('Preview não pode cadastrar, ler ou enviar para aparelhos',async()=>{
 const m=mock({environment:'preview'});
 for(const action of ['enroll','send']){
  assert.equal((await qa.handle(action,{deviceToken:TOKEN,deviceId:'legacy'},ACTOR,m.deps)).code,'QA_PRODUCTION_ONLY');
 }
 const status=await qa.status(m.deps);
 assert.equal(status.enabled,false);assert.deepEqual(status.devices,[]);
 assert.deepEqual(m.calls,[]);
});
test('cadastros múltiplos são preservados em um único cofre cifrado; apenas metadados voltam ao navegador',async()=>{
 const m=mock();
 const first=await register(m,TOKEN,'Android Guilherme');
 const second=await register(m,OTHER,'Android QA 2');
 assert.notEqual(first,second);
 assert.equal(m.getRegistry().devices.length,2);
 assert.equal(m.getRegistry().devices[0].token,TOKEN);
 assert.equal(m.getRegistry().devices[1].token,OTHER);
 const state=await qa.status(m.deps);
 assert.equal(state.deviceCount,2);
 assert.deepEqual(state.devices.map(d=>d.name),['Android Guilherme','Android QA 2']);
 assert.deepEqual(state.devices.map(d=>d.id),[first,second]);
 assert.ok(!JSON.stringify(state).includes(TOKEN));
 assert.ok(!JSON.stringify(state).includes(OTHER));
 assert.ok(!JSON.stringify(m.events).includes(TOKEN));
 assert.ok(!JSON.stringify(m.events).includes(OTHER));
 assert.equal(state.unlimitedTests,true);
});
test('envio permite selecionar um aparelho, sem token ou texto enviado pelo navegador',async()=>{
 const m=mock();
 const first=await register(m,TOKEN,'Android QA 1');
 const second=await register(m,OTHER,'Android QA 2');
 const r=await qa.handle('send',{deviceId:second,deviceToken:TOKEN,recipients:[TOKEN],
  title:'Indevido',body:'Indevido'},ACTOR,m.deps);
 assert.equal(r.ok,true);assert.equal(r.deviceId,second);assert.equal(r.delivered,false);
 assert.deepEqual(m.calls.filter(x=>x.type==='send').map(x=>x.token),[OTHER]);
 assert.equal((await qa.handle('send',{deviceId:first},ACTOR,m.deps)).ok,true);
 assert.deepEqual(m.calls.filter(x=>x.type==='send').map(x=>x.token),[OTHER,TOKEN]);
 assert.ok(m.calls.findIndex(x=>x.action==='mobile.fcm.qa_send.intent')<
  m.calls.findIndex(x=>x.type==='send'));
});
test('token antigo aparece como aparelho anterior e continua utilizável; novo cadastro preserva legado',async()=>{
 const m=mock({legacy:true});
 const before=await qa.status(m.deps);
 assert.equal(before.devices.length,1);assert.equal(before.devices[0].id,'legacy');
 const success=await qa.handle('send',{deviceId:'legacy'},ACTOR,m.deps);
 assert.equal(success.ok,true);
 const second=await register(m,OTHER,'Novo Android');
 assert.equal(second.length,36);
 const after=await qa.status(m.deps);
 assert.deepEqual(after.devices.map(d=>d.id),['legacy',second]);
 assert.deepEqual(m.getRegistry().devices.map(d=>d.token),[TOKEN,OTHER]);
});
test('não duplica mesmo aparelho se token foi cadastrado novamente',async()=>{
 const m=mock();
 const id=await register(m,TOKEN,'QA principal');
 const duplicate=await qa.handle('enroll',{deviceToken:TOKEN,deviceName:'Outro nome'},ACTOR,m.deps);
 assert.equal(duplicate.code,'QA_DEVICE_ALREADY_SAVED');
 assert.equal(duplicate.deviceId,id);
 assert.equal((await qa.status(m.deps)).deviceCount,1);
});
test('envios ilimitados sem cooldown ou quota diária interna',async()=>{
 const m=mock();const id=await register(m,TOKEN,'QA 1');
 for(let i=0;i<9;i++)assert.equal((await qa.handle('send',{deviceId:id},ACTOR,m.deps)).ok,true);
 assert.equal(m.calls.filter(x=>x.type==='send').length,9);
 assert.equal(m.events.filter(e=>e.action==='mobile.fcm.qa_send.intent').length,9);
});
test('nega token inválido, seleção inexistente, preflight ruim ou auditoria offline',async()=>{
 const m=mock();
 assert.equal((await qa.handle('enroll',{deviceToken:'bad'},ACTOR,m.deps)).code,'QA_TOKEN_INVALID');
 assert.equal((await qa.handle('send',{deviceId:'unknown'},ACTOR,m.deps)).code,'QA_DEVICE_NOT_FOUND');
 const id=await register(m,TOKEN,'QA teste');
 assert.equal((await qa.handle('send',{deviceId:'unknown'},ACTOR,m.deps)).code,'QA_DEVICE_NOT_FOUND');
 const broken=mock({legacy:true,failAudit:true});
 await assert.rejects(qa.handle('send',{deviceId:'legacy'},ACTOR,broken.deps),/Banco indisponível/);
 assert.equal(broken.calls.some(x=>x.type==='send'),false);
 const pre=mock({legacy:true,validate:{ok:false,validateOnly:true,sent:false}});
 assert.equal((await qa.handle('send',{deviceId:'legacy'},ACTOR,pre.deps)).code,'QA_PREFLIGHT_FAILED');
 assert.equal(pre.calls.some(x=>x.type==='send'),false);
 const save=mock({failSave:true});
 await assert.rejects(qa.handle('enroll',{deviceToken:TOKEN},ACTOR,save.deps),/Cofre indisponível/);
});
test('falha fechada para lista corrompida em vez de perder aparelhos',async()=>{
 const bad=mock({legacy:true,registry:'{"version":1,"devices":[{"id":"bad"}]}'});
 await assert.rejects(qa.status(bad.deps),/QA_DEVICES_VAULT_CORRUPT/);
 await assert.rejects(qa.handle('enroll',{deviceToken:OTHER},ACTOR,bad.deps),/QA_DEVICES_VAULT_CORRUPT/);
});
test('confirmação manual é distinta da entrega comprovada pelo Firebase',async()=>{
 const m=mock();
 let accepted=false;
 const rest=async(url,init)=>{
  if(init.method==='GET')return accepted?[{details:{acceptedByFcm:true}}]:[];
  const entry=JSON.parse(init.body);
  assert.equal(entry.action,'mobile.fcm.qa_delivery.manually_confirmed');
  assert.equal(entry.details.fcmDeliveryReceipt,false);
  return [{id:'fake'}];
 };
 assert.equal((await qa.confirmReceipt(ACTOR,{...m.deps,rest})).code,'QA_NOT_ACCEPTED');
 accepted=true;assert.equal((await qa.confirmReceipt(ACTOR,{...m.deps,rest})).fcmDeliveryReceipt,false);
});
test('interface tem botão adicionar, seleção de aparelho e chamada por ID; CRM intocado',()=>{
 const ui=source('assets/dev-console-fcm-qa.js');
 const integration=source('assets/dev-console-integracoes-firebase.js');
 const secrets=source('api/_lib/secrets.js');
 const api=source('api/infra-scan.js');
 assert.match(ui,/Salvar outro aparelho QA/);
 assert.match(ui,/Selecionar aparelho QA/);
 assert.match(ui,/deviceId:selectedId/);
 assert.match(ui,/devices\.some/);
 assert.doesNotMatch(ui,/Trocar aparelho QA/);
 assert.doesNotMatch(ui,/window\.(prompt|confirm)/);
 assert.doesNotMatch(ui,/\/api\/sra-proxy/);
 assert.match(integration,/data-fcm-qa-panel/);
 assert.match(secrets,/MOBILE_FIREBASE_QA_DEVICES_JSON/);
 assert.match(secrets,/if\(id==='mobile_fcm_qa'\)continue/);
 assert.match(api,/QA_VAULT_DIRECT_WRITE_DENIED/);
 assert.match(api,/key\.startsWith\('MOBILE_FIREBASE_QA_'\)/);
 assert.match(api,/hasPermission\(actor,'connectors.manage'\)/);
 assert.match(api,/sameOrigin\(req\)/);
 const provider=source('api/_lib/mobile-providers.js');
 assert.match(provider,/async function fcmRealSend/);
 assert.match(provider,/Sra\. Luck — Teste de notificação/);
});

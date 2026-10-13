'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {SPEC}=require('../api/_lib/ecosystem-catalog');
function load({readFails=false,persistFails=false,contractOk=false,sessionFetch=async()=>{throw Error('QA session probe not stubbed')},remote=async()=>({ok:true,status:200,data:{conectado:true,tipoValidacao:'api_real'}})}={}){
 const saved=new Map();let count=0;
 const rest=async(path,init={})=>{if(init.method==='POST'){if(persistFails)throw Error('db');const row={id:'qa-'+(++count),created_at:new Date().toISOString(),...JSON.parse(init.body)};saved.set(row.id,row);return[row]}
  if(readFails)return[];const id=path.match(/id=eq\.([^&]+)/)?.[1];return id?[saved.get(id)].filter(Boolean):[...saved.values()].reverse();};
 const module={exports:{}};vm.runInNewContext(fs.readFileSync('api/_lib/ecosystem-functional-qa.js','utf8'),{module,Date,Map,Set,Object,Array,String,Number,JSON,Promise,AbortController,URL,setTimeout,clearTimeout,fetch:sessionFetch,require:n=>{
  if(n==='crypto')return require('node:crypto');if(n==='./supabase')return{rest};if(n==='./problems')return{sraFetch:remote};if(n==='./sra-config')return{sraConnection:async()=>({base:'https://real.example'})};if(n==='./ecosystem-catalog')return{SPEC};if(n==='./ecosystem-modules')return{inspectNode:async id=>({ok:true,node:id,contractVerified:contractOk,checks:[{id:'source',level:'contract',state:contractOk?'responsive':'not_tested'}]})};if(n==='./rbac')return require('../api/_lib/rbac');throw Error(n);
 }});return module.exports;
}
const owner={id:'authenticated-qa-actor',role:'owner'};
test('every node has a QA plan; unimplemented scenarios cannot be submitted as a success',async()=>{
 const qa=load();for(const id of Object.keys(SPEC)){const p=qa.plan(id);assert.ok(p.requirements.length>=3,id)}
 assert.equal((await qa.run('mob-ios','arbitrary_success',owner)).status,400);
 assert.equal((await qa.run('int-gemini','audit_roundtrip',owner)).status,400);
 assert.equal((await qa.run('sec-auditoria','audit_roundtrip',{id:'v',role:'viewer'})).status,403);
});
test('functional audit requires independent reread of both real operation and evidence',async()=>{
 const qa=load();const out=await qa.run('sec-auditoria','audit_roundtrip',owner);
 assert.equal(out.report.passed,true);assert.equal(out.evidenceSaved,true);assert.equal(out.report.moduleApproved,true);
 assert.equal(qa.evidenceFor('sec-auditoria',await qa.history()).moduleApproved,true);
 const missing=await load({readFails:true}).run('sec-auditoria','audit_roundtrip',owner);
 assert.equal(missing.report.passed,false);assert.equal(missing.report.moduleApproved,false);
 const failed=await load({persistFails:true}).run('sec-auditoria','audit_roundtrip',owner);
 assert.equal(failed.evidenceSaved,false);assert.equal(failed.report.moduleApproved,false);
});
test('Gemini models response never certifies inference or the entire module',async()=>{
 const qa=load();const out=await qa.run('int-gemini','gemini_models',owner);
 assert.equal(out.report.passed,true);assert.equal(out.report.moduleApproved,false);
 assert.equal(qa.evidenceFor('int-gemini',await qa.history()).moduleApproved,false);
 const malformed=await load({remote:async()=>({ok:true,status:200,data:{}})}).run('int-gemini','gemini_models',owner);
 assert.equal(malformed.report.passed,false);
});
test('latest failure revokes prior approval and evidence cannot certify a different node',()=>{
 const qa=load();const rows=[{node:'sec-auditoria',scenario:'audit_roundtrip',passed:false},{node:'sec-auditoria',scenario:'audit_roundtrip',passed:true}];
 assert.equal(qa.evidenceFor('sec-auditoria',rows).moduleApproved,false);
 assert.equal(qa.evidenceFor('sec-sessoes',rows).moduleApproved,false);
});
test('desired config change needs actual changed value, permissions, baseline and a separate read',async()=>{
 let value='#445566';const calls=[];
 const qa=load({remote:async(path,init)=>{calls.push(init);if(init.method==='PATCH')value=init.body.temaCorPrimaria;return{ok:true,status:200,data:{configuracoes:{tema_cor_primaria:value}}}}});
 const unchanged=await qa.saveConfiguration('marketing',{temaCorPrimaria:value},{temaCorPrimaria:value},owner);assert.equal(unchanged.status,400);assert.equal(calls.length,0);
 const denied=await qa.saveConfiguration('marketing',{temaCorPrimaria:'#556677'},{temaCorPrimaria:value},{id:'v',role:'viewer'});assert.equal(denied.status,403);
 const conflict=await qa.saveConfiguration('marketing',{temaCorPrimaria:'#556677'},{temaCorPrimaria:'#000000'},owner);assert.equal(conflict.status,409);assert.equal(calls.filter(x=>x.method==='PATCH').length,0);
 const out=await qa.saveConfiguration('marketing',{temaCorPrimaria:'#556677'},{temaCorPrimaria:value},owner);
 assert.equal(out.report.passed,true);assert.equal(out.evidenceSaved,true);assert.equal(out.report.moduleApproved,false);
 assert.deepEqual(calls.slice(-3).map(x=>x.method),['GET','PATCH','GET']);
 assert.equal(JSON.stringify(out).includes('#556677'),false);
});
test('HTTP success without persisted config is a failed alteration QA',async()=>{
 const qa=load({remote:async()=>({ok:true,status:200,data:{configuracoes:{tema_cor_primaria:'#445566'}}})});
 const out=await qa.saveConfiguration('marketing',{temaCorPrimaria:'#556677'},{temaCorPrimaria:'#445566'},owner);
 assert.equal(out.report.passed,false);assert.equal(out.report.moduleApproved,false);
});

test('todos os 66 módulos têm cenário de QA individual, real e somente leitura',async()=>{
 const qa=load({contractOk:true});
 for(const id of Object.keys(SPEC)){
  const scenario=qa.plan(id).scenarios.find(x=>x.id==='source_contract');
  assert.ok(scenario,id+' sem cenário');
  assert.equal(scenario.executable,true);
  assert.equal(scenario.scope,'contract');
 }
 const pass=await qa.run('sec-rls','source_contract',owner);
 assert.equal(pass.report.passed,true);
 assert.equal(pass.evidenceSaved,true);
 assert.equal(pass.report.moduleApproved,false,'QA de contrato não aprova E2E de RLS');
 assert.equal(qa.evidenceFor('sec-rls',await qa.history()).moduleApproved,false);
 const fail=await load({contractOk:false}).run('int-meta','source_contract',owner);
 assert.equal(fail.report.passed,false);
 assert.equal(fail.report.moduleApproved,false);
});

test('matriz de 66 módulos não declara auditoria persistida apenas por retorno de INSERT',()=>{
 const source=fs.readFileSync('api/infra-scan.js','utf8');
 assert.match(source,/dev_audit_logs\?id=eq\./);
 assert.match(source,/verified\?\.actor_user_id===actor\.id/);
 assert.match(source,/verified\?\.details\?\.report\?\.asOf===report\.asOf/);
 assert.match(source,/verified\?\.details\?\.report\?\.counts\?\.total===report\.counts\.total/);
 assert.match(source,/report\.counts\.total===66/);
});

test('login/perfil tem QA negativo executável e nunca aceita login completo por HTTP 200',async()=>{
 const calls=[];
 const fetch=async (url,options)=>{
  calls.push({url,options});
  assert.equal(options.method,'GET');
  assert.equal(options.credentials,'omit');
  assert.equal(options.headers['x-dev-console-token'],undefined);
  assert.equal(options.headers.Authorization,undefined);
  const photo=url.endsWith('/api/cliente/perfil/foto');
  return{status:photo?401:200,headers:{get:name=>name==='cache-control'?'private, no-store':null},
    json:async()=>photo?{erro:'Sessão expirada.'}:{autenticado:false}};
 };
 const qa=load({sessionFetch:fetch});
 const plan=qa.plan('cliente-login');
 const scenario=plan.scenarios.find(x=>x.id==='client_session_denial');
 assert.equal(scenario.executable,true);
 assert.equal(scenario.scope,'security_boundary');
 const out=await qa.run('cliente-login','client_session_denial',owner);
 assert.equal(out.report.passed,true);
 assert.equal(out.evidenceSaved,true);
 assert.equal(out.report.steps.length,5);
 assert.equal(out.report.moduleApproved,false,'Provas negativas não validam login com conta real');
 assert.equal(calls.length,4);
 assert.equal(calls[0].options.headers.Cookie,undefined);
 assert.match(calls[1].options.headers.Cookie,/^cliente_session=qa-invalid-/);
 assert.equal(calls[2].options.headers.Cookie,undefined);
 assert.match(calls[3].options.headers.Cookie,/^cliente_session=qa-invalid-/);
 assert.equal(qa.evidenceFor('cliente-login',await qa.history()).moduleApproved,false);
});
test('falha de proteção de perfil ou resposta de sessão 200 autenticada não aprova QA',async()=>{
 const fail=load({sessionFetch:async url=>({
  status:url.endsWith('/foto')?200:200,
  headers:{get:()=> 'no-store'},
  json:async()=>({autenticado:true,clienteId:'should-not-be-accessible'})
 })});
 const out=await fail.run('cliente-login','client_session_denial',owner);
 assert.equal(out.report.passed,false);
 assert.equal(out.report.moduleApproved,false);
 assert.ok(out.report.steps.some(x=>!x.passed));
});
test('probes de sessão não criam sessão, não fazem POST, nem consultam dados reais',()=>{
 const s=fs.readFileSync('api/_lib/ecosystem-functional-qa.js','utf8');
 assert.match(s,/credentials:'omit'/);
 assert.match(s,/method:'GET',headers,signal:ctrl.signal/);
 assert.match(s,/qa-invalid-/);
 assert.doesNotMatch(s,/anonClientProbe\([^]*?method:'POST'/);
 const contract=fs.readFileSync('api/_lib/ecosystem-catalog.js','utf8');
 assert.match(contract,/Proteção|Sessão anônima sem autenticação/);
 assert.match(contract,/expectedStatus:200/);
});

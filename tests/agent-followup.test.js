'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const P=require('../api/_lib/agent-policy');
function setup(options={}){
 let clock=Date.parse('2026-10-19T17:00:00Z'),reads=0,vercelReads=0,rev=1;
 const base={id:'11111111-1111-1111-1111-111111111111',revision:'22222222-2222-2222-2222-222222222222',state:'verifying',repo:'sra',repository:'owner/app',problem_id:'bug:a',deployment_id:'dpl_a',merge_sha:'sha',deployed_at:null,verification:null,...options.row};let current=structuredClone(base);
 class Clock extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
 const clone=x=>JSON.parse(JSON.stringify(x));
 const rest=async(q,o)=>{
  if(q.startsWith('dev_agent_settings'))return [{automatic:true,configured_by:'owner',...options.settings}];
  if(q.startsWith('dev_agent_fixes')&&o?.method==='PATCH'){
   const expected=q.split('&revision=eq.')[1];if(expected!==current.revision)return [];
   current={...current,...JSON.parse(o.body)};rev++;return [clone(current)];
  }
  if(q.startsWith('dev_agent_fixes'))return [clone(current)];
  return [];
 };
 const adapters={PROJECTS:async()=>({sra:'project'}),vercel:async path=>{vercelReads++;return path.includes('/deployments/')?{id:'dpl_a',readyState:options.readyState||'READY',target:'production',meta:{githubCommitSha:'sha'},...options.deployment}:{targets:{production:{id:options.productionId||'dpl_a'}}};}};
 const deps={'./supabase':{rest,getProfileById:async()=>({id:'owner',active:true})},'./rbac':{hasPermission:(_,permission)=>options.allowed!==false&&permission==='agents.run'},'./ai-connections':{},'./problems':{detect:async()=>{reads++;return {configurado:true,fontes:[{ok:true}],problemas:options.problem?[options.problem]:[],geradoEm:new Clock().toISOString(),...options.found};}},'./ai':{safeContext:x=>x},'./agent-policy':P,'./agent-intelligence':{},'./crm-specialists':{},'../github-status':{agentAdapters:adapters}};
 const module={exports:{}};vm.runInNewContext(fs.readFileSync(require.resolve('../api/_lib/agent-operations'),'utf8'),{module,require:name=>deps[name]||require(name),Date:Clock,Buffer,JSON});
 return {ops:module.exports,row:()=>clone(current),base:()=>clone(base),reads:()=>reads,vercelReads:()=>vercelReads,advance:ms=>{clock+=ms;}};
}
test('first READY observation collects fresh detector data immediately and keeps observation open',async()=>{
 const f=setup();await f.ops.verify(f.base(),{});assert.equal(f.reads(),1);assert.equal(f.row().state,'verifying');assert.ok(f.row().deployed_at);assert.equal(f.row().verification.samples[0].result,'not_observed');
 await f.ops.verify(f.row(),{});assert.equal(f.reads(),1); // bounded cadence
});
test('building deploy is tracked without claiming production is fixed',async()=>{
 const f=setup({readyState:'BUILDING'});await f.ops.verify(f.base(),{});assert.equal(f.reads(),0);assert.equal(f.row().state,'verifying');assert.match(f.row().notice,/continua acompanhando/);
});
test('old errors wait for observation, new errors reopen the pending diagnosis',async()=>{
 const old=setup({row:{deployed_at:'2026-10-19T16:00:00Z'},problem:{id:'bug:a',ultimaVez:'2026-10-19T15:00:00Z'}});await old.ops.verify(old.base(),{});assert.equal(old.row().state,'verifying');
 const fresh=setup({row:{deployed_at:'2026-10-19T16:00:00Z'},problem:{id:'bug:a',ultimaVez:'2026-10-19T16:50:00Z'}});await fresh.ops.verify(fresh.base(),{});assert.equal(fresh.row().state,'not_resolved');assert.equal(fresh.row().verification.result,'recurred');
 fresh.advance(300001);await fresh.ops.verifyAction({}, {id:fresh.row().id});assert.equal(fresh.reads(),2);
});
test('only expected production with healthy fresh sources and a full observation window can close',async()=>{
 const f=setup({row:{deployed_at:'2026-10-18T16:00:00Z'}});await f.ops.verify(f.base(),{});assert.equal(f.row().state,'resolved');
 for(const options of [{row:{repo:'console'},found:{fontes:[{ok:true}]}} ,{found:{fontes:[{ok:false}]}},{found:{geradoEm:'2026-10-18T15:00:00Z'}},{deployment:{target:'preview'}},{productionId:'dpl_other'},{deployment:{meta:{githubCommitSha:'other'}}}]){
  const f=setup({...options,row:{...options.row,deployed_at:'2026-10-18T16:00:00Z'}});await f.ops.verify(f.base(),{});assert.notEqual(f.row().state,'resolved');
 }
});
test('compare-and-swap prevents concurrent probes and scheduler follows cases without AI',async()=>{
 const f=setup();await Promise.all([f.ops.verify(f.base(),{}),f.ops.verify(f.base(),{})]);assert.equal(f.reads(),1);
 const scheduled=setup();const result=await scheduled.ops.followup();assert.equal(result.checked,1);assert.equal(scheduled.reads(),1);
 const disabled=setup({settings:{automatic:false}});assert.equal((await disabled.ops.followup()).enabled,false);assert.equal(disabled.vercelReads(),0);
 const denied=setup({allowed:false});await denied.ops.followup();assert.equal(denied.vercelReads(),0);
});
test('failed deployment stays actionable and does not run a blind redeployment',async()=>{
 const f=setup({readyState:'ERROR'});await f.ops.verify(f.base(),{});assert.equal(f.row().state,'failed');assert.equal(f.reads(),0);assert.match(f.row().notice,/continua pendente/);
});

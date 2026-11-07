'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {SPEC,R,shapeMatches}=require('../api/_lib/ecosystem-catalog');
function controller(fetcher){
 const module={exports:{}};
 const context={module,exports:module.exports,require:name=>{
  if(name==='./ecosystem-catalog')return require('../api/_lib/ecosystem-catalog');
  if(name==='./ecosystem-functional-qa')return{history:async()=>[],evidenceFor:()=>({moduleApproved:false,results:[]})};
  if(name==='./problems')return{SOURCES:[],sraFetch:fetcher};
  if(name==='./secrets')return{catalogStatus:async()=>[]};
  if(name==='./telemetry-freshness')return{telemetryFreshness:async()=>({sources:[{key:'jobs',label:'jobs',state:'recent',explanation:'Recent',lastAt:new Date().toISOString()}]})};
  if(name==='./supabase')return{rest:async()=>[{created_at:new Date().toISOString()}]};
  if(name==='./module-operations')return{getModuleOperations:async key=>key==='stores'?{providers:{firebase:{configured:false},play:{configured:false},apple:{configured:false},cloud:{configured:false}}}:{configured:true,providerOk:true}};
  throw Error(name);
 },console,Date,Number,Object,Array,Promise,Map,String};
 vm.runInNewContext(fs.readFileSync('api/_lib/ecosystem-modules.js','utf8'),context);return module.exports;
}
test('all 66 modules have specific intent and real read sources or provider controls',()=>{
 assert.equal(Object.keys(SPEC).length,66);
 assert.equal(new Set(Object.values(SPEC).map(s=>s.title)).size,66);
 for(const [id,spec] of Object.entries(SPEC)){assert.ok(spec.functions.length>=2,id);assert.ok(!spec.functions.includes('Correção automática'),id)}
});
test('HTTP 200 with wrong payload is a contract error, not a green connection',async()=>{
 const api=controller(async()=>({ok:true,status:200,data:{html:'login page'},ms:1}));
 const d=await api.inspectNode('fin-contas',{id:'qa',role:'viewer'});
 assert.equal(d.contractVerified,false);assert.equal(d.functionalVerified,false);
 assert.ok(d.checks.some(c=>c.state==='error'));
});
test('explicitly unavailable reconciliation cannot be certified by a successful GET',async()=>{
 const api=controller(async path=>({ok:true,status:200,data:path.includes('conciliacao')?{disponivel:false,itens:[]}:{itens:[]}}));
 const d=await api.inspectNode('fin-conciliacao',{id:'qa',role:'viewer'});
 assert.equal(d.contractVerified,false);assert.equal(d.checks.find(c=>c.id==='contract:reconciliation').state,'not_tested');
});
test('marketing access denial stays blocked, never bypasses password or impersonates the Admin',async()=>{
 const seen=[];const api=controller(async(path,init)=>{seen.push(init);return{ok:false,status:403,data:{}}});
 const d=await api.inspectNode('mkt-map',{id:'qa',role:'owner'});
 assert.equal(d,null);
 const report=await api.inspectNode('mkt-mapa',{id:'qa',role:'owner'});
 assert.equal(report.contractVerified,false);assert.equal(report.checks[0].state,'blocked');
 assert.ok(seen.every(i=>i.method==='GET'&&i.actor.role==='viewer'));
});
test('complete run covers all modules and deduplicates shared API sources',async()=>{
 const calls=new Map();const api=controller(async path=>{calls.set(path,(calls.get(path)||0)+1);return{ok:false,status:403,data:{}}});
 const report=await api.inspectAll({id:'qa',role:'viewer'},{year:2026});
 assert.equal(report.nodes.length,66);assert.equal(report.counts.total,66);assert.equal(report.counts.functional,0);
 assert.equal(report.counts.verified+report.counts.attention+report.counts.pending,66);
 assert.ok([...calls.values()].every(count=>count===1));
 assert.ok(report.nodes.every(n=>n.functionalVerified===false));
 assert.ok(!JSON.stringify(report).includes('secret_value'));
});
test('rules schema requires every real field and rejects absent/incorrect types',()=>{
 assert.equal(shapeMatches({regras:{}},'rules'),false);
 assert.equal(shapeMatches({checks:{database:false},ok:true},'ready'),false);
 assert.equal(shapeMatches({itens:[]},'array:itens'),true);
 for(const source of Object.values(R))assert.ok(source.path.startsWith('/api/'));
});

test('session boundary accepts only the expected unauthenticated rejection',async()=>{
 const rules={appExigeParcela:true,appExigeProcedimento:false,prazoLiberacaoDiasUteis:5,tetoMensalOperacional:100000,percentual12a24x:60,percentual36x:70,percentual48a72x:80};
 const api=controller(async path=>path==='/api/cliente/session'?{ok:false,status:401,data:{autenticado:false}}:
  {ok:true,status:200,data:path.includes('regras-operacionais')?{regras:rules}:{dispositivos:[]}});
 const report=await api.inspectNode('cliente-login',{id:'qa',role:'viewer'});
 assert.equal(report.contractVerified,true);assert.equal(report.functionalVerified,false);
 assert.equal(report.checks.find(c=>c.id==='contract:authBoundary').httpStatus,401);
});

test('eventos históricos não substituem nem bloqueiam a evidência periódica de saúde',()=>{
 const api=controller(async()=>({ok:false,status:403,data:{}}));
 const good={id:'freshness:infra',state:'responsive',level:'telemetry'};
 const event={id:'freshness:incidents',state:'historical',level:'telemetry'};
 assert.equal(api.contractEvidenceVerified([good,event]),true);
 assert.equal(api.contractEvidenceVerified([event]),false);
 assert.equal(api.contractEvidenceVerified([{...good,state:'stale'},event]),false);
 assert.equal(api.contractEvidenceVerified([{...good,level:'configuration'},event]),false);
});

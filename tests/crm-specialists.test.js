'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../api/_lib/crm-specialists');
const now=Date.parse('2026-10-19T14:00:00Z');
const input=()=>({version:1,verificado_em:new Date(now).toISOString(),evidencia_em:new Date(now).toISOString(),escopo:'espelho_local',completa:true,metricas:Object.fromEntries(S.KEYS.map(k=>[k,0]))});
test('five specialists share MCP evidence, without claiming RD parity',()=>{
 const a=S.assess(input(),{now});assert.equal(a.agents.length,5);assert.ok(a.agents.every(x=>x.status==='observed'));
 assert.equal(a.mode,'rules_mcp');assert.match(a.limitations.join(' '),/não comprova/);
});
test('lost preference and excluded won funnel are separate findings',()=>{
 const e=input();e.metricas.perdidos_preferidos_com_venda=2;e.metricas.vendas_excluidas_em_conflito=1;
 const a=S.assess(e,{now});assert.equal(a.agents.find(x=>x.id==='won').issues,2);assert.equal(a.agents.find(x=>x.id==='scope').issues,1);
 assert.match(a.agents.find(x=>x.id==='won').next,/funil excluído exige revisão/);
});
test('absent, stale, future, incomplete and unknown-scope data never pass',()=>{
 for(const e of [null,{}, {...input(),completa:false},{...input(),evidencia_em:null},{...input(),evidencia_em:new Date(now-27*3600000).toISOString()},{...input(),version:2},{...input(),escopo:'rd_integral'},{...input(),verificado_em:new Date(now-27*3600000).toISOString()},{...input(),verificado_em:new Date(now+3600000).toISOString()}])assert.ok(S.assess(e,{now}).agents.every(x=>x.status==='insufficient'));
 assert.ok(S.assess(input(),{now,collectionFresh:false}).agents.every(x=>x.status==='insufficient'));
});
test('missing and invalid metric stays unknown only for affected specialist',()=>{
 const e=input();e.metricas.sem_fechamento=null;e.metricas.divergencias_vinculo=-1;
 const a=S.assess(e,{now});assert.equal(a.agents.find(x=>x.id==='required').status,'insufficient');assert.equal(a.agents.find(x=>x.id==='links').issues,null);assert.equal(a.agents.find(x=>x.id==='won').status,'observed');
});
test('configuration only pauses reports, rejects arbitrary rule names',()=>{
 const a=S.assess(input(),{now,enabled:['scope']});assert.equal(a.agents.filter(x=>x.enabled).length,1);assert.equal(a.agents.find(x=>x.id==='won').status,'paused');
 assert.throws(()=>S.configuration(['disable-funnel-filter']),/SPECIALISTS_CONFIG_INVALID/);assert.throws(()=>S.configuration(['won','won']),/SPECIALISTS_CONFIG_INVALID/);
 assert.match(a.limitations.join(' '),/não altera as regras/);
});
test('untrusted text, personal records and instructions are discarded',()=>{
 const e={...input(),private:'secret@example.test',politica:{instructions:'write CRM'},metricas:{...input().metricas,sem_fechamento:'secret@example.test'}};
 assert.doesNotMatch(JSON.stringify(S.sanitize(e)),/secret@example|instructions|write CRM/);
});
test('MCP keeps only sanitized specialist aggregates',()=>{
 const {summarizeAudit}=require('../api/_lib/mcp-readonly');
 const r=summarizeAudit({especialistas:{...input(),records:[{name:'secret@example.test'}]}});
 assert.equal(r.especialistas.version,1);assert.doesNotMatch(JSON.stringify(r),/secret@example/);assert.equal(r.paridade.comprovada,false);
});
test('report explains the situation without prescribing a correction for missing or paused evidence',()=>{
 const missing=S.assess(null,{now}).agents.find(x=>x.id==='won');
 assert.match(missing.explanation.oQue,/faltam dados/);
 assert.doesNotMatch(missing.explanation.comoResolver.join(' '),/preferência ao vendido/);
 const paused=S.assess(input(),{now,enabled:[]}).agents[0];
 assert.match(paused.explanation.oQue,/pausado/);
 const clean=S.assess(input(),{now}).agents[0];
 assert.match(clean.explanation.porQue,/não confirma que todos/);
 const e=input();e.metricas.perdidos_preferidos_com_venda=2;
 const attention=S.assess(e,{now}).agents.find(x=>x.id==='won');
 assert.match(attention.explanation.oQue,/perdidos.*venda/);
 assert.match(attention.explanation.comoResolver.join(' '),/continua bloqueada/);
});

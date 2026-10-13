'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('QA manual usa GET autenticado e não efetua mutações',()=>{
 const api=read('api/infra-scan.js'),core=read('api/_lib/homologation-matrix.js');
 assert.match(api,/mode==='qa-matrix'/);
 assert.match(api,/requireSession\(req,res,'infrastructure\.view'\)/);
 assert.match(api,/if\(req\.method!=='GET'\)return methodNotAllowed/);
 assert.ok(!/\.insert\(|\.update\(|\.delete\(/.test(core));
 assert.ok(!/method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/.test(core));
});
test('QA distingue status de API de resultados E2E e exclui Admin',()=>{
 const core=read('api/_lib/homologation-matrix.js');
 for(const x of ['dev_database','collectors','vercel','client_auth','react_ready','crm','payments','webpush','stores','cloud','admin'])
  assert.ok(core.includes("'"+x+"'"),x);
 assert.match(core,/excluded/);
 assert.match(core,/Readiness não comprova fluxos/);
 assert.match(core,/observed significa apenas|Observed significa apenas/);
 assert.match(core,/mobile_google_play/);
});
test('login cliente não é marcado como suportado sem contrato de backend v1',()=>{
 const c=read('api/_lib/homologation-matrix.js');
 assert.match(c,/features\.body\.contractVersion===1/);
 assert.match(c,/dataNascimento\?\.status==='available'/);
 assert.match(c,/\?\?'sem resposta'/);
 const ui=read('assets/dev-console-ecosystem.js');
 assert.match(ui,/window.ecoUseNodeReport=/);
 assert.match(ui,/x.level==='contract'&&x.contractValid===true/);
});
test('UI QA mostra evidência, fonte, data e próximo passo, sem correção automática',()=>{
 const ui=read('assets/dev-console-homologation.js');
 const map=read('mapa-ecossistema.html');
 assert.match(ui,/qa-evidence/);
 assert.match(ui,/qa-provenance/);
 assert.match(ui,/qa-next/);
 assert.match(ui,/mode=ecosystem-run/);
 assert.match(map,/homologateAll/);
 assert.ok(!/integrations\.manage|applyAction|autoResolve/.test(ui));
});


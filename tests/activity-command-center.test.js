'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const page=fs.readFileSync(path.join(root,'atividade.html'),'utf8');
const js=fs.readFileSync(path.join(root,'assets/dev-console-atividade.js'),'utf8');
const css=fs.readFileSync(path.join(root,'assets/dev-console.css'),'utf8');
const motion=fs.readFileSync(path.join(root,'assets/dev-console-atividade-motion.js'),'utf8');

test('activity page preserves original operational mount IDs',()=>{
 const ids=['dcBanner','dcNow','dcTopStatus','atCards','atFalhas','atAlertas','atOk','atClientes','atPeriodo',
  'atDias','atBusca','atArea','refreshBtn','atFiltros','atAviso','atMotivos','atMotivosLista',
  'atProblemas','atSucessos','atProblemasN','atSucessosN'];
 for(const id of ids)assert.match(page,new RegExp('id="'+id+'"'),'missing '+id);
 for(const id of ['atHeroHeadline','atHeroSub','atHeroSignal','atPriority','atPriorityOpen','atPriorityTitle','atPriorityReason'])assert.match(page,new RegExp('id="'+id+'"'));
});

test('guided triage is read-only and evidence based',()=>{
 for(const marker of ['function triagem(it)','function relatorio(it,p)','dc-at-investigation-evidence',
  'dc-at-investigation-steps','Request ID','03 · Passo a passo seguro','function renderHero()']){
  assert.ok(js.includes(marker),'missing '+marker);
 }
 assert.match(js,/\/api\/admin\/monitoramento-jornada\?/);
 assert.match(js,/DC\.closeDrawer\(\);await load\(\)/);
 assert.match(js,/não comprova que a falha foi resolvida/);
 assert.ok(!js.includes("method:'POST'")&&!js.includes('method:"POST"'),'Activity must not introduce write operations');
});

test('operational filters and triage links preserve existing user actions',()=>{
 for(const marker of ["function passar","function passa","data-at=\"copia\"","data-at=\"atualizar\"","data-at=\"cliente\"","data-at=\"rid\"",
 "data-dias=\"1\"","data-dias=\"7\"","data-dias=\"30\""]){
  if(marker==="function passar")continue;
  assert.ok(js.includes(marker)||page.includes(marker),'missing '+marker);
 }
 for(const target of ['problemas.html','integracoes.html','infraestrutura.html','engenharia.html','sistema.html']){
  assert.ok(js.includes(target),'missing destination '+target);
 }
 assert.match(js,/aria-pressed/);
 assert.match(js,/if\(S\.tipo&&it\.resultado!==S\.tipo\)return false/);
});

test('cinematic UI respects preferences and does not weaken CSP',()=>{
 assert.match(css,/\.dc-activity-workspace/);
 assert.match(css,/\.dc-at-cinematic-hero/);
 assert.match(css,/\.dc-at-investigation-drawer/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(motion,/prefers-reduced-motion: reduce/);
 assert.match(motion,/Element\.prototype\.animate/);
 assert.match(page,/dev-console-atividade-motion\.js\?v=1/);
 assert.match(page,/dev-console-atividade\.js\?v=2/);
 assert.match(page,/dev-console\.css\?v=7/);
 assert.ok(!page.includes('cdn.jsdelivr.net'));
});

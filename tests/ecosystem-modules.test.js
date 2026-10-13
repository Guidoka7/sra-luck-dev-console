'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {REGISTRY,inspectNode}=require('../api/_lib/ecosystem-modules');
const html=read('mapa-ecossistema.html');
const raw=html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/);
const map=JSON.parse(raw[1]);
const ids=[],operational=[],aliases=[];
function walk(n){
 ids.push(n.id);
 if(n.targetId)aliases.push(n);
 else if(!n.viewOnly)operational.push(n.id);
 (n.children||[]).forEach(walk);
}
map.branches.forEach(walk);
test('TODOS os 66 nós do mapa aprovado têm contrato operacional próprio no servidor',()=>{
 assert.equal(operational.length,66);
 assert.deepEqual(Object.keys(REGISTRY).sort(),operational.slice().sort());
 assert.equal(new Set(ids).size,ids.length);
 for(const n of aliases)assert.ok(REGISTRY[n.targetId],n.id+' precisa apontar para contrato real');
});
test('todos os links dos inspectors são páginas existentes e internas',()=>{
 for(const spec of Object.values(REGISTRY)){
  assert.ok(spec.page?.endsWith('.html'),spec.id);
  assert.ok(fs.existsSync(path.join(root,spec.page)),spec.id+': '+spec.page);
 }
});
test('mapa distingue API testada (verde) de QA funcional pendente e não marca sem prova',()=>{
 const src=read('assets/dev-console-ecosystem.js');
 assert.match(src,/Conexão técnica validada · QA funcional pendente/);
 assert.match(src,/const sourceNodes=/);
 assert.match(src,/sourceStatus\(f\)/);
 assert.match(src,/s==='partial'/);
 assert.match(src,/confirmed\?'ok':'warn'/);
 assert.match(src,/window\.ecoUseMatrixReport=/);
 assert.match(src,/\[401,403,404,429\]/);
 assert.match(src,/openEcosystemDiagnostics/);
 assert.match(src,/openEcosystemOperations/);
 assert.match(read('assets/dev-console-homologation.js'),/window\.ecoUseMatrixReport\?\.\(r\.data\)/);
 assert.match(html,/Conexão técnica testada/);
});
test('catálogo só permite GET a endpoints previamente allowlist, sem segredos nem dados de clientes',()=>{
 const c=read('api/_lib/ecosystem-modules.js');
 assert.match(c,/method:'GET'/);
 assert.match(c,/const PROBES=new Map\(SOURCES/);
 assert.match(c,/actor:\{id:actor\.id,role:'viewer'\}/);
 assert.ok(!/\.insert\(|\.update\(|\.delete\(/.test(c));
 assert.ok(!/method:\s*['"](?:POST|PATCH|PUT|DELETE)['"]/.test(c));
 assert.match(c,/Nenhum teste inventado/);
});
test('o novo escopo inclui Admin e Marketing, sem afirmar sucesso na ausência de conexão',async()=>{
 for(const id of ['admin','mkt-roi']){
  const a=await inspectNode(id,{id:'test',role:'viewer'});
  assert.notEqual(a.state,'excluded');assert.equal(a.functionalVerified,false);
  assert.equal(a.readOnly,true);assert.ok(a.links.every(x=>!x.href.includes('http')));
 }
});
test('módulos sem fonte não são homologados nem ganham correção automática',async()=>{
 for(const id of ['sec-rls','fin-campanhas','bi-reunioes','int-meta']){
  const d=await inspectNode(id,{id:'test',role:'viewer'});
  assert.equal(d.contractVerified,false,id);assert.equal(d.functionalVerified,false,id);
  assert.ok(d.checks.some(x=>x.state!=='responsive'),id);
 }
});
test('API requer infraestrutura.view e rejeita IDs desconhecidos',()=>{
 const src=read('api/infra-scan.js');
 assert.match(src,/mode==='ecosystem-node'/);
 assert.match(src,/requireSession\(req,res,'infrastructure\.view'\)/);
 assert.match(src,/if\(req\.method!=='GET'\)return methodNotAllowed/);
 assert.match(src,/Módulo não reconhecido/);
});
test('inspector usa somente reteste específico e nunca correção automática',()=>{
 const src=read('assets/dev-console-ecosystem-diagnostics.js');
 assert.match(src,/Reconsultar evidências/);
 assert.match(src,/DC\.api\(api\+encodeURIComponent\(id\)/);
 assert.match(src,/DC\.api\('\/api\/problemas',\{method:'POST',body:\{teste:report\.testAction\.id\}/);
 assert.ok(!src.includes('autoResolve'));
 assert.ok(!src.includes('action:save'));
 assert.ok(!src.includes('setInterval'));
 assert.match(src,/state==='observed'|s\.css|labels|status\[/);
});

test('clique no nó pai expande/recolhe, folha abre drawer e inspector preserva acesso ao pai',()=>{
 const h=read('mapa-ecossistema.html'),js=read('assets/dev-console-ecosystem.js');
 assert.match(h,/data-expander/);
 assert.match(h,/aria-expanded/);
 assert.match(h,/if\(n\.children\?\.length\)\{expanded\.has\(id\)/);
 assert.match(h,/window\.openEcosystemNode\?\.\(n\.targetId\|\|id,id\)/);
 assert.match(h,/if\(e\.key==='Enter'\|\|e\.key===' '\)/);
 assert.match(js,/\$\('inspectNode'\)\.onclick=\(\)=>window\.openEcosystemNode\(selectedHealth\)/);
 assert.match(h,/Conexão técnica testada/);
});


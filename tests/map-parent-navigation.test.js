'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'mapa-ecossistema.html'),'utf8');
const src=html.match(/const activate=e=>\{([\s\S]*?)\n \};\s*g\.addEventListener\('click',activate\)/);
assert.ok(src,'A função de clique do nó deve existir no HTML');
const map=JSON.parse(html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/)[1]);

function harness(node){
 const calls={select:[],draw:0,fit:[],drawer:[],stops:0,focus:[],exit:0};
 const expanded=new Set();
 const ctx={
  n:node,id:node.id,expanded,isTop:map.branches.includes(node),focusedAxis:null,
  enterAxis(id){calls.focus.push(id);ctx.focusedAxis=id;expanded.add(id)},
  exitAxis(){calls.exit++;ctx.focusedAxis=null;expanded.clear()},
  select:id=>calls.select.push(id),
  draw:()=>{calls.draw++},
  fit:ms=>calls.fit.push(ms),
  window:{openEcosystemNode:(id,viewId)=>calls.drawer.push({id,viewId}),EcoTreeMotion:{reveal(){}}}
 };
 const activate=vm.runInNewContext('(e=>{'+src[1]+'\n})',ctx);
 const click=target=>activate({target,stopPropagation:()=>calls.stops++});
 return{calls,expanded,click,activate};
}

test('um toque em cada eixo entra em foco sem abrir drawer; outro retorna ao mapa completo',()=>{
 assert.equal(map.branches.length,11);
 for(const node of map.branches){
  assert.ok(node.children.length>=2,node.id);
  const h=harness(node);
  h.click({closest:()=>null});
  assert.deepEqual(h.calls.focus,[node.id]);
  assert.ok(h.expanded.has(node.id),'eixo deve ser expandido no foco');
  assert.deepEqual(h.calls.drawer,[],node.id);
  h.click({closest:()=>null});
  assert.equal(h.calls.exit,1);
  assert.equal(h.expanded.has(node.id),false);
  assert.deepEqual(h.calls.drawer,[]);
 }
});

test('toque em +/- entra/sai do foco de App da Cliente',()=>{
 const h=harness(map.branches[0]);
 const target={closest:selector=>selector==='[data-expander="1"]'?{}:null};
 h.click(target);assert.deepEqual(h.calls.focus,['cliente']);
 h.click(target);assert.equal(h.calls.exit,1);
 assert.deepEqual(h.calls.drawer,[]);
});

test('folhas finais abrem o inspector do módulo real e não iniciam expansão',()=>{
 const leaves=[];
 const visit=n=>{if(!n.children?.length)leaves.push(n);else n.children.forEach(visit)};
 map.branches.forEach(visit);
 for(const leaf of leaves){
  const h=harness(leaf);
  h.click({closest:()=>null});
  assert.deepEqual(h.calls.drawer,[{id:leaf.targetId||leaf.id,viewId:leaf.id}],leaf.id);
  assert.equal(h.expanded.size,0,leaf.id);
  assert.deepEqual(h.calls.fit,[],leaf.id);
 }
});
test('PWA, Android, iOS, Web Push e Firebase expandem os respectivos módulos',()=>{
 const app=map.branches.find(x=>x.id==='cliente');
 const not=map.branches.find(x=>x.id==='notificacoes');
 const platforms=app.children.find(x=>x.id==='nav-app-platforms');
 const shared=app.children.find(x=>x.id==='nav-app-core');
 assert.deepEqual(platforms.children.map(x=>x.id),['nav-pwa','nav-android','nav-ios']);
 assert.deepEqual(shared.children.map(x=>x.id),['nav-app-rules','nav-app-processes','nav-app-settings']);
 assert.deepEqual(not.children.map(x=>x.id),['nav-webpush','nav-firebase']);
 for(const group of [...app.children,...platforms.children,...shared.children,...not.children]){
  const h=harness(group);
  h.click({closest:()=>null});
  assert.equal(h.expanded.has(group.id),true);
  assert.deepEqual(h.calls.drawer,[]);
 }
});

test('teclado usa a mesma ação e drawers dos pais continuam acessíveis no inspector',()=>{
 const h=harness(map.branches[8]);
 h.activate({key:'Enter',stopPropagation:()=>{}});
 assert.ok(h.expanded.has(map.branches[8].id));
 assert.match(html,/g\.addEventListener\('keydown',e=>\{if\(e\.key==='Enter'\|\|e\.key===' '\)/);
 assert.match(html,/'aria-expanded':String\(expanded\.has\(id\)\)/);
 const mapController=fs.readFileSync(path.join(root,'assets/dev-console-ecosystem.js'),'utf8');
 assert.match(mapController,/\$\('inspectNode'\)\.onclick=\(\)=>window\.openEcosystemNode\(selectedHealth\)/);
});

test('App da Cliente cria rotas opostas em foco e mantém botão de retorno',()=>{
 assert.match(html,/focusedAxis/);
 assert.match(html,/function enterAxis\(id\)/);
 assert.match(html,/function exitAxis\(\)/);
 assert.match(html,/layoutBranch\(platforms,-345,0,-1\)/);
 assert.match(html,/layoutBranch\(core,345,0,1\)/);
 assert.match(html,/id="exit-focus"/);
 assert.match(html,/id="focus-label"/);
 assert.match(html,/data-app-lane/);
});

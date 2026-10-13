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
 const calls={select:[],draw:0,fit:[],drawer:[],stops:0};
 const expanded=new Set();
 const ctx={
  n:node,id:node.id,expanded,
  select:id=>calls.select.push(id),
  draw:()=>{calls.draw++},
  fit:ms=>calls.fit.push(ms),
  window:{openEcosystemNode:(id,viewId)=>calls.drawer.push({id,viewId}),EcoTreeMotion:{reveal(){}}}
 };
 const activate=vm.runInNewContext('(e=>{'+src[1]+'\n})',ctx);
 const click=target=>activate({target,stopPropagation:()=>calls.stops++});
 return{calls,expanded,click,activate};
}

test('um toque em cada um dos 11 eixos expande seus filhos, sem abrir drawer',()=>{
 assert.equal(map.branches.length,11);
 for(const node of map.branches){
  assert.ok(node.children.length>=2,node.id);
  const h=harness(node);
  h.click({closest:()=>null});
  assert.ok(h.expanded.has(node.id),node.id+' deve expandir ao tocar no corpo');
  assert.deepEqual(h.calls.drawer,[],node.id+' não deve abrir drawer automaticamente');
  assert.deepEqual(h.calls.select,[node.id]);
  assert.equal(h.calls.fit.length,1);
  assert.ok(h.calls.draw>0);
  h.click({closest:()=>null});
  assert.equal(h.expanded.has(node.id),false,node.id+' deve recolher no segundo toque');
  assert.deepEqual(h.calls.drawer,[]);
 }
});

test('toque em +/- também expande e recolhe, igual ao corpo do módulo',()=>{
 const h=harness(map.branches[0]);
 const target={closest:selector=>selector==='[data-expander="1"]'?{}:null};
 h.click(target);
 assert.equal(h.expanded.has('cliente'),true);
 h.click(target);
 assert.equal(h.expanded.has('cliente'),false);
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
 assert.deepEqual(app.children.map(x=>x.id),['nav-pwa','nav-android','nav-ios']);
 assert.deepEqual(not.children.map(x=>x.id),['nav-webpush','nav-firebase']);
 for(const group of [...app.children,...not.children]){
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

'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {assess}=require('../assets/dev-console-ecosystem-availability');
const read=path=>fs.readFileSync(path,'utf8');
const html=read('mapa-ecossistema.html');
const map=JSON.parse(html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/)[1]);
const byId={};
function walk(n){byId[n.id]=n;(n.children||[]).forEach(walk)}
map.branches.forEach(walk);
const s=(id,check)=>assess(byId[id],byId[byId[id].targetId]||byId[id],check);

test('Conta Azul, Financeiro CA e Agenda Google ficam discretos enquanto sem ativação comprovada',()=>{
 for(const id of ['int-ca','fin-ca','int-google']){
  const value=s(id);
  assert.equal(value.state,'pending',id);
  assert.equal(value.label,'Pendente de ativação',id);
 }
});
test('funções planejadas ficam discretas, mas validar e sem evidência NÃO viram não implementado',()=>{
 for(const id of ['int-meta','mkt-roi','mkt-funil','fin-campanhas'])
  assert.equal(s(id).state,'pending',id);
 for(const id of ['int-rd','int-gemini','infra-vercel','mkt-forecast','admin-clientes'])
  assert.equal(s(id).state,'normal',id);
});
test('diagnóstico específico recupera destaque visual sem transformar saúde em verde',()=>{
 const x={state:'responsive',level:'provider-specific'};
 for(const id of ['int-ca','fin-ca','int-google'])assert.equal(s(id,x).state,'normal');
 assert.equal(s('int-ca',{state:'responsive',level:'configuration'}).state,'pending');
 assert.equal(s('int-ca',{state:'not_configured',level:'provider-specific'}).state,'pending');
 assert.equal(s('int-rd',{state:'missing',level:'provider-specific'}).state,'pending');
});
test('atalhos herdam condição do contrato real',()=>{
 const a=byId['nav-mobile-mob-android'];
 assert.equal(a.targetId,'mob-android');
 assert.equal(assess(a,byId[a.targetId]).state,s('mob-android').state);
});
test('sinalizadores funcionam sem bloquear cliques e sem sobrescrever cores de saúde',()=>{
 const controller=read('assets/dev-console-ecosystem.js');
 const links=read('assets/dev-console-ecosystem-links.js');
 const css=read('assets/dev-console-ecosystem.css');
 assert.match(html,/dev-console-ecosystem-availability\.js/);
 assert.match(html,/id="implementation-evidence"/);
 assert.match(controller,/g\.dataset\.implementation=implementation\.state/);
 assert.match(controller,/captureProviderReadiness\(id,report\)/);
 assert.match(links,/group\.dataset\.implementation=/);
 assert.match(css,/data-implementation="pending"/);
 assert.match(css,/not\(\[data-health="bad"\]\)/);
 assert.match(css,/focus-visible/);
 assert.match(html,/window\.openEcosystemNode\?\.\(n\.targetId\|\|id,id\)/);
});

test('itens com QA manual pendente ficam discretos, sem tornar erro invisível',()=>{
 for(const id of ['nav-app-payment-visibility','nav-app-pin','nav-app-uf','nav-pwa-worker','nav-ios-faceid']){
  assert.equal(s(id).state,'pending',id);
 }
 assert.equal(s('nav-android-fcm').state,'normal','diagnóstico técnico por provedor não é um QA manual fictício');
});

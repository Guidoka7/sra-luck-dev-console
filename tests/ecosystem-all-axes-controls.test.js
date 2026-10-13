'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {parseHTML}=require('linkedom');
const {SPEC,settings}=require('../api/_lib/ecosystem-catalog');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('mapa-ecossistema.html');
const map=JSON.parse(html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/)[1]);
const byId={},parents={};
function walk(n,parent){byId[n.id]=n;parents[n.id]=parent;for(const c of n.children||[])walk(c,n.id)}
map.branches.forEach(n=>walk(n,null));
function mount(){
 const {document,window}=parseHTML('<html><body><div id="root"></div></body></html>');
 const module={exports:{}};
 vm.runInNewContext(read('assets/dev-console-ecosystem-axis-controls.js'),
  {window,module,document,byId,parents,DC:{currentUser:{role:'viewer'}}});
 return{api:module.exports,document,window};
}
test('todos os outros dez eixos possuem perfil individual e destinos reais',()=>{
 const {api}=mount();
 const names=['admin','financeiro','console','infra','integracoes','marketing','notificacoes','mobile','seguranca','roadmap'];
 assert.deepEqual(Object.keys(api.profile).sort(),names.sort());
 assert.equal(api.profile.cliente,undefined);
 for(const [domain,profile] of Object.entries(api.profile)){
  assert.ok(profile.title&&profile.intro&&profile.warning,domain);
  assert.ok(profile.sections.length>=3,domain);
  for(const [title,id] of profile.sections){
   assert.ok(title&&SPEC[id],domain+' uses unregistered '+id);
  }
  for(const id of profile.configs){
   assert.ok(SPEC[id]?.configuration||SPEC[id]?.editor,domain+' config not backed by a real server contract: '+id);
  }
 }
});
test('os caminhos notificações WebPush Firebase reusam IDs server allowlist',()=>{
 const {api}=mount();
 assert.equal(api.canonical('notificacoes'),'cliente-notificacoes');
 assert.equal(api.canonical('nav-webpush'),'cliente-notificacoes');
 assert.equal(api.canonical('nav-firebase'),'mob-push');
 assert.ok(SPEC[api.canonical('nav-firebase')]);
});
test('configuração de notificações usa endpoint React GET/PATCH tipado, com permissão efetiva',()=>{
 const spec=settings.notifications;
 assert.equal(spec.read,'/api/admin/notificacoes/automacao');
 assert.equal(spec.path,spec.read);
 assert.equal(spec.method,'PATCH');
 assert.equal(spec.container,'config');
 assert.equal(spec.permission,'notifications.manage');
 assert.deepEqual(spec.fields.map(x=>x.key),['atraso_habilitado','frequencia_atraso_horas','max_tentativas','atraso_recorrente_intervalo_dias']);
 assert.equal(SPEC['cliente-notificacoes'].configuration,spec);
 assert.equal(SPEC['fin-campanhas'].configuration,spec);
 for(const f of spec.fields.filter(x=>x.type==='number'))assert.equal(f.step,1);
 assert.match(spec.warning,/envios/);
});
test('QA nunca habilita edição por estado visual nem automatiza disparos',()=>{
 const source=read('assets/dev-console-ecosystem-axis-controls.js');
 const controller=read('assets/dev-console-ecosystem.js');
 const settingsUi=read('assets/dev-console-ecosystem-settings.js');
 const server=read('api/_lib/ecosystem-functional-qa.js');
 assert.match(source,/mode=ecosystem-node/);
 assert.match(source,/mode=ecosystem-qa-run/);
 assert.match(source,/window\.confirm/);
 assert.match(source,/authorized\(scenario.permission\)/);
 assert.match(source,/EcoModuleSettings\?\.render/);
 assert.match(controller,/EcoAxisControls\?\.open/);
 assert.match(settingsUi,/ATIVAR AVISOS/);
 assert.match(server,/f.step!==1\|\|Number.isInteger\(v\)/);
 assert.ok(!source.includes('localStorage'));
 assert.ok(!source.includes('faker.'));
 assert.ok(!source.includes('enviar_agora_todas'));
});
test('árvore e cabeamento permanecem com 66 contratos operacionais',()=>{
 const ids=[],real=[],aliases=[];
 function visit(n){ids.push(n.id);if(n.targetId)aliases.push(n);else if(!n.viewOnly)real.push(n.id);for(const c of n.children||[])visit(c)}
 map.branches.forEach(visit);
 assert.equal(map.branches.length,11);
 assert.equal(real.length,66);
 assert.deepEqual(Object.keys(SPEC).sort(),real.sort());
 assert.equal(new Set(ids).size,ids.length);
 for(const n of aliases)assert.ok(SPEC[n.targetId],n.id);
 assert.match(html,/dev-console-ecosystem-axis-controls\.js/);
 assert.match(html,/dev-console-app-deep\.js/);
});

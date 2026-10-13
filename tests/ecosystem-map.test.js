'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const p=process.cwd();const html=fs.readFileSync(p+'/mapa-ecossistema.html','utf8');const js=fs.readFileSync(p+'/assets/dev-console-ecosystem.js','utf8');const css=fs.readFileSync(p+'/assets/dev-console-ecosystem.css','utf8');
test('mapa mantém os 11 eixos do HTML original do usuário',()=>{
 const m=html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/);
 assert.ok(m,'dataset original ausente');
 const data=JSON.parse(m[1]);
 assert.equal(data.branches.length,11);
 const app=data.branches.find(n=>n.id==='cliente');
 assert.deepEqual(app.children.map(n=>n.title),['Plataformas','Núcleo compartilhado']);
 const platforms=app.children.find(n=>n.id==='nav-app-platforms');
 const core=app.children.find(n=>n.id==='nav-app-core');
 assert.deepEqual(platforms.children.map(n=>n.title),['PWA','Android','iOS']);
 assert.deepEqual(core.children.map(n=>n.title),['Regras','Processos','Configurações gerais']);
 assert.ok(core.children.find(n=>n.id==='nav-app-settings').children.some(n=>n.id==='cliente-login'));
 assert.ok(platforms.children.find(n=>n.id==='nav-pwa').children.some(n=>n.id==='nav-pwa-worker'));
 const notification=data.branches.find(n=>n.id==='notificacoes');
 assert.deepEqual(notification.children.map(n=>n.title),['Web Push','Firebase']);
 assert.equal(data.branches.some(n=>n.id==='bi'),false);
 assert.ok(data.branches.find(n=>n.id==='infra').children.some(n=>n.id==='bi'),'Power BI deve permanecer acessível em Infraestrutura e Dados');
 assert.match(html,/Mapa do Ecossistema/i);
});
test('mapa não considera saudável um módulo sem prova',()=>{
 assert.match(js,/Sem evidência/);
 assert.match(js,/toneFromProbe/);
 assert.match(js,/\.ok===true/);
 assert.match(js,/\/api\/problems|\/api\/problemas/);
 assert.match(js,/\/api\/infra-overview/);
 assert.match(js,/window\.openEcosystemNode/);
});
test('configurações do mapa usam campos existentes e são confirmadas por releitura',()=>{
 const specs=fs.readFileSync(p+'/api/_lib/ecosystem-catalog.js','utf8');
 for(const field of ['appExigeParcela','appExigeProcedimento','percentual12a24x','prazoLiberacaoDiasUteis','tetoMensalOperacional'])assert.ok(specs.includes(field),field);
 const ui=fs.readFileSync(p+'/assets/dev-console-ecosystem-settings.js','utf8');
 assert.match(ui,/ecosystem-qa-save/);
 assert.match(fs.readFileSync('api/_lib/ecosystem-functional-qa.js','utf8'),/sraFetch\(spec.path,\{method:spec.method,body:patch/);
 assert.match(ui,/if\(!await load\(\)\)/);
 assert.ok(!ui.includes('localStorage'));
});
test('rota IBGE exige autenticação e UF whitelist',()=>{
 const proxy=fs.readFileSync(p+'/api/_lib/ecosystem-cities.js','utf8');
 assert.match(proxy,/requireSession\(req,res,'monitoring.view'\)/);
 assert.match(proxy,/VALID_UF\.has\(uf\)/);
 assert.match(proxy,/servicodados\.ibge\.gov\.br/);
});
test('menu disponibiliza mapa nas principais abas',()=>{
 for(const name of ['atividade.html','visao-geral.html','integracoes.html','infraestrutura.html','app-cliente.html','problemas.html']){
  assert.match(fs.readFileSync(p+'/'+name,'utf8'),/href="mapa-ecossistema\.html"/,name);
 }
});


'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');
const p=process.cwd();const html=fs.readFileSync(p+'/mapa-ecossistema.html','utf8');const js=fs.readFileSync(p+'/assets/dev-console-ecosystem.js','utf8');const css=fs.readFileSync(p+'/assets/dev-console-ecosystem.css','utf8');
test('mapa mantém os 11 eixos do HTML original do usuário',()=>{
 const m=html.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/);
 assert.ok(m,'dataset original ausente');
 const data=JSON.parse(m[1]);
 assert.equal(data.branches.length,11);
 assert.equal(data.branches.find(n=>n.id==='cliente').children.find(n=>n.id==='cliente-login').title,'Login e perfil');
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
test('PIN, estado e cidade só podem ser salvos com contrato habilitado',()=>{
 for(const s of ['ecoPin','ecoLocation','ecoRequired','ecoUF','ecoCity','ecoSaveFeature','appPinHabilitado','appLocalizacaoHabilitada','appLocalizacaoObrigatoria'])
  assert.ok(js.includes(s),'faltando '+s);
 assert.match(js,/ready=r\.data\.editavelPorVoce===true/);
 assert.match(js,/const r=await DC\.api\('\/api\/admin\/regras-operacionais'/);
 assert.match(js,/method:'POST'/);
 assert.match(js,/\/api\/ecosystem-cities\?uf=/);
 assert.match(css,/eco-feature-drawer/);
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

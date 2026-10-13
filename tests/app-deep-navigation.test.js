'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const mapHtml=fs.readFileSync('mapa-ecossistema.html','utf8');
const map=JSON.parse(mapHtml.match(/<script type="application\/json" id="map-data">([\s\S]*?)<\/script>/)[1]);
const find=(id)=>{
 let node=null;const visit=n=>{if(n.id===id)node=n;for(const child of n.children||[])visit(child)};
 map.branches.forEach(visit);return node;
};
test('App da Cliente possui duas rotas separadas, cada plataforma com funções nativas distintas',()=>{
 const client=find('cliente');
 assert.deepEqual(client.children.map(x=>x.id),['nav-app-platforms','nav-app-core']);
 assert.deepEqual(find('nav-app-platforms').children.map(x=>x.id),['nav-pwa','nav-android','nav-ios']);
 assert.deepEqual(find('nav-app-core').children.map(x=>x.id),['nav-app-rules','nav-app-processes','nav-app-settings']);
 assert.ok(find('nav-pwa').children.some(x=>x.id==='nav-pwa-worker'));
 assert.ok(find('nav-android').children.some(x=>x.id==='nav-android-fcm'));
 assert.ok(find('nav-ios').children.some(x=>x.id==='nav-ios-testflight'));
 assert.ok(find('nav-ios').children.some(x=>x.id==='nav-ios-faceid'));
 assert.equal(find('nav-pwa').children.some(x=>x.id==='cliente-contrato'),false,'contratos são compartilhados');
});
test('comprovantes, parcelas, login, liberação e cadastro estão apenas no núcleo compartilhado',()=>{
 const core=find('nav-app-core');
 const ids=[];const visit=n=>{ids.push(n.id);for(const x of n.children||[])visit(x)};visit(core);
 for(const id of ['cliente-login','cliente-contrato','cliente-jornada','cliente-liberacao','cliente-notificacoes',
  'nav-app-receipts','nav-app-payments','nav-app-payment-visibility','nav-app-uf','nav-app-pin'])
  assert.ok(ids.includes(id),id);
});
test('sem controles fictícios: pagamento, PIN e UF indicam QA específico e não possuem toggle',()=>{
 for(const id of ['nav-app-payment-visibility','nav-app-pin','nav-app-uf','nav-pwa-worker']){
  const n=find(id);
  assert.equal(n.qaManual,true,id);assert.equal(n.viewOnly,true,id);
 }
 const src=fs.readFileSync('assets/dev-console-app-deep.js','utf8');
 assert.match(src,/Não existe controle editável específico confirmado/);
 assert.match(src,/ecoReportNodeEvidence/);
 assert.match(src,/EcoModuleSettings\?\.render/);
 assert.match(src,/configuration/);
 assert.match(src,/await DC\.guard\(\)/);
 assert.ok(!/localStorage|Math\.random\(|faker\./i.test(src));
});
test('regras editáveis só usam campos já publicados e leitura do servidor',()=>{
 const rules=fs.readFileSync('api/_lib/ecosystem-catalog.js','utf8');
 const ui=fs.readFileSync('assets/dev-console-ecosystem-settings.js','utf8');
 for(const field of ['appExigeParcela','appExigeProcedimento','percentual12a24x','prazoLiberacaoDiasUteis','tetoMensalOperacional'])
  assert.ok(rules.includes(field),field);
 assert.match(ui,/ecosystem-qa-save/);
 const deep=fs.readFileSync('assets/dev-console-app-deep.js','utf8');
 for(const id of ['cliente-login','cliente-liberacao','admin-agenda'])assert.ok(deep.includes(id));
});
test('módulos mobile renderizam somente provedores relevantes e não enviam push em teste',()=>{
 const ui=fs.readFileSync('assets/dev-console-mobile-ops.js','utf8');
 const controller=fs.readFileSync('assets/dev-console-module-ops.js','utf8');
 assert.match(ui,/'mob-android':\['play','firebase','cloud'\]/);
 assert.match(ui,/'mob-ios':\['apple','firebase'\]/);
 assert.match(ui,/if\(allow\.includes\('firebase'\)\)fcmPanel\(root\)/);
 assert.match(ui,/validate_only/);
 assert.match(controller,/window\.renderMobileOps\(result,root,contextNode,embedded\)/);
});

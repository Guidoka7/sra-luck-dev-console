'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {SPEC}=require('../api/_lib/ecosystem-catalog');
const source=()=>fs.readFileSync('api/_lib/ecosystem-modules.js','utf8');
function reads(id){return SPEC[id].reads.map(x=>({id:x.id,path:x.path}))}
test('marketing usa apenas GET de fontes reais conhecidas para evidência complementar',()=>{
 const root=reads('marketing').map(x=>x.id);
 assert.ok(root.includes('rdOptions'));
 assert.ok(root.includes('forecast'));
 const forecast=reads('mkt-forecast').map(x=>x.id);
 assert.ok(forecast.includes('marketingAnnual'),'a rota futura não pode desaparecer silenciosamente');
 assert.ok(forecast.includes('forecast'),'a previsão de elegibilidade tem fonte existente');
 assert.ok(forecast.includes('summary'),'resumo financeiro é fonte independente');
 const attribution=reads('mkt-atribuicao').map(x=>x.id);
 assert.ok(attribution.includes('rdOptions'));
 assert.ok(attribution.includes('rdImports'));
 assert.ok(attribution.includes('marketingSales'),'não afirmar atribuição homologada sem contrato dedicado');
});
test('mapa territorial continua bloqueado até ter a verdadeira localização e modalidade da venda',()=>{
 const items=reads('mkt-mapa');
 assert.deepEqual(items.map(x=>x.id),['marketingMap']);
 assert.match(items[0].path,/^\/api\/admin\/marketing\/vendas-mapa/);
 assert.ok(!items.some(x=>x.id==='clients'||x.id==='rdOptions'));
});
test('API distingue rota 404 de token e resposta inconsistente, sem autocertificar QA',()=>{
 const src=source();
 assert.match(src,/state==='missing'\?'Rota ausente no backend consultado/);
 assert.match(src,/state==='not_configured'\?'Conector M2M não configurado/);
 assert.match(src,/r\.status===404\?'missing'/);
 assert.match(src,/functionalVerified:false|functionalVerified\s*=\s*false|functionalVerified\s*:\s*false/);
});
test('fontes conhecidas nunca habilitam o mapa de calor ou orçamento sem origem auditada',()=>{
 const forecast=reads('mkt-forecast');
 assert.ok(forecast.every(x=>x.path.startsWith('/api/')));
 const heat=reads('mkt-mapa');
 assert.ok(heat.every(x=>!x.path.includes('/api/admin/clientes')));
 const roi=reads('mkt-roi');
 assert.ok(roi.some(x=>x.id==='marketingSales'));
 assert.ok(roi.some(x=>x.id==='providers'));
});

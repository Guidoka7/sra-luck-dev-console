'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');const src=p=>fs.readFileSync(path.join(root,p),'utf8');
const cloud=require('../api/_lib/mobile-cloud-control.js');
test('Cloud Build exige confirmação literal antes de consultar qualquer token',async()=>{
 const r=await cloud.control('enable','');
 assert.equal(r.ok,false);assert.equal(r.status,400);
 const x=await cloud.control('run','QUALQUER COISA');
 assert.equal(x.ok,false);
});
test('somente IDs do cofre podem definir o trigger e branch autorizados',()=>{
 const code=src('api/_lib/mobile-cloud-control.js');
 assert.match(code,/MOBILE_GCLOUD_TRIGGER_ID/);
 assert.match(code,/MOBILE_GCLOUD_BUILD_BRANCH/);
 assert.match(code,/triggerId:c\.id/);
 assert.match(code,/source:\{branchName:c\.branch\}/);
 assert.match(code,/updateMask=disabled/);
 assert.match(code,/request\(c,'GET',url\(c\)\)/);
 assert.match(code,/!s\.autoEvent/);
});
test('as operações exigem releases.manage, mesma origem e registram auditoria sem segredo',()=>{
 const api=src('api/infra-scan.js');
 assert.match(api,/mode==='mobile-cloud-control'/);
 assert.match(api,/requireSession\(req,res,'releases\.manage'\)/);
 assert.match(api,/sameOrigin\(req\)/);
 assert.match(api,/mobile\.cloudbuild\./);
 assert.ok(!api.includes('accessTokenCache'));
});
test('interface distingue build automático Cloud de publicação nas lojas',()=>{
 const ui=src('assets/dev-console-mobile-ops.js');
 assert.match(ui,/ATIVAR AUTOMATICO/);
 assert.match(ui,/PAUSAR AUTOMATICO/);
 assert.match(ui,/EXECUTAR BUILD/);
 assert.match(ui,/atualização das lojas exige pipelines/);
});

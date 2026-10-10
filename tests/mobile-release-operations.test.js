'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const load=p=>fs.readFileSync(path.join(root,p),'utf8');
const providers=require('../api/_lib/mobile-providers.js');

test('Firebase no React não é confundido com credencial de envio do Dev',async()=>{
 const p=await providers.mobileStatus();
 assert.equal(p.module,'stores');
 assert.ok(p.providers.firebase);
 assert.ok(p.providers.play);
 assert.ok(p.providers.apple);
 assert.ok(p.providers.cloud);
 assert.equal(p.releasePolicy.automaticPublishing,false);
 assert.equal(p.releasePolicy.ios,'not_implemented');
});
test('conta de serviço inválida é rejeitada sem conexão',()=>{
 assert.equal(providers.parseAccount(null),null);
 assert.equal(providers.parseAccount('{}'),null);
 assert.equal(providers.parseAccount('{json-invalido'),null);
});
test('FCM é somente validate_only e nunca envia push no teste',()=>{
 const code=load('api/_lib/mobile-providers.js');
 assert.match(code,/validate_only:true/);
 assert.match(code,/sent:false/);
 assert.match(code,/firebase\.messaging/);
 assert.match(code,/firebase\.messaging/);
 assert.ok(!code.includes('console.log(deviceToken)'));
});
test('cofre suporta Firebase, Play, Apple e Google Cloud com isolamento',()=>{
 const code=load('api/_lib/secrets.js');
 for(const name of ['mobile_firebase','mobile_google_play','mobile_app_store','mobile_google_cloud',
 'MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON','MOBILE_PLAY_SERVICE_ACCOUNT_JSON',
 'MOBILE_APPLE_PRIVATE_KEY','MOBILE_GCLOUD_SERVICE_ACCOUNT_JSON'])assert.ok(code.includes(name),name);
 assert.ok(code.includes("saveSecret"));
 assert.ok(code.includes("catalogStatus"));
});
test('backend exige sessão e CSRF para dry-run e não registra token QA',()=>{
 const backend=load('api/infra-scan.js');
 assert.match(backend,/mode==='mobile-fcm-validate'/);
 assert.match(backend,/sameOrigin\(req\)/);
 assert.match(backend,/notifications\.manage/);
 assert.match(backend,/details:\{ok:result\.ok===true,httpStatus:result\.httpStatus\|\|null,sent:false\}/);
});
test('interface abre editor de credenciais com permissão real',()=>{
 const html=load('mapa-ecossistema.html');
 const ui=load('assets/dev-console-mobile-ops.js');
 assert.match(html,/dev-console-mobile-ops\.js/);
 assert.match(ui,/connections-secrets/);
 assert.match(ui,/podeGerenciar===true/);
 assert.match(ui,/mode=mobile-fcm-validate/);
 assert.match(ui,/campo técnico/);
 assert.match(ui,/Android QA manual/);
});

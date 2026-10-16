'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const path=require('node:path'),root=path.resolve(__dirname,'..');
const R=require('../assets/dev-console-integracoes-readable.js');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

test('Firebase: autenticado não é envio nem entrega comprovados',()=>{
 const x=R.normalizeFirebase({providers:{firebase:{state:'authenticated',configured:true,auth:'verified',
  checkedAt:'2026-10-16T19:00:00Z',projectId:'sra-luck',notificationDelivery:'unverified',reason:'OAuth FCM obtido.'}}});
 assert.equal(x.estado,'firebase_autenticado');
 assert.equal(x.credenciaisConfiguradas,true);
 assert.equal(x.ativo,false);
 assert.equal(x.conexaoLiveVerificada,false);
 assert.equal(x.notificationDelivery,'unverified');
 assert.match(R.summary(x).description,/não foram comprovados/);
});
test('Firebase: ausência de backend não promove conexão e não presume dados',()=>{
 const x=R.normalizeFirebase(null);
 assert.equal(x.estado,'firebase_indisponivel');
 assert.equal(x.credenciaisConfiguradas,false);
 assert.equal(x.conexaoLiveVerificada,false);
 assert.equal(x.ultimaVerificacao,null);
});
test('Firebase: invalidez de credenciais e OAuth permanecem distintos',()=>{
 const a=R.normalizeFirebase({providers:{firebase:{state:'not_configured',configured:false}}});
 const b=R.normalizeFirebase({providers:{firebase:{state:'error',configured:true,auth:'failed'}}});
 assert.equal(a.estado,'firebase_nao_configurado');
 assert.equal(b.estado,'firebase_erro');
 assert.equal(R.summary(b).tone,'bad');
});
test('Integrações: resposta HTTP 200 não é assumida como teste aprovado',()=>{
 assert.equal(R.testMessage({ok:true,data:{}}).good,false);
 assert.equal(R.testMessage({ok:true,data:{resultado:{conectado:false}}}).good,false);
 assert.equal(R.testMessage({ok:true,data:{resultado:{conectado:true}}}).good,true);
 assert.match(R.testMessage({ok:false,error:'Não autorizado'}).text,/Não foi possível confirmar/);
});
test('Integrações: estados conhecidos geram orientação e não escondem sem telemetria',()=>{
 assert.match(R.summary({estado:'sem_coletas'}).description,/não é possível afirmar/i);
 assert.equal(R.summary({estado:'erro_autenticacao'}).tone,'bad');
 assert.equal(R.summary({estado:'planejada'}).tone,'neutral');
 assert.equal(R.summary({estado:'xyz'}).title,'Situação ainda não interpretada');
});
test('Firebase usa exclusivamente cofre técnico e teste FCM validate_only existentes',()=>{
 const firebase=read('assets/dev-console-integracoes-firebase.js');
 const ops=read('assets/dev-console-mobile-ops.js');
 assert.match(firebase,/mode=mobile-firebase-status/);
 assert.match(read('api/infra-scan.js'),/if\(mode==='mobile-firebase-status'\)/);
 assert.match(read('api/_lib/mobile-providers.js'),/module\.exports=\{mobileStatus,firebase/);
 assert.match(firebase,/renderMobileOps/);
 assert.match(ops,/integration-firebase/);
 assert.match(ops,/data\?\.providers/);
 assert.match(ops,/mode=mobile-fcm-validate/);
 assert.match(ops,/mode=module-ops&module=stores/);
 assert.match(ops,/\/api\/connections-secrets/);
 assert.doesNotMatch(firebase,/\/messages:send|\/api\/admin\/integrations\/credenciais/);
 const mobile=read('api/_lib/mobile-providers.js');
 assert.match(mobile,/validate_only:true/);
 assert.match(mobile,/sent:false/);
});
test('A UI mantém ações originais, o catálogo, os estados em português e detalhes técnicos recolhidos',()=>{
 const page=read('integracoes.html'),editor=read('assets/dev-console-integracoes-editor.js');
 assert.match(page,/dev-console-integracoes-readable\.js/);
 assert.match(page,/dev-console-integracoes-firebase\.js/);
 assert.match(page,/firebase_autenticado:\[/);
 assert.match(page,/DCIntegrationReports\.summary\(x\)/);
 assert.match(page,/DCIntegrationFirebase\.load\(\)/);
 assert.match(page,/DCIntegrationFirebase\.normalize\(I\.firebase\)/);
 assert.match(editor,/DCIntegrationFirebase\.open\(\)/);
 assert.match(editor,/DCIntegrationFirebase\.test\(btn\)/);
 assert.match(editor,/DCIntegracoes\.abrir\(id/);
 assert.match(editor,/testVapid\(btn\)/);
 assert.match(page,/function syncRd\(/);
});

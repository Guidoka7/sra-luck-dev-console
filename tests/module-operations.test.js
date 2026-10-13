'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ops=require('../api/_lib/module-operations.js');
test('medidas reais: indisponível não aparece verde',()=>{
 assert.deepEqual(ops.percent(null,'RAM').state,'unknown');
 assert.deepEqual(ops.percent(undefined,'RAM').state,'unknown');
 assert.deepEqual(ops.percent(NaN,'RAM').state,'unknown');
 assert.deepEqual(ops.percent(99,'RAM').state,'critical');
 assert.deepEqual(ops.percent(85,'RAM').state,'warning');
 assert.deepEqual(ops.percent(79,'RAM').state,'normal');
 assert.deepEqual(ops.percent(-1,'RAM').state,'unknown');
 assert.deepEqual(ops.percent(105,'RAM').state,'unknown');
});
test('stores permanecem NÃO CONFIGURADAS sem integração real',async()=>{
 const m=await ops.getModuleOperations('stores');
 assert.equal(m.configured,false);
 assert.equal(m.state,'observed_partial');
 assert.ok(['firebase','play','apple','cloud'].every(k=>m.providers[k]&&typeof m.providers[k].configured==='boolean'));
 assert.equal(m.releasePolicy.automaticPublishing,false);
});
test('API de operações só aceita GET autenticado e módulo permitido',()=>{
 const s=read('api/infra-scan.js');
 assert.match(s,/mode==='module-ops'/);
 assert.match(s,/requireSession\(req,res,'infrastructure\.view'\)/);
 assert.match(s,/\['supabase','supabase-dev','vercel','github','stores'\]/);
 assert.match(s,/if\(req\.method!=='GET'\)return methodNotAllowed/);
});
test('não criar informação falsa de memória Vercel ou quota',()=>{
 const s=read('api/_lib/module-operations.js');
 assert.match(s,/percent\(null,'Memória Vercel Functions'\)/);
 assert.match(s,/percent\(null,'Cota de deployments'\)/);
 assert.match(s,/returnedLimit:8/);
 assert.match(read('api/_lib/mobile-providers.js'),/not_configured/);
 const html=read('mapa-ecossistema.html');
 assert.match(html,/dev-console-module-ops\.js/);
 const m=read('assets/dev-console-ecosystem.js');
 assert.match(m,/window\.openEcosystemOperations/);
});
test('política manual da Vercel sem tocar em credenciais',()=>{
 const policy=JSON.parse(read('vercel.json'));
 assert.equal(policy.git.deploymentEnabled,false);
 const manual=read('.github/workflows/manual-release.yml');
 assert.match(manual,/workflow_dispatch:/);
 assert.match(manual,/stage-production/);
 assert.match(manual,/--skip-domain/);
 assert.match(manual,/npm run check/);
 assert.ok(!manual.includes('on:\n  push:'));
});
test('Guardian não pode ficar verde quando falta configuração ou scan persistido',()=>{
 const job=read('.github/workflows/guardian-scan.yml');
 assert.match(job,/DEV_CONSOLE_URL ou CRON_SECRET ausente/);
 assert.match(job,/exit 1/);
 assert.match(job,/scanCount/);
 assert.match(job,/x\.result\?\.observedAt/);
});
test('todos os gráficos exibem origem, estado real e suporte a acesso por teclado',()=>{
 const s=read('assets/dev-console-module-ops.js');
 const css=read('assets/dev-console-module-ops.css');
 assert.match(s,/aria-label/);
 assert.match(s,/observedAt/);
 assert.match(s,/state==='READY'/);
 assert.match(css,/ops-gauge:focus-visible/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});

test('CI só é aprovado no SHA corrente quando os dois workflows realmente passam',()=>{
 const sha='a'.repeat(40),older='b'.repeat(40);
 const run=(name,conclusion='success',head_sha=sha,status='completed')=>({name,head_sha,head_branch:'main',event:'push',status,conclusion,id:12,html_url:'https://github.com/example'});
 const ok=ops.assessCI([run('Validate Dev Console'),run('Repository security')],sha);
 assert.equal(ok.state,'passed');
 assert.equal(ops.assessCI([run('Validate Dev Console','failure'),run('Repository security')],sha).state,'failed');
 assert.equal(ops.assessCI([run('Validate Dev Console'),run('Repository security','success',older)],sha).state,'unverified');
 assert.equal(ops.assessCI([run('Validate Dev Console','',sha,'in_progress'),run('Repository security')],sha).state,'pending');
 assert.equal(ops.assessCI([run('Validate Dev Console'),run('Repository security')],null).state,'unverified');
});
test('mapa não pode promover falha de CI a conectividade saudável',()=>{
 const server=read('api/_lib/ecosystem-modules.js'),ui=read('assets/dev-console-module-ops.js');
 assert.match(server,/key==='github'&&p\?\.providerOk===true/);
 assert.match(server,/p\.state==='ci_failed'\?'error'/);
 assert.match(ui,/const ciFailed=selected==='github'&&p\.state==='ci_failed'/);
 assert.match(ui,/ciFailed\?'error'/);
});

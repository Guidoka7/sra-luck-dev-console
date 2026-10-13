'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const file=n=>fs.readFileSync(path.join(root,n),'utf8');
const nav=file('assets/dev-console-command-v2.js');
const css=file('assets/dev-console-command-v2.css');
const core=file('assets/dev-console-core.js');
const fresh=file('assets/dev-console-freshness.js');
const backend=file('api/_lib/telemetry-freshness.js');
const map=file('assets/dev-console-ecosystem.js');
test('navegação real mantém sete áreas e preserva anchors, badges e rotas legadas',()=>{
 for(const group of ['CENTRO DE COMANDO','OCORRÊNCIAS','MAPA','CONEXÕES','APLICAÇÕES','ENGENHARIA','SEGURANÇA'])assert.ok(nav.includes(group));
 for(const page of ['visao-geral.html','problemas.html','mapa-ecossistema.html','integracoes.html','sistema.html','infraestrutura.html','dev-acessos.html','atividade.html','incidentes.html','jornada-v46.html','financeiro.html','conexoes.html','bi.html','marketing-senha.html'])assert.ok(nav.includes(page),page);
 assert.match(nav,/original=new Map/);assert.match(nav,/nav\.replaceChildren\(container\)/);
 assert.match(nav,/extras=\[/);assert.match(file("visao-geral.html"),/nav-badge/);
 assert.match(core,/dev-console-command-v2\.js\?v=1/);
 assert.match(core,/dev-console-command-v2\.css\?v=1/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test('frescor não marca serviço como saudável e não usa operações de escrita',()=>{
 assert.match(backend,/dev_infra_scans/);
 assert.match(backend,/dev_metric_snapshots/);
 assert.match(backend,/dev_job_runs/);
 assert.match(backend,/dev_incidents/);
 assert.match(backend,/state:'missing'/);
 assert.match(backend,/state:'unavailable'/);
 assert.match(backend,/state:age<=entry\.hours\*60\?'recent':'stale'/);
 assert.match(backend,/Read-only telemetry freshness/);
 assert.ok(!/method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/.test(backend));
 assert.match(file('api/infra-scan.js'),/mode==='freshness'/);
 assert.match(fresh,/\/api\/infra-scan\?mode=freshness/);
 assert.match(fresh,/não representam, por si só, disponibilidade/i);
});
test('diagnóstico mantém GET e controles usam contrato real sem alterar autenticação',()=>{
 assert.match(map,/const moduleProbes=/);
 assert.match(map,/connections-secrets/);
 assert.match(map,/infra-scan\?mode=freshness/);
 assert.match(map,/Consultar evidência real/);
 const settings=file('assets/dev-console-ecosystem-settings.js');
 assert.match(settings,/r\.data\.editavelPorVoce===true/);
 assert.match(settings,/ecosystem-qa-save/);
 const qa=file('api/_lib/ecosystem-functional-qa.js');
 assert.match(qa,/sraFetch\(spec.path,\{method:spec.method,body:patch/);
 assert.match(settings,/original\[key\],value/);
 assert.ok(!settings.includes('appPinHabilitado'));
 assert.ok(!settings.includes('/api/cliente/auth'));
 assert.match(map,/window.openEcosystemDiagnostics/);
});
test('não remove funcionalidades de CRM, push ou credenciais integradas',()=>{
 const c=file('assets/dev-console-integracoes.js');
 const shell=file('integracoes.html');
 for(const term of ['RD Station','Conta Azul'])assert.ok(shell.includes(term)||c.includes(term),term);
 assert.ok(file('notificacoes.html').includes('Web Push')||file('notificacoes.html').includes('VAPID')||file('notificacoes.html').includes('Push'),'Web Push');
 const actions=file('api/infra-scan.js');
 assert.match(actions,/connections-secrets/);
 assert.match(core,/function openDrawer/);
});


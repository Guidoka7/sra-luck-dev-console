const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
test('each report explains its scope and escapes evidence without inventing functional coverage',()=>{
 const {window}=parseHTML('<html><body></body></html>');
 const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-agent-reports.js'),'utf8'),{window,document:window.document,DC:{esc},Date});
 const a={id:'notificacoes',nome:'Notificações',fala:'Consulta disponível',coverage:{expected:2,available:1},achados:[{id:'push:test',titulo:'Falha <img src=x>',evidencias:[{label:'Serviço',valor:'<script>alert(1)</script>'}]}]};
 window.document.body.innerHTML=window.AgentReports.agent(a,()=>'',()=>'<p>Orientação</p>','');
 assert.match(window.document.body.textContent,/não confirma que o aviso apareceu no aparelho/);
 assert.match(window.document.body.textContent,/1\/2/);assert.equal(window.document.querySelector('img,script'),null);
 assert.equal(window.document.querySelector('[data-agent-rescan]').dataset.agentRescan,'notificacoes');
 assert.ok(window.document.querySelector('[data-report-followups]'));
});
test('agent coverage is specific to its required sources and missing sources stay unknown',()=>{
 const {coverageFor}=require('../api/_lib/agents');
 const found={fontes:[{id:'erros',label:'Erros',ok:true},{id:'vapid',label:'Web Push',ok:false}]};
 assert.equal(coverageFor('bugs',found).available,1);
 assert.equal(coverageFor('notificacoes',found).available,0);
 assert.equal(coverageFor('notificacoes',found).expected,2);
});

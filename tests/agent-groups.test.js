const {test}=require('node:test');
const assert=require('node:assert/strict');
const {parseHTML}=require('linkedom');
const fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const {window}=parseHTML(fs.readFileSync(require.resolve('../agentes.html'),'utf8'));
 let snapshot=null,refreshes=0;
 const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const DC={esc,chip:(text,tone)=>`<span class="${tone}">${esc(text)}</span>`,closeDrawer:()=>window.document.getElementById('test-drawer')?.remove(),openDrawer:(title,body)=>{DC.closeDrawer();const box=window.document.createElement('div');box.id='test-drawer';box.innerHTML=body;window.document.body.appendChild(box);return box;}};
 window.AgentOperations={crmSnapshot:()=>snapshot,refresh:()=>{refreshes++;},show:()=>{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-agent-groups.js'),'utf8'),{window,document:window.document,DC,Date});
 window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
 return {window,doc:window.document,setSnapshot:x=>{snapshot=x;window.dispatchEvent(new window.CustomEvent('agent-operations-updated'));},refreshes:()=>refreshes};
}
test('clickable groups switch panels and preserve existing monitoring cards and actions',()=>{
 const f=setup();
 assert.equal(f.doc.getElementById('agPanelCrm').hidden,true);
 f.doc.getElementById('agTabCrm').click();
 assert.equal(f.doc.getElementById('agTabCrm').getAttribute('aria-selected'),'true');
 assert.equal(f.doc.getElementById('agPanelMonitoring').hidden,true);
 assert.equal(f.doc.getElementById('agPanelCrm').hidden,false);
 assert.equal(f.doc.querySelectorAll('#agCrmGrid [data-crm-agent]').length,5);
 assert.ok(f.doc.getElementById('agGrid'));assert.ok(f.doc.getElementById('agFeed'));assert.ok(f.doc.getElementById('agFixes'));
 f.doc.getElementById('refreshBtn').click();assert.equal(f.refreshes(),1);
 f.doc.getElementById('agTabMonitoring').click();assert.equal(f.doc.getElementById('agPanelMonitoring').hidden,false);
});
test('CRM cards use MCP evidence and open the corresponding specialist with escaped content',()=>{
 const f=setup();
 f.setSnapshot({agents:[{id:'won',enabled:true,status:'attention',issues:3,metrics:{perdidos_preferidos_com_venda:3},next:'Conferir <img src=x onerror=alert(1)>',explanation:{oQue:'Negociação perdida com venda correspondente.',porQue:'O cadastro pode usar os dados errados.',comoResolver:['Conferir <img src=x onerror=alert(1)>']}}],observed_at:'2026-10-19T12:00:00Z',queried_at:'2026-10-19T12:10:00Z',limitations:['Leitura apenas.']});
 assert.match(f.doc.querySelector('[data-crm-agent="won"]').textContent,/3 ocorrência/);
 f.doc.querySelector('[data-crm-agent="won"]').click();
 const drawer=f.doc.getElementById('test-drawer');
 assert.match(drawer.textContent,/Perdidos com vendido correspondente/);assert.match(drawer.textContent,/Conferir <img/);
 assert.equal(drawer.querySelector('img'),null);
 f.doc.getElementById('agCrmBack').click();assert.equal(f.doc.getElementById('test-drawer'),null);assert.equal(f.doc.getElementById('agPanelCrm').hidden,false);
});
test('missing or failed evidence never renders a healthy CRM status',()=>{
 const f=setup();
 assert.match(f.doc.getElementById('agCrmGrid').textContent,/Faltam dados para concluir/);
 assert.doesNotMatch(f.doc.getElementById('agCrmGrid').textContent,/Sem divergências nos dados verificados/);
 f.window.dispatchEvent(new f.window.CustomEvent('agent-operations-unavailable'));
 assert.match(f.doc.getElementById('agCrmContext').textContent,/Não foi possível consultar/);
 f.window.AgentGroups.updateMonitoring({agentes:[{status:'desconhecido'},{status:'atencao'}]});
 assert.match(f.doc.getElementById('agMonitoringMeta').textContent,/2 agente.*1 com alertas.*1 sem cobertura completa/);
});
test('news is grouped by its own agent, escaped and opens the corresponding report',()=>{
 const f=setup();let opened=null;f.window.openAgent=id=>{opened=id;};
 f.window.AgentGroups.renderMonitoringNews({agentes:[{id:'bugs',nome:'Erros'},{id:'app',nome:'Aplicativo'}],novidades:[{agente:'bugs',tipo:'ruim',texto:'Erro <img src=x>'},{agente:'app',tipo:'boa',texto:'Acesso registrado'}]});
 const groups=f.doc.querySelectorAll('#agFeed .dc-agent-news-group');assert.equal(groups.length,2);
 assert.match(groups[0].textContent,/Erro <img/);assert.doesNotMatch(groups[0].textContent,/Acesso registrado/);assert.equal(groups[0].querySelector('img'),null);
 assert.match(groups[1].textContent,/Acesso registrado/);
 groups[0].querySelector('button').click();assert.equal(opened,'bugs');
 assert.equal(f.doc.querySelectorAll('#agCrmFeed .dc-agent-news-group').length,5);
});

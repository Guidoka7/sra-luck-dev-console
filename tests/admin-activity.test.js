const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function setup(){
 const {window}=parseHTML(fs.readFileSync(require.resolve('../admin-atividade.html'),'utf8'));
 for(const [id,value] of [['aaDays','7'],['aaPerson',''],['aaKind',''],['aaOrigin','equipe']])Object.defineProperty(window.document.getElementById(id),'value',{writable:true,value,configurable:true});
 const esc=x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 let failure=false;
 const data={version:2,dias:7,geradoEm:'2026-10-19T17:00:00Z',fontes:{acessos:{disponivel:true},erros:{disponivel:true},alteracoes:{disponivel:true}},resumo:{pessoasAtivas:1,acessos:1,erros:1,alteracoes:1,alteracoesAutomaticas:1,telasMaisVistas:[]},pessoas:[{id:'p1',nome:'Pessoa',cargo:'Equipe',acessos:1,totalErros:1,totalAlteracoes:1,ultimosAcessos:[{id:'a1',tela:'Clientes',criado_em:'2026-10-19T17:00:00Z'}],erros:[],alteracoes:[]}],eventos:[{id:'a1',tipo:'acesso',nome:'Pessoa',pessoaId:'p1',origem:'equipe',titulo:'Clientes',criado_em:'2026-10-19T17:00:00Z'},{id:'e1',tipo:'erro',nome:'Pessoa',pessoaId:'p1',origem:'equipe',titulo:'Falha <img src=x>',criado_em:'2026-10-19T17:00:00Z'},{id:'l1',tipo:'alteracao',nome:'Rotina',pessoaId:null,origem:'sistema',titulo:'Automação',criado_em:'2026-10-19T17:00:00Z'}]};
 const DC={esc,guard:async()=>true,api:async()=>failure?{ok:false,status:503,error:'Serviço indisponível'}:{ok:true,data},poll:()=>{},setTopStatus:()=>{},closeDrawer:()=>window.document.getElementById('drawer')?.remove(),openDrawer:(title,body)=>{DC.closeDrawer();const box=window.document.createElement('div');box.id='drawer';box.innerHTML=body;window.document.body.appendChild(box);}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-admin-activity.js'),'utf8'),{window,document:window.document,DC,Date,Map});
 window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
 return {window,doc:window.document,data,fail:()=>{failure=true;}};
}
test('activity filters real events, separates automation and opens accessible person and event details',async()=>{
 const f=setup();await f.window.AdminActivity.load();
 assert.equal(f.window.AdminActivity.filtered().length,2);
 const kind=f.doc.getElementById('aaKind');kind.value='erro';kind.onchange();assert.equal(f.doc.querySelectorAll('#aaFeed [data-event]').length,1);assert.equal(f.doc.querySelector('#aaFeed img'),null);
 f.doc.querySelector('#aaFeed button').click();assert.match(f.doc.getElementById('drawer').textContent,/Falha <img/);
 kind.value='';f.doc.getElementById('aaOrigin').value='sistema';f.doc.getElementById('aaOrigin').onchange();assert.equal(f.window.AdminActivity.filtered().length,1);assert.match(f.doc.getElementById('aaFeed').textContent,/Automação/);
 f.doc.querySelector('[data-person]').click();assert.match(f.doc.getElementById('drawer').textContent,/Clientes/);
});
test('failed refresh retains the previous period with an explicit warning instead of showing a new healthy result',async()=>{
 const f=setup();await f.window.AdminActivity.load();f.fail();f.doc.getElementById('aaDays').value='30';await f.window.AdminActivity.load();
 assert.match(f.doc.getElementById('aaNotice').textContent,/última consulta de 7 dia/);assert.equal(f.doc.getElementById('aaAccess').textContent,'1');
});
test('unavailable source displays unknown and never claims there were no errors',async()=>{
 const f=setup();f.data.fontes.erros.disponivel=false;f.data.resumo.erros=null;f.data.incompleto=true;await f.window.AdminActivity.load();
 assert.equal(f.doc.getElementById('aaErrors').textContent,'—');assert.match(f.doc.getElementById('aaErrorList').textContent,/consulta de erros está indisponível/);
});

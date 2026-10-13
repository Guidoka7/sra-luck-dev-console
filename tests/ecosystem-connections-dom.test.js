'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function mount(){
 const html=fs.readFileSync('mapa-ecossistema.html','utf8'),{window,document}=parseHTML(html);
 const ctx=vm.createContext({window,document,console,Set,Object,JSON,Math,Number,String,Array,Date,Promise,
  ResizeObserver:class{observe(){}},requestAnimationFrame:fn=>fn(),setTimeout:()=>{},
  DC:{esc:String,guard:async()=>false,toast(){}}});
 window.setInterval=()=>{};window.openEcosystemNode=id=>window.opened=id;
 const initial=[...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)].find(x=>!x[1].includes('application/json'))[2];
 vm.runInContext(initial,ctx);
 vm.runInContext(fs.readFileSync('assets/dev-console-ecosystem-links.js','utf8'),ctx);
 vm.runInContext(fs.readFileSync('assets/dev-console-ecosystem.js','utf8'),ctx);
 window.openEcosystemNode=id=>window.opened=id;
 return{window,document,ctx};
}
test('DOM connections update in place, keyboard opens failing child, redraw keeps one hit target per line',()=>{
 const {window,document,ctx}=mount();
 window.ecoReportNodeEvidence('cliente-login',{node:'cliente-login',state:'attention',checks:[{state:'error'}]});
 const line=document.querySelector('.eco-link[data-link-target="cliente"]');
 assert.equal(line.dataset.health,'bad');assert.equal(line.dataset.diagnosticTarget,'cliente-login');
 const event=new window.Event('keydown',{bubbles:true,cancelable:true});event.key='Enter';line.dispatchEvent(event);
 assert.equal(window.opened,'cliente-login');
 window.ecoReportNodeEvidence('cliente-login',{node:'cliente-login',state:'partial',checks:[{state:'responsive',level:'connectivity'}]});
 assert.equal(document.querySelector('.eco-link[data-link-target="cliente-login"]').dataset.health,'ok');
 vm.runInContext('toggleAll(true);draw();draw()',ctx);
 assert.equal(document.querySelectorAll('.eco-link').length,66);
 assert.equal(document.querySelectorAll('.eco-link-hit').length,66);
 assert.equal(document.querySelectorAll('.eco-node-identity').length,66);
 assert.equal(document.querySelectorAll('.eco-node-identity image').length,13);
 for(const image of document.querySelectorAll('.eco-node-identity image'))assert.ok(fs.existsSync(image.getAttribute('href')));
});

test('search and linked navigation select the matching inspector, not the previous node',()=>{
 const {window,document,ctx}=mount();
 vm.runInContext("focusNode('admin-agenda')",ctx);
 document.getElementById('inspectNode').onclick();
 assert.equal(window.opened,'admin-agenda');
 vm.runInContext("focusNode('mkt-forecast')",ctx);
 document.getElementById('inspectNode').onclick();
 assert.equal(window.opened,'mkt-forecast');
});

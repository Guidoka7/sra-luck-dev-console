'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');const {settings}=require('../api/_lib/ecosystem-catalog');
async function mount(role,conflict=false){
 const {document,window}=parseHTML('<html><body><div id="root"></div></body></html>');
 const row={appExigeParcela:true,appExigeProcedimento:false};const calls=[];let reads=0;
 const DC={currentUser:{role,permissions:[]},api:async(path,init={})=>{
  calls.push({path,init});if(init.method==='POST'){Object.assign(row,init.body.patch);return{ok:true,data:{report:{passed:true},evidenceSaved:true,evidence:{id:'fixture-qa'}}}}
  reads++;if(conflict&&reads===2)row.appExigeParcela=false;
  return{ok:true,data:{regras:{...row},editavelPorVoce:true}};
 }};
 const ctx={window,document,DC,confirm:()=>true,Map,Object,String,Number,Promise};
 vm.runInNewContext(fs.readFileSync('assets/dev-console-ecosystem-settings.js','utf8'),ctx);
 window.EcoModuleSettings.render(document.querySelector('#root'),{node:'cliente-login',configuration:settings.access});
 await new Promise(resolve=>setImmediate(resolve));
 const form=document.querySelector('form');form.reportValidity=()=>true;
 return{window,document,form,calls,row};
}
test('viewer reads real settings but cannot save them',async()=>{
 const m=await mount('viewer');assert.equal(m.document.querySelector('input').disabled,true);
 assert.equal(m.document.querySelector('[type=submit]').disabled,true);
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await new Promise(resolve=>setImmediate(resolve));assert.equal(m.calls.filter(c=>c.init.method==='POST').length,0);
});
test('save sends only changed fields and confirms persistence with a separate GET',async()=>{
 const m=await mount('owner');const input=m.document.querySelector('[name=appExigeProcedimento]');input.checked=true;
 input.dispatchEvent(new m.window.Event('change',{bubbles:true}));
 assert.equal(m.document.querySelector('[type=submit]').disabled,false);
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await new Promise(resolve=>setImmediate(resolve));
 const writes=m.calls.filter(c=>c.init.method==='POST');assert.equal(writes.length,1);
 assert.equal(writes[0].path,'/api/infra-scan?mode=ecosystem-qa-save');
 assert.equal(JSON.stringify(writes[0].init.body),JSON.stringify({node:'cliente-login',patch:{appExigeProcedimento:true},baseline:{appExigeProcedimento:false}}));
 assert.equal(m.row.appExigeProcedimento,true);assert.match(m.document.querySelector('[role=status]').textContent,/confirmada por nova leitura/);
 assert.equal(m.document.querySelector('[type=submit]').disabled,true);
});
test('observed concurrent change prevents overwriting the value',async()=>{
 const m=await mount('owner',true);m.document.querySelector('[name=appExigeParcela]').checked=false;
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(m.calls.filter(c=>c.init.method==='POST').length,0);
 assert.match(m.document.querySelector('[role=status]').textContent,/mudou/);
});

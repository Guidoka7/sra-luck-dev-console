'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {parseHTML}=require('linkedom');
const {settings}=require('../api/_lib/ecosystem-catalog');
const source=fs.readFileSync('assets/dev-console-ecosystem-settings.js','utf8');
const nextTick=()=>new Promise(resolve=>setImmediate(resolve));
async function mount(role='owner',confirmPhrase='ATIVAR AVISOS'){
 const {document,window}=parseHTML('<html><body><div id="root"></div></body></html>');
 const row={atraso_habilitado:false,frequencia_atraso_horas:24,max_tentativas:3,atraso_recorrente_intervalo_dias:1};
 const calls=[];let promptCalls=0;
 window.prompt=()=>{promptCalls++;return confirmPhrase};
 const DC={currentUser:{role,permissions:[]},api:async(path,init={})=>{
  calls.push({path,init});
  if(init.method==='POST'){
   Object.assign(row,init.body.patch);
   return {ok:true,data:{report:{passed:true},evidenceSaved:true,evidence:{id:'evidence-notification'}}};
  }
  return {ok:true,data:{config:{...row}}};
 }};
 const ctx={document,window,DC,confirm:()=>true,Map,Object,String,Number,Promise};
 vm.runInNewContext(source,ctx);
 window.EcoModuleSettings.render(document.getElementById('root'),{node:'cliente-notificacoes',configuration:settings.notifications});
 await nextTick();
 const form=document.querySelector('form');form.reportValidity=()=>true;
 return{window,document,form,calls,row,prompts:()=>promptCalls};
}
test('viewer não pode ativar notificações, mesmo disparando submit',async()=>{
 const m=await mount('viewer');
 assert.equal(m.document.querySelector('[name=atraso_habilitado]').disabled,true);
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await nextTick();
 assert.equal(m.calls.filter(x=>x.init.method==='POST').length,0);
});
test('habilitar cobranças requer frase explícita antes do PATCH ao React',async()=>{
 const m=await mount('owner','frase errada');
 const checkbox=m.document.querySelector('[name=atraso_habilitado]');checkbox.checked=true;
 checkbox.dispatchEvent(new m.window.Event('change',{bubbles:true}));
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await nextTick();
 assert.equal(m.prompts(),1);
 assert.equal(m.calls.filter(x=>x.init.method==='POST').length,0);
 assert.equal(m.row.atraso_habilitado,false);
});
test('confirmação permite apenas patch alterado e confere por nova leitura',async()=>{
 const m=await mount('owner','ATIVAR AVISOS');
 const checkbox=m.document.querySelector('[name=atraso_habilitado]');checkbox.checked=true;
 checkbox.dispatchEvent(new m.window.Event('change',{bubbles:true}));
 m.form.dispatchEvent(new m.window.Event('submit',{cancelable:true}));
 await nextTick();
 const writes=m.calls.filter(x=>x.init.method==='POST');
 assert.equal(writes.length,1);
 assert.equal(writes[0].path,'/api/infra-scan?mode=ecosystem-qa-save');
 assert.deepEqual(JSON.parse(JSON.stringify(writes[0].init.body)),
  {node:'cliente-notificacoes',patch:{atraso_habilitado:true},baseline:{atraso_habilitado:false}});
 assert.equal(m.row.atraso_habilitado,true);
 assert.equal(m.document.querySelector('[name=atraso_habilitado]').checked,true);
 assert.match(m.document.querySelector('[role=status]').textContent,/confirmada por nova leitura/);
});
test('nenhum envio de notificação acontece ao abrir o formulário',async()=>{
 const m=await mount('owner');
 assert.ok(m.calls.length>=1);
 assert.ok(m.calls.every(x=>x.init.method!=='POST'));
 assert.ok(m.calls.every(x=>!x.path.includes('enviar_agora_todas')));
});

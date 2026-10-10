'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const src=fs.readFileSync(path.join(root,'assets/dev-console-ecosystem.js'),'utf8');
const html=fs.readFileSync(path.join(root,'mapa-ecossistema.html'),'utf8');

function mount(){
 const nodes=Object.fromEntries(['cliente','cliente-login','infra-vercel','infra-git','sec-auditoria','dev-deploy','dev-secrets','sec-segredos','mob-push','mob-android','mob-ios','fin-conciliacao','int-rd','console','admin'].map(id=>[id,{id,title:id}]));
 const labels=new Map();
 const marker={fill:null,setAttribute(key,value){if(key==='fill')this.fill=value}};
 const svg={
  dataset:{},
  label:'cliente',
  getAttribute(key){return key==='data-node-id'?'cliente':key==='aria-label'?this.label:null},
  setAttribute(key,value){if(key==='aria-label')this.label=value},
  querySelector(){return marker}
 };
 const elements=new Map();
 const getElement=id=>{
  if(!elements.has(id))elements.set(id,{textContent:'',style:{},disabled:false,onclick:null,addEventListener(){}});
  return elements.get(id);
 };
 const win={setInterval(callback,ms){labels.set('interval',{callback,ms})}};
 const doc={
  visibilityState:'visible',
  getElementById:getElement,
  querySelectorAll(selector){return selector==='#world .node'?[svg]:[]}
 };
 const ctx={
  window:win,document:doc,byId:nodes,selected:'cliente',
  select(){},draw(){},DC:{esc:String,guard:async()=>false,toast(){}},
  console,Date,Object,Number,String,Array,Promise
 };
 vm.runInNewContext(src,ctx,{filename:'assets/dev-console-ecosystem.js'});
 return{win,svg,marker,labels,doc,getElement};
}
const sample=(id,status,source='QA')=>({id,status,source,evidence:'Probe sintético',next:'Executar QA funcional'});
test('SVG mantém ID estável e cor muda em sucessivas leituras da matriz',()=>{
 assert.match(html,/'data-node-id':id/);
 const {win,svg,marker}=mount();
 win.ecoUseMatrixReport({ok:true,items:[sample('react_ready','observed')]});
 assert.equal(win.ecoHealth.cliente.key,'ok');
 assert.equal(svg.dataset.health,'ok');
 assert.equal(marker.fill,'#65e3bf');
 assert.match(svg.label,/Conexão técnica validada/);
 win.ecoUseMatrixReport({ok:true,items:[sample('react_ready','unverified')]});
 assert.equal(win.ecoHealth.cliente.key,'warn');
 assert.equal(svg.dataset.health,'warn');
 assert.equal(marker.fill,'#edbd6b');
 win.ecoUseMatrixReport({ok:true,items:[sample('react_ready','observed')]});
 assert.equal(svg.dataset.health,'ok');
 assert.equal(marker.fill,'#65e3bf');
});
test('falha comprovada é vermelha e a mesma origem pode recuperar em reteste',()=>{
 const {win}=mount();
 win.ecoReportNodeEvidence('cliente',{node:'cliente',state:'attention',checks:[{state:'error'}]});
 assert.equal(win.ecoHealth.cliente.key,'bad');
 win.ecoReportNodeEvidence('cliente',{node:'cliente',state:'partial',checks:[{state:'responsive',level:'connectivity'}]});
 assert.equal(win.ecoHealth.cliente.key,'ok');
 assert.match(win.ecoHealth.cliente.label,/QA funcional pendente/);
});
test('matriz não promove integrações não testadas nem painel Admin',()=>{
 const {win,labels}=mount();
 win.ecoUseMatrixReport({ok:true,items:[sample('crm','not_tested'),sample('admin','excluded'),sample('mobile_credentials','configured_unverified')]});
 assert.equal(win.ecoHealth['int-rd'].key,'unknown');
 assert.equal(win.ecoHealth.admin,undefined);
 assert.equal(labels.get('interval').ms,300000);
});

test('novos probes reais alimentam apenas módulos específicos, sem promover credencial a QA',()=>{
 const {win}=mount();
 win.ecoUseMatrixReport({ok:true,items:[
  sample('ops:github','observed','GitHub Actions'),
  sample('ops:audit','observed','Supabase Dev'),
  sample('vault:sra','configured_unverified','Cofre Dev'),
  sample('mobile:firebase','configured_unverified','Cofre Dev'),
  sample('mobile:play','not_configured','Cofre Dev'),
  sample('mobile:appstore','not_configured','Cofre Dev'),
  sample('vercel','observed','Vercel Deployments API')
 ]});
 assert.equal(win.ecoHealth['infra-git'].key,'ok');
 assert.equal(win.ecoHealth['sec-auditoria'].key,'ok');
 assert.equal(win.ecoHealth['dev-deploy'].key,'ok');
 assert.equal(win.ecoHealth['dev-secrets'].key,'warn');
 assert.equal(win.ecoHealth['sec-segredos'].key,'warn');
 assert.equal(win.ecoHealth['mob-push'].key,'warn');
 assert.equal(win.ecoHealth['mob-android'].key,'unknown');
 assert.equal(win.ecoHealth['mob-ios'].key,'unknown');
 assert.equal(win.ecoHealth['fin-conciliacao'],undefined);
 assert.equal(win.ecoHealth.admin,undefined);
});
test('GitHub não consultado não vira verde e o total ignora nós sem prova',()=>{
 const {win,getElement}=mount();
 win.ecoUseMatrixReport({ok:true,items:[sample('ops:github','unverified'),sample('mobile:play','not_configured')]});
 assert.equal(win.ecoHealth['infra-git'].key,'unknown');
 assert.equal(getElement('live-state').textContent,'Sem leitura comprovada');
});

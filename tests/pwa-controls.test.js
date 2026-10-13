'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
function server(origin='https://app.example',bad=false){
 const calls=[],module={exports:{}};
 vm.runInNewContext(fs.readFileSync('api/_lib/pwa-inspector.js','utf8'),{
  module,Set,Date,Promise,AbortSignal,require:()=>({sraConnection:async()=>({base:origin,token:'never-forward-this'})}),
  fetch:async(url,init)=>{calls.push({url,init});return {ok:true,status:200,headers:{get:()=>bad?'text/html':url.endsWith('webmanifest')?'application/manifest+json':'application/javascript'},text:async()=>url.endsWith('webmanifest')?JSON.stringify({name:'Sra Luck',start_url:'/agenda',scope:'/',icons:[{}]}):url.endsWith('sw.js')?"const CACHE = 'sra-luck-pwa-v20';":'<html data-sra-pwa-tools>'}}
 });return {inspect:module.exports.inspectPwa,calls};
}
test('PWA inspector uses fixed resources on the configured origin and never sends credentials',async()=>{
 const s=server();const r=await s.inspect('nav-pwa-worker');assert.equal(r.cacheVersion,'sra-luck-pwa-v20');assert.equal(r.state,'partial');assert.equal(r.functionalVerified,false);
 assert.equal(s.calls.length,3);for(const c of s.calls){assert.ok(c.url.startsWith('https://app.example/'));assert.equal(c.init.headers,undefined);assert.equal(c.init.redirect,'manual')}
 assert.equal(await s.inspect('https://attacker.example'),null);assert.equal(s.calls.length,3);
});
test('HTML fallbacks and unconfigured origin do not approve PWA resources',async()=>{
 assert.equal((await server('https://app.example',true).inspect('nav-pwa-install')).state,'attention');
 const s=server(null);const r=await s.inspect('nav-pwa-session');assert.equal(r.origin,null);assert.equal(r.checks[0].state,'not_configured');assert.equal(s.calls.length,0);
});
test('all five PWA map controls open their own inspector, preserving device context',async()=>{
 const {window,document}=parseHTML('<html><body><div id="mount"></div></body></html>');const calls=[],opened=[];
 const DC={openDrawer:()=>{const mount=document.querySelector('#mount');mount.innerHTML='<div class="dc-drawer-body"></div>';return mount},api:async url=>{calls.push(url);const node=new URL(url,'https://console.example').searchParams.get('node');return{ok:true,data:{node,origin:'https://app.example',deviceToolsAvailable:true,checks:[]}}}};
 window.EcoProviderCenter={open:id=>opened.push(id)};window.openEcosystemNode=id=>opened.push(id);
 vm.runInNewContext(fs.readFileSync('assets/dev-console-pwa-controls.js','utf8'),{window,document,DC,URL,encodeURIComponent});
 for(const [node,control] of Object.entries({'nav-pwa-deploy':'version','nav-pwa-worker':'worker','nav-pwa-install':'install','nav-pwa-webpush':'push','nav-pwa-session':'session'})){
  assert.equal(window.EcoPwaControls.open(node),true);await new Promise(setImmediate);
  assert.equal(document.querySelector('a').getAttribute('href'),'https://app.example/pwa-diagnostico.html?controle='+control);
  assert.ok(calls.at(-1).includes('ecosystem-pwa&node='+node));
  if(node==='nav-pwa-webpush')Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('VAPID')).click();
  if(node==='nav-pwa-deploy')Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('deployments')).click();
 }
 assert.deepEqual(opened,['infra-vercel','web_push']);assert.equal(window.EcoPwaControls.open('cliente'),false);
});

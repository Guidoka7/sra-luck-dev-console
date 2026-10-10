'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readPlayTracks}=require('../api/_lib/mobile-providers');
const base='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/br.com.sraluck.app/edits';
const resp=(status,data={})=>({ok:status>=200&&status<300,status,json:async()=>data});
test('Google Play homologação de contrato: abre edit, lista tracks, apaga edit sem commit',async()=>{
 const calls=[];
 const mock=async(url,init)=>{
  calls.push({url,method:init.method});
  if(url===base&&init.method==='POST')return resp(200,{id:'qa-edit'});
  if(url===base+'/qa-edit/tracks')return resp(200,{tracks:[{track:'production',releases:[{name:'1.0',status:'draft',versionCodes:['1'],userFraction:0.5}]}]});
  if(url===base+'/qa-edit'&&init.method==='DELETE')return resp(200,{});
  throw Error('API desconhecida: '+init.method+' '+url);
 };
 const r=await readPlayTracks('br.com.sraluck.app','auth-token',mock);
 assert.equal(r.ok,true);assert.equal(r.cleanupConfirmed,true);
 assert.equal(r.tracks[0].releases[0].state,'draft');
 assert.deepEqual(calls.map(x=>x.method),['POST','GET','DELETE']);
 assert.equal(calls.some(x=>/commit|upload|bundle/.test(x.url)),false);
});
test('falha na listagem Play ainda fecha edit temporário e não alega homologação',async()=>{
 const calls=[];
 const mock=async(url,init)=>{
  calls.push(init.method);
  if(init.method==='POST')return resp(200,{id:'qa-edit'});
  if(init.method==='GET')return resp(403,{});
  if(init.method==='DELETE')return resp(204,{});
 };
 const r=await readPlayTracks('br.com.sraluck.app','auth-token',mock);
 assert.equal(r.ok,false);assert.equal(r.httpStatus,403);
 assert.equal(r.cleanupConfirmed,true);
 assert.deepEqual(calls,['POST','GET','DELETE']);
});
test('se abrir edit falhar, não tenta consultar tracks nem inventa versões',async()=>{
 const calls=[];
 const r=await readPlayTracks('br.com.sraluck.app','auth-token',async(url,opt)=>{calls.push(opt.method);return resp(401,{})});
 assert.equal(r.ok,false);assert.deepEqual(r.tracks,[]);
 assert.deepEqual(calls,['POST']);
});

'use strict';
const {sraConnection}=require('./sra-config');
const NODES=new Set(['nav-pwa-deploy','nav-pwa-worker','nav-pwa-install','nav-pwa-webpush','nav-pwa-session']);
// Fixed public resources on the configured application origin. Never forward M2M
// credentials to assets, follow redirects, or accept a URL supplied by the client.
async function resource(base,path,json=false){
 const started=Date.now();
 try{
  const r=await fetch(base+path,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const type=r.headers.get('content-type')||'';
  if(!r.ok)return {ok:false,status:r.status,ms:Date.now()-started};
  if(json&&!/json/i.test(type)||!json&&!/javascript/i.test(type))return {ok:false,status:r.status,invalidContent:true};
  const text=await r.text();if(text.length>262144)return {ok:false,status:r.status};
  return {ok:true,status:r.status,data:json?JSON.parse(text):text,ms:Date.now()-started};
 }catch{return {ok:false,status:0}}
}
async function inspectPwa(node){
 if(!NODES.has(node))return null;
 const conn=await sraConnection();
 const base={ok:true,node,origin:conn.base,checkedAt:new Date().toISOString(),checks:[],functionalVerified:false};
 if(!conn.base)return {...base,state:'attention',checks:[{id:'origin',label:'Origem do aplicativo',state:'not_configured',evidence:'Configure SRA_LUCK_BASE_URL em Conexões.'}]};
 const [manifest,worker,tools]=await Promise.all([
  resource(conn.base,'/simulador-iphone.webmanifest',true),resource(conn.base,'/simulador-iphone-sw.js'),
  fetch(conn.base+'/pwa-diagnostico.html',{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)}).then(async r=>r.ok&&(await r.text()).includes('data-sra-pwa-tools')).catch(()=>false)
 ]);
 const m=manifest.data;const valid=manifest.ok&&typeof m?.name==='string'&&m.start_url==='/agenda'&&m.scope==='/'&&Array.isArray(m.icons)&&m.icons.length>0;
 const version=worker.ok?worker.data.match(/const CACHE\s*=\s*['"]([^'"]+)['"]/ )?.[1]:null;
 base.manifest=valid?{name:m.name,startUrl:m.start_url,display:m.display,icons:m.icons.length}:null;
 base.cacheVersion=version||null;
 base.deviceToolsAvailable=tools;
 base.checks=[
  {id:'manifest',label:'Manifest de instalação',state:valid?'responsive':'error',source:'/simulador-iphone.webmanifest',httpStatus:manifest.status,evidence:valid?'Manifest publicado com nome, início e ícones.':'Manifest ausente ou inválido; uma página HTML não é um manifest.'},
  {id:'service-worker',label:'Service Worker publicado',state:version?'responsive':'error',source:'/simulador-iphone-sw.js',httpStatus:worker.status,evidence:version?'Versão do cache: '+version:'Script ausente ou versão de cache não confirmada.'},
  {id:'device',label:'Controles no dispositivo',state:tools?'responsive':'missing',evidence:tools?'Controles disponíveis na origem do app.':'Publique a página de diagnóstico PWA junto com o React.'}
 ];
 base.state=valid&&version&&tools?'partial':'attention';
 return base;
}
module.exports={inspectPwa,NODES};

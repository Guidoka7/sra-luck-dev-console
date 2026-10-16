'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('Firebase has local 2024 full-color logomark with safe standalone SVG',()=>{
 const logo=read('assets/logos/firebase.svg');
 assert.match(logo,/<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
 assert.match(logo,/<title[^>]*>Firebase<\/title>/);
 for(const color of ['#FF9100','#FFC400','#DD2C00'])assert.ok(logo.includes(color),color+' missing');
 assert.equal((logo.match(/<path /g)||[]).length,4);
 assert.doesNotMatch(logo,/<script|onload=|<foreignObject|href=|xlink:href=/i);
});
test('Firebase logo is in common integration card mapping and is not a Lucide placeholder',()=>{
 const page=read('integracoes.html');
 assert.match(page,/firebase:'firebase\.svg'/);
 assert.doesNotMatch(page,/id==='firebase'.*lucide="flame"/);
 assert.match(page,/assets\/logos\/\$\{f\}/);
});
test('Firebase logo also appears in details drawer and mobile diagnostics',()=>{
 const drawer=read('assets/dev-console-integracoes-firebase.js');
 const mobile=read('assets/dev-console-mobile-ops.js');
 const style=read('assets/dev-console-integracoes-readable.css');
 assert.match(drawer,/assets\/logos\/firebase\.svg/);
 assert.match(drawer,/dc-int-firebase-brand/);
 assert.match(mobile,/ops-mobile-firebase-mark/);
 assert.match(mobile,/assets\/logos\/firebase\.svg/);
 assert.match(style,/dc-int-firebase-brand img/);
});

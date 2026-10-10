'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const page=fs.readFileSync(path.join(root,'mapa-acesso.html'),'utf8');
const css=fs.readFileSync(path.join(root,'assets/ecosystem-access.css'),'utf8');
const js=fs.readFileSync(path.join(root,'assets/ecosystem-access.js'),'utf8');
const guard=fs.readFileSync(path.join(root,'assets/ecosystem-access-guard.js'),'utf8');
const map=fs.readFileSync(path.join(root,'mapa-ecossistema.html'),'utf8');
const controller=fs.readFileSync(path.join(root,'assets/dev-console-ecosystem.js'),'utf8');

test('login dedicado usa a identidade Sra Luck sem alterar o login administrativo',()=>{
 assert.match(page,/<title>Portal do Ecossistema · Sra\. Luck<\/title>/);
 for(const id of ['loginForm','authState','email','password','togglePass','submit','submitLabel'])
   assert.match(page,new RegExp('id="'+id+'"'));
 assert.match(page,/Sra\. Luck/);
 assert.match(page,/Uma visão viva/);
 assert.match(page,/assets\/ecosystem-access\.css/);
 assert.match(page,/assets\/ecosystem-access\.js/);
 const admin=fs.readFileSync(path.join(root,'login.html'),'utf8');
 assert.match(admin,/Dev Console/);
 assert.ok(!admin.includes('eco-login-layout'),'Admin login must remain independent');
});
test('portal reutiliza autenticacao segura e exige permissao efetiva no servidor',()=>{
 assert.match(js,/\/api\/auth\/login/);
 assert.match(js,/\/api\/auth\/session/);
 assert.match(js,/monitoring\.view/);
 assert.match(js,/credentials:"same-origin"/);
 assert.match(js,/location\.replace\("mapa-ecossistema\.html"\)/);
 assert.ok(!js.includes('localStorage.setItem'));
 assert.ok(!js.includes('sessionStorage.setItem'));
 assert.ok(!js.includes('document.cookie'));
 assert.ok(!js.includes('admin_session'));
});
test('mapa tem barreira visual e verifica sessao antes do primeiro monitoramento',()=>{
 assert.match(map,/assets\/ecosystem-access-guard\.js/);
 assert.match(map,/eco-auth-pending/);
 assert.match(guard,/\/api\/auth\/session/);
 assert.match(guard,/location\.replace\("mapa-acesso\.html"\)/);
 assert.match(controller,/window\.ecoAccessReady\.then\(ok=>/);
 assert.match(controller,/location\.replace\('mapa-acesso\.html'\)/);
});
test('animações respeitam acessibilidade e usam assets locais',()=>{
 assert.match(css,/#63243d/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/@media\(max-width:500px\)/);
 assert.match(css,/@keyframes eco-thread-reveal/);
 assert.match(js,/pointermove/);
 assert.ok(!page.includes('cdn.'));
 assert.ok(!page.includes('https://'));
});

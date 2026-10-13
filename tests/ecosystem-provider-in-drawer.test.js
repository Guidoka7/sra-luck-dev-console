'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {parseHTML}=require('linkedom');
const src=fs.readFileSync('assets/dev-console-ecosystem-provider-center.js','utf8');
const axis=fs.readFileSync('assets/dev-console-ecosystem-axis-controls.js','utf8');
const settings=fs.readFileSync('assets/dev-console-ecosystem-settings.js','utf8');
function setup(role='owner',catalogAvailable=true,provider='rd_station'){
 const {document,window}=parseHTML('<html><body></body></html>');
 const calls=[],mounts=[];let configured=false;
 const entry={id:'rd_station',campos:[{chave:'client_secret',label:'Client Secret',origem:'nao_configurado',obrigatorio:true,mascara:null}]};
 const DC={
  currentUser:{role,permissions:[]},
  esc:x=>String(x||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  toast(){},
  api:async(path,opt={})=>{
   calls.push({path,method:opt.method||'GET',body:opt.body});
   if(path==='/api/admin/integrations/status')return {ok:true,data:{integracoes:[{id:'rd_station',ativo:false,nome:'RD Station'}]}};
   if(path==='/api/admin/integrations/credenciais'&&opt.method==='POST'){configured=true;return{ok:true,data:{salvo:true}}}
   if(path==='/api/admin/integrations/credenciais')return {ok:true,data:{provedores:[{...entry,campos:entry.campos.map(c=>({...c,origem:configured?'painel':'nao_configurado',mascara:configured?'•••• 9999':null}))}]}};
   if(path==='/api/admin/integrations/historico')return{ok:true,data:{eventos:[]}};
   if(path==='/api/admin/integrations/web-push/vapid')return{ok:true,data:{configurado:true,validado:false,assinaturas:2,subject:'mailto:qa@example.com'}};
   if(opt.method==='POST')return {ok:true,data:{conectado:true,mensagem:'Operação autorizada pela fixture'}};
   return{ok:false,error:'Sem contrato'};
  },
  openDrawer:(title,body='')=>{
   document.querySelector('.dc-overlay')?.remove();
   const overlay=document.createElement('div');overlay.className='dc-overlay';
   const drawer=document.createElement('div');drawer.className='dc-drawer';
   const inside=document.createElement('div');inside.className='dc-drawer-body';inside.innerHTML=body;
   drawer.append(inside);overlay.append(drawer);document.body.append(overlay);
   return overlay;
  }
 };
 window.confirm=()=>true;window.prompt=()=>null;window.open=()=>({opener:null,location:{replace(){}},close(){}});
 window.DCIntegracoes={
  carregar:async()=>({integracoes:catalogAvailable?[{id:provider}]:[]}),
  integracao:id=>catalogAvailable&&id===provider?{id,nome:provider,funcoes:[{id:'importacao',situacao:'disponivel'}]}:null,
  abrir:(id,parts,callback)=>{
   mounts.push({id,parts,callback});
   const ov=DC.openDrawer(id,'');
   ov.querySelector('.dc-drawer-body').innerHTML=parts.topo+parts.credenciais+parts.eventos+parts.rodape;
   return true;
  }
 };
 vm.runInNewContext(src,{window,document,DC,URL});
 return {window,document,DC,calls,mounts};
}
test('catálogo de integração completa funções e credenciais sem abrir outra página',async()=>{
 const m=setup();await m.window.EcoProviderCenter.open('rd_station');
 assert.equal(m.mounts.length,1);
 assert.equal(m.mounts[0].id,'rd_station');
 assert.match(m.mounts[0].parts.credenciais,/data-eco-secret="client_secret"/);
 assert.match(m.mounts[0].parts.rodape,/Testar conexão real/);
 assert.ok(m.calls.some(x=>x.path==='/api/admin/integrations/catalogo')===false,'catálogo vem do editor existente');
 assert.ok(m.calls.every(x=>x.method==='GET'),'abrir o drawer nunca grava');
 assert.equal(m.document.querySelectorAll('.dc-overlay').length,1,'só um drawer no DOM');
 assert.equal(m.document.querySelector('input[data-eco-secret]').value,'','chaves não devem ser preenchidas');
 assert.equal(m.document.querySelector('a[href="integracoes.html"]'),null);
});
test('perfil viewer pode consultar mas não recebe controles editáveis',async()=>{
 const m=setup('viewer');await m.window.EcoProviderCenter.open('rd_station');
 assert.equal(m.document.querySelector('input[data-eco-secret]').disabled,true);
 const b=m.document.querySelector('[data-eco-provider-action="save"]');
 assert.equal(b.disabled,true);assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('salvar credencial faz POST real por campo e relê origem sem mostrar segredo atual',async()=>{
 const m=setup();await m.window.EcoProviderCenter.open('rd_station');
 const input=m.document.querySelector('input[data-eco-secret]');
 input.value='novo-valor-qa';const b=m.document.querySelector('[data-eco-provider-action="save"]');
 b.dispatchEvent(new m.window.Event('click',{bubbles:true}));
 await new Promise(resolve=>setImmediate(resolve));
 const saved=m.calls.filter(x=>x.path==='/api/admin/integrations/credenciais'&&x.method==='POST');
 assert.equal(saved.length,1);
 assert.deepEqual(JSON.parse(JSON.stringify(saved[0].body)),{provedor:'rd_station',chave:'client_secret',valor:'novo-valor-qa'});
 assert.equal(input.value,'','limpar segredo após resposta');
 assert.match(m.document.querySelector('[data-eco-provider-result]').textContent,/Credencial gravada no cofre/);
});
test('provedor sem catálogo funcional tem UI de diagnóstico, nunca botões falsos de ativação',async()=>{
 const m=setup('owner',false);await m.window.EcoProviderCenter.open('meta_ads');
 assert.equal(m.mounts.length,0);
 const body=m.document.querySelector('.dc-drawer-body').textContent;
 assert.match(body,/não publicou um editor de funções/);
 assert.equal(m.document.querySelector('[data-eco-provider-action="enable"]'),null);
 assert.ok(m.calls.every(x=>x.method==='GET'));
});
test('Web Push carrega assinatura VAPID real sem gerar novas chaves por abrir',async()=>{
 const m=setup();await m.window.EcoProviderCenter.open('web_push');
 assert.equal(m.document.querySelector('[data-eco-vapid]').value,'mailto:qa@example.com');
 assert.ok(m.document.querySelector('[data-eco-provider-action="vapid-test"]'));
 assert.ok(m.document.querySelector('[data-eco-provider-action="vapid-generate"]'));
 assert.equal(m.calls.filter(x=>x.method==='POST').length,0);
});
test('todos os demais módulos permanecem em drawers e não têm links obrigatórios para outra aba',()=>{
 assert.match(axis,/EcoProviderCenter\?\.open/);
 assert.match(axis,/EcoModuleOperations\?\.render/);
 assert.match(axis,/eco-axis-embedded-ops/);
 assert.doesNotMatch(axis,/link\.href=x\.href/);
 assert.match(settings,/EcoProviderCenter\?\.open/);
 const ops=fs.readFileSync('assets/dev-console-module-ops.js','utf8');
 assert.match(ops,/window\.EcoModuleOperations=\{render,validModules\}/);
});

test('Web Push com catálogo normal também exibe VAPID e não altera chaves por abertura',async()=>{
 const m=setup('owner',true,'web_push');
 await m.window.EcoProviderCenter.open('web_push');
 assert.equal(m.mounts.length,1,'funções existentes continuam no drawer principal');
 assert.ok(m.document.querySelector('[data-eco-vapid="subject"]'));
 assert.equal(m.document.querySelector('[data-eco-vapid="subject"]').value,'mailto:qa@example.com');
 assert.ok(m.document.querySelector('[data-eco-provider-action="vapid-test"]'));
 assert.equal(m.document.querySelectorAll('[data-eco-provider-action="vapid-generate"]').length,1);
 assert.equal(m.calls.filter(x=>x.method!=='GET').length,0);
});
test('Meta Ads sem adaptador de validação não recebe controle de ativação nem teste genérico',async()=>{
 const m=setup('owner',true,'meta_ads');
 await m.window.EcoProviderCenter.open('meta_ads');
 assert.equal(m.mounts.length,1);
 assert.equal(m.document.querySelector('[data-eco-provider-action="enable"]'),null);
 const testButton=m.document.querySelector('[data-eco-provider-action="test"]');
 assert.ok(testButton);
 assert.equal(testButton.disabled,true);
 assert.ok(m.calls.every(x=>x.method==='GET'));
});

test('RD Station informa dentro do drawer quantos funis ignoram a modalidade',async()=>{
 const m=setup();
 m.window.DCIntegracoes.integracao=id=>({
  id,nome:'RD Station',
  funcoes:[{id:'importacao',situacao:'disponivel',config:{funis:[
   {pipelineId:'a',mapeamento:{tipo_venda:'ignorar'}},
   {pipelineId:'b',mapeamento:{tipo_venda:'deal:tipo-de-agendamento-presencial-ou-online'}},
   {pipelineId:'c',mapeamento:{tipo_venda:'ignorar'}}
  ]}}]
 });
 await m.window.EcoProviderCenter.open('rd_station');
 const text=m.mounts[0].parts.extras;
 assert.match(text,/2 de 3 funis/);
 assert.match(text,/1 vinculados explicitamente/);
 assert.match(text,/Funções → Importar vendas do CRM/);
 assert.ok(m.calls.every(x=>x.method==='GET'),'a inspeção não pode alterar configurações');
});

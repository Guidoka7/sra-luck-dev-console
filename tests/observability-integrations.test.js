const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {parseHTML}=require('linkedom');
const source=fs.readFileSync(path.join(__dirname,'../api/_lib/observability-integrations.js'),'utf8');
const NOW=new Date().toISOString(), OLD=new Date(Date.now()-30*3600000).toISOString();
function backend({secrets={},fetcher,rest,allowed=true,origin=true,permission=true}={}){
 const calls=[],audits=[];
 const module={exports:{}};
 vm.runInNewContext(source,{module,exports:module.exports,Date,URL,AbortSignal,fetch:async(...args)=>{calls.push(args);return fetcher(...args)},require(name){
  if(name==='./secrets')return{getSecret:async key=>secrets[key]||null};
  if(name==='./supabase')return{rest:rest||(async()=>[]),audit:async x=>audits.push(x)};
  if(name==='./rbac')return{requireSession:async(req,res)=>{if(!allowed){res.statusCode=401;return null}return{id:'dev',role:'viewer'}},hasPermission:()=>permission};
  if(name==='./http')return{json:(res,status,data)=>{res.statusCode=status;res.body=JSON.parse(JSON.stringify(data))},body:async req=>req.body||{},sameOrigin:()=>origin,methodNotAllowed:res=>{res.statusCode=405}};
  throw Error('unexpected dependency '+name);
 }});
 return{...module.exports,calls,audits};
}
const response=data=>({ok:true,json:async()=>data});
const configured={POSTHOG_PERSONAL_API_KEY:'phx_test_read_only',POSTHOG_PROJECT_ID:'604507',POSTHOG_API_HOST:'https://us.posthog.com'};
test('chave ausente ou pública não simula API conectada nem zero eventos',async()=>{
 for(const secrets of [{},{POSTHOG_PERSONAL_API_KEY:'phc_public'}]){
  const b=backend({secrets});const r=await b.posthogReport();
  assert.equal(r.apiConnected,false);assert.equal(r.conexaoLiveVerificada,false);assert.equal(r.metrics,null);assert.equal(b.calls.length,0);
 }
});
test('host não permitido não recebe credenciais (proteção SSRF)',async()=>{
 const b=backend({secrets:{...configured,POSTHOG_API_HOST:'https://private.example.test'}});
 assert.equal((await b.posthogReport()).estado,'erro_configuracao');assert.equal(b.calls.length,0);
});
test('API autenticada sem eventos continua pendente',async()=>{
 const b=backend({secrets:configured,fetcher:async url=>response(url.includes('/query/')?{results:[]}:{id:604507})});
 const r=await b.posthogReport();assert.equal(r.estado,'sem_eventos');assert.equal(r.apiConnected,true);assert.equal(r.conexaoLiveVerificada,false);
 assert.equal(JSON.stringify(r).includes(configured.POSTHOG_PERSONAL_API_KEY),false);
 const [url,options]=b.calls[1];assert.match(url,/projects\/604507\/query/);assert.equal(options.redirect,'error');
 assert.equal(JSON.parse(options.body).query.kind,'HogQLQuery');assert.match(JSON.parse(options.body).query.query,/properties.sistema = 'sra_luck'/);
 assert.equal(JSON.parse(options.body).refresh,'force_blocking');
});
test('verificação recalcula em vez de reutilizar resultado vazio em cache',async()=>{
 const b=backend({secrets:configured,fetcher:async(url,options)=>{
  if(!url.includes('/query/'))return response({id:604507});
  const fresh=JSON.parse(options.body).refresh==='force_blocking';
  return response({results:fresh?[['sra_luck_tela_aberta','producao',1,NOW]]:[],is_cached:!fresh});
 }});
 const r=await b.posthogReport();assert.equal(r.estado,'conectada');assert.equal(r.metrics[0].total24h,1);
});
test('somente telemetria recente de produção comprova instalação operacional',async()=>{
 for(const [env,date,state]of [['homologacao',NOW,'homologacao'],['producao',OLD,'desatualizada'],['producao',NOW,'conectada']]){
  const b=backend({secrets:configured,fetcher:async url=>response(url.includes('/query/')?{results:[['sra_luck_tela_aberta',env,4,date]]}:{id:604507})});
  const r=await b.posthogReport();assert.equal(r.estado,state);assert.equal(r.conexaoLiveVerificada,state==='conectada');
 }
});
test('401, 403, timeout e query inválida não viram status saudável nem vazam resposta',async()=>{
 for(const status of [401,403,429,500]){
  const b=backend({secrets:configured,fetcher:async()=>({ok:false,status,json:async()=>({secret:'upstream-secret'})})});
  const r=await b.posthogReport();assert.equal(r.conexaoLiveVerificada,false);assert.equal(r.metrics,null);
  assert.equal(JSON.stringify(r).includes('upstream-secret'),false);
 }
 const b=backend({secrets:configured,fetcher:async()=>{throw Error(configured.POSTHOG_PERSONAL_API_KEY)}});
 assert.equal(JSON.stringify(await b.posthogReport()).includes(configured.POSTHOG_PERSONAL_API_KEY),false);
});
test('projeto diferente e payload malformado não comprovam integração',async()=>{
 const wrong=backend({secrets:configured,fetcher:async()=>response({id:123})});
 assert.equal((await wrong.posthogReport()).estado,'erro_configuracao');
 const malformed=backend({secrets:configured,fetcher:async url=>response(url.includes('/query/')?{results:[['evento-arbitrario','producao',4,NOW]]}:{id:604507})});
 assert.equal((await malformed.posthogReport()).estado,'indisponivel');
});
test('Guardian exige evidência própria; outras fontes não atualizam heartbeat',async()=>{
 const seen=[];const b=backend({rest:async query=>{seen.push(query);return query.includes('source=eq.guardian')?[{source:'supabase',status:'healthy',observed_at:NOW}]:[]}});
 const r=await b.guardianReport();assert.equal(r.estado,'sem_coletas');assert.equal(r.lastRunAt,null);assert.equal(r.conexaoLiveVerificada,false);
 assert.ok(seen.some(x=>x.includes('source=eq.guardian')));
});
test('Guardian distingue coleta atual, atrasada e falha de leitura',async()=>{
 for(const [date,state]of [[NOW,'conectada'],[OLD,'desatualizada']]){
  const b=backend({rest:async query=>query.includes('source=eq.guardian')?[{source:'guardian',status:'warning',observed_at:date}]:[]});
  const r=await b.guardianReport();assert.equal(r.estado,state);assert.equal(r.conexaoLiveVerificada,state==='conectada');
 }
 const b=backend({rest:async()=>{throw Error('private storage failure')}});
 const r=await b.guardianReport();assert.equal(r.estado,'indisponivel');assert.equal(r.incidents,null);assert.equal(r.history,null);assert.equal(JSON.stringify(r).includes('private storage'),false);
});
test('endpoint exige sessão e origem; somente ações conhecidas são aceitas',async()=>{
 const no=backend({allowed:false});let res={};await no.handler({method:'GET'},res);assert.equal(res.statusCode,401);assert.equal(no.calls.length,0);
 const cross=backend({origin:false});res={};await cross.handler({method:'POST'},res);assert.equal(res.statusCode,403);
 const b=backend();res={};await b.handler({method:'POST',body:{action:'scan'}},res);assert.equal(res.statusCode,400);
 res={};await b.handler({method:'POST',body:{action:'verify'}},res);assert.equal(res.statusCode,200);assert.equal(b.audits.length,1);
});
test('perfil sem permissão de infraestrutura não recebe dados do Guardian',async()=>{
 let reads=0;const b=backend({permission:false,rest:async()=>{reads++;return[]}});
 const res={};await b.handler({method:'GET'},res);assert.equal(res.body.integracoes[1].estado,'proibida');assert.equal(reads,0);
 assert.equal(res.body.podeExecutarGuardian,false);assert.equal(res.body.podeConfigurar,false);
});
test('frontend preserva desconhecido quando backend falha e não usa proxy do negócio',async()=>{
 const {window}=parseHTML('<html><body></body></html>');
 const context={window,document:window.document,Date,console,DC:{esc:x=>String(x),api:async url=>{assert.equal(url,'/api/observability-integrations');return{ok:false}}}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/dev-console-observability.js'),'utf8'),context);
 const r=await window.DCObservability.load();assert.equal(r.integracoes.length,2);assert.equal(r.integracoes[0].conexaoLiveVerificada,false);
 const core=fs.readFileSync(path.join(__dirname,'../assets/dev-console-core.js'),'utf8');
 assert.match(core,/localApiPrefixes=\['\/api\/observability-integrations'/);
 const html=fs.readFileSync(path.join(__dirname,'../integracoes.html'),'utf8');
 assert.match(html,/DCObservability.load\(\)/);assert.match(html,/DCObservability.bindRefresh\(load\)/);
});
test('editor universal encaminha os novos provedores ao controle real',()=>{
 const opened=[];
 const window={DCObservability:{has:id=>['posthog','guardian'].includes(id),open:id=>opened.push(id)},testProvider:()=>{}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/dev-console-integracoes-editor.js'),'utf8'),{window,DCObservability:window.DCObservability});
 window.openProvider('posthog');window.openProvider('guardian');
 assert.deepEqual(opened,['posthog','guardian']);
});
test('cadastro da chave aparece na navegação real do drawer e abre por padrão',async()=>{
 const {window}=parseHTML('<html><body></body></html>');
 const writes=[];
 const esc=x=>String(x??'').replace(/[<>&"]/g,'');
 const DC={esc,chip:x=>'<span>'+esc(x)+'</span>',toast:()=>{},action:async(button,fn)=>{button.disabled=true;try{return await fn()}finally{button.disabled=false}},dateTimeFmt:new Intl.DateTimeFormat('pt-BR'),api:async(url,init)=>{if(init?.method==='POST')writes.push({url,body:init.body});return({ok:true,data:{
  podeConfigurar:true,integracoes:[{id:'posthog',nome:'PostHog',estado:'nao_configurada',credenciaisConfiguradas:false,projectId:'604507',metrics:null}],history:[],
 }})},openDrawer(title,html,options){
  const ov=window.document.createElement('div');ov.innerHTML='<aside class="dc-drawer"><div class="dc-drawer-body">'+html+'</div><footer>'+options.footer+'</footer></aside>';
  window.document.body.appendChild(ov);return ov;
 }};
 const context={window,document:window.document,Date,DC,console};
 const openOriginal=DC.openDrawer;
 DC.openDrawer=(...args)=>{const ov=openOriginal(...args);ov.querySelector('.dc-drawer-body').scrollTo=()=>{};return ov};
 vm.createContext(context);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/dev-console-integracoes.js'),'utf8'),context);
 context.DCIntegracoes=window.DCIntegracoes;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../assets/dev-console-observability.js'),'utf8'),context);
 await window.DCObservability.load();await window.DCObservability.open('posthog');
 const tab=window.document.querySelector('[data-aba="credenciais"]');
 assert.ok(tab,'a aba precisa existir na navegação do drawer compartilhado');
 assert.equal(tab.textContent,'Chave de acesso');
 assert.equal(tab.getAttribute('aria-selected'),'true');
 const form=window.document.querySelector('[data-posthog-form]');
 assert.ok(form);assert.equal(form.closest('[data-painel]').hidden,false);
 assert.match(form.textContent,/Salvar no cofre e verificar/);
 assert.ok(form.querySelector('details input[name="project"]'));
 const key=form.querySelector('[name="key"]');key.value='phx_qa_only';
 Object.defineProperty(form,'elements',{value:{key,project:form.querySelector('[name="project"]'),host:{value:'https://us.posthog.com'}}});
 form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
 for(let n=0;n<20&&writes.length<4;n++)await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(writes.map(x=>x.url),['/api/connections-secrets','/api/connections-secrets','/api/connections-secrets','/api/observability-integrations']);
 assert.equal(writes[2].body.key,'POSTHOG_PERSONAL_API_KEY');
 assert.equal(writes[3].body.action,'verify');
 assert.equal(key.value,'');
});
test('sem permissão o cadastro continua localizável, com instrução e sem campo de segredo',async()=>{
 const {window}=parseHTML('<html><body></body></html>');
 let tabs;
 const DC={esc:x=>String(x??''),dateTimeFmt:new Intl.DateTimeFormat('pt-BR'),chip:()=>'',api:async()=>({ok:true,data:{podeConfigurar:false,integracoes:[{id:'posthog',nome:'PostHog',metrics:null}],history:[]}})};
 const DCIntegracoes={abrirLivre(id,name,items){tabs=items;return window.document.createElement('div')}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/dev-console-observability.js'),'utf8'),{window,document:window.document,Date,DC,DCIntegracoes});
 await window.DCObservability.load();await window.DCObservability.open('posthog');
 const config=tabs.find(x=>x[0]==='credenciais');assert.ok(config);
 assert.match(config[2],/Seu perfil permite acompanhar/);
 assert.equal(config[2].includes('type="password"'),false);
});

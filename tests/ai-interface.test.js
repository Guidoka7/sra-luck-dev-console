const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const {parseHTML}=require('linkedom');const {randomUUID}=require('node:crypto');
const source=fs.readFileSync(require.resolve('../assets/dev-console-ai.js'),'utf8');
const resultsSource=fs.readFileSync(require.resolve('../assets/dev-console-ai-results.js'),'utf8');
const ID='12345678-1234-1234-1234-123456789abc';
function ui({manage=true,execute=true,connection=null,mcpOutput=null}={}){
 const {window}=parseHTML('<html><body><button data-tab="ai"></button><button data-ai-new="openai" hidden></button><button data-ai-new="mcp" hidden></button><button id="aiRefresh"></button><div id="inAiConnections"></div><div id="inAiHistory"></div></body></html>');
 const writes=[],confirmations=[];
 const state={connections:connection?[connection]:[],runs:[],events:[],canManage:manage,canExecute:execute};
 const DC={esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'),dateTimeFmt:new Intl.DateTimeFormat('pt-BR'),chip:x=>'<span>'+x+'</span>',toast:()=>{},modal:async(...a)=>{confirmations.push(a);return true;},action:async(b,fn)=>{b.disabled=true;try{return await fn();}finally{b.disabled=false;}},api:async(url,options={})=>{
  assert.ok(url.startsWith('/api/ai-connections'));if(url.includes('?id='))return{ok:true,data:{connection:state.connections[0]}};
  if(options.method==='POST'){writes.push(options.body);if(options.body.action==='save'){const c={...options.body,id:ID,revision:randomUUID(),models:[],tools:[],approved_tools:{},key_configured:true};state.connections=[c];return{ok:true,data:{connection:c}};}if(options.body.action==='mcp_call' && mcpOutput)return{ok:true,data:{status:'succeeded',output:{result:mcpOutput}}};return{ok:true,data:{status:'succeeded',output:{text:'<img src=x onerror=alert(1)>'}}};}
  return{ok:true,data:state};
 },openDrawer(title,body){const ov=window.document.createElement('div');ov.innerHTML=body;window.document.body.appendChild(ov);return ov;}};
 class FormDataForTest{constructor(form){this.pairs=[...form.querySelectorAll('input,select,textarea')].filter(n=>n.name&&(!['checkbox','radio'].includes(n.type)||n.checked)).map(n=>[n.name,n.value]);}[Symbol.iterator](){return this.pairs[Symbol.iterator]();}}
 const context={window,document:window.document,DC,Date,crypto:{randomUUID},FormData:FormDataForTest,console};vm.runInNewContext(resultsSource,context);vm.runInNewContext(source,context);window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
 const click=node=>node.dispatchEvent(new window.Event('click',{bubbles:true}));
 return{window,state,writes,confirmations,click};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('nova aba usa rota local, não altera APIs personalizadas e apresenta estados sem simular conexão',async()=>{
 const u=ui();await u.window.DCAi.load();assert.match(u.window.document.body.textContent,/Nenhuma conexão cadastrada/);assert.equal(u.window.document.querySelector('[data-ai-new="openai"]').hidden,false);
 const html=fs.readFileSync(require.resolve('../integracoes.html'),'utf8');assert.match(html,/data-tab="ai"/);assert.match(html,/id="tab-custom"/);assert.match(html,/\['services','custom','ai','history'\]/);
 const core=fs.readFileSync(require.resolve('../assets/dev-console-core.js'),'utf8');assert.match(core,/localApiPrefixes=.*'\/api\/ai-connections'/);
});
test('viewer não recebe controles de configuração ou execução',async()=>{
 const c={id:ID,name:'Conexão',kind:'mcp',endpoint:'https://mcp.example.com/mcp',tools:[],approved_tools:{},enabled:false,daily_limit:20,models:[]};const u=ui({manage:false,execute:false,connection:c});await u.window.DCAi.load();assert.equal(u.window.document.querySelector('[data-ai-new="mcp"]').hidden,true);assert.equal(u.window.document.querySelector('[data-ai-action]'),null);
});
test('formulário limpa a chave após salvar e mantém o fluxo de descoberta explícito',async()=>{
 const u=ui();await u.window.DCAi.load();u.click(u.window.document.querySelector('[data-ai-new="openai"]'));const f=u.window.document.querySelector('[data-ai-form]');
 Object.defineProperty(f,'elements',{value:{secret:f.querySelector('[name="secret"]'),enabled:f.querySelector('[name="enabled"]')}});f.elements.secret.value='credential-for-tests';
 f.dispatchEvent(new u.window.Event('submit',{bubbles:true,cancelable:true}));await tick();await tick();
 assert.equal(u.writes.length,1);assert.equal(u.writes[0].action,'save');assert.equal(u.writes[0].secret,'credential-for-tests');assert.equal(f.elements.secret.value,'');assert.match(f.textContent,/Configuração salva/);assert.equal(u.writes.some(w=>w.action==='generate'),false);
});
test('execução pede confirmação, mostra saída como texto e não reenvia automaticamente',async()=>{
 const c={id:ID,revision:ID,name:'OpenAI <script>',kind:'openai',endpoint:'https://api.openai.com',enabled:true,key_configured:true,model:'model',models:['model'],tools:[],approved_tools:{},daily_limit:20,max_output_tokens:128,connectionState:'verified'};const u=ui({connection:c});await u.window.DCAi.load();assert.equal(u.window.document.querySelector('script'),null);u.click(u.window.document.querySelector('[data-ai-action="run"]'));await tick();
 const f=u.window.document.querySelector('[data-ai-run]');Object.defineProperty(f,'elements',{value:{prompt:f.querySelector('[name="prompt"]')}});f.elements.prompt.value='Mensagem técnica';f.dispatchEvent(new u.window.Event('submit',{bubbles:true,cancelable:true}));await tick();await tick();
 assert.equal(u.confirmations.length,1);assert.equal(u.writes.length,1);assert.equal(u.writes[0].confirmed,true);assert.equal(f.querySelector('[type="submit"]').disabled,true);assert.equal(f.querySelector('[data-ai-output] img'),null);assert.match(f.querySelector('[data-ai-output]').textContent,/<img/);
});

test('consulta MCP exibe resultado humano, mantém JSON recolhido e não exige argumentos vazios',async()=>{
 const tool={name:'system_monitoring_status',digest:'abc',inputSchema:{type:'object',properties:{},required:[]}};
 const conn={id:ID,revision:ID,name:'SRA MCP',kind:'mcp',endpoint:'https://mcp.example.com/mcp',enabled:true,
  key_configured:true,tools:[tool],approved_tools:{system_monitoring_status:'abc'},daily_limit:20,models:[]};
 const result=JSON.stringify({content:[{type:'text',text:JSON.stringify({
  fontes:[{fonte:'guardian',estado:'healthy',observado_em:'2026-10-16T13:00:00Z'},
          {fonte:'vercel',estado:'degraded',observado_em:'2026-10-16T13:00:00Z'}],incompleto:false
 })}]});
 const u=ui({connection:conn,mcpOutput:result});
 await u.window.DCAi.load();
 u.click(u.window.document.querySelector('[data-ai-action="run"]'));await tick();
 const f=u.window.document.querySelector('[data-ai-run]');
 assert.ok(f);assert.match(f.textContent,/O que deseja consultar/);
 assert.equal(f.querySelector('[data-ai-args]').hasAttribute('hidden'),true);
 f.dispatchEvent(new u.window.Event('submit',{bubbles:true,cancelable:true}));await tick();await tick();
 const output=f.querySelector('[data-ai-output]');
 assert.match(output.textContent,/Resumo do monitoramento/);
 assert.match(output.textContent,/Vercel/);
 assert.match(output.textContent,/Atenção/);
 const technical=output.querySelector('details');assert.ok(technical);
 assert.equal(technical.hasAttribute('open'),false);
 assert.equal(u.writes.length,1);assert.equal(u.writes[0].action,'mcp_call');
 assert.equal(u.writes[0].tool,'system_monitoring_status');
 assert.deepEqual(JSON.parse(JSON.stringify(u.writes[0].arguments)),{});
});

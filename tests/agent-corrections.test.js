const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('../api/_lib/agent-policy');
const path='assets/widget.js',before='function render(x) { return x.label; }';
const proposal={path,content:'function render(x) { return x?.label || ""; }',summary:'Trata ausência de dados.',test:'Abrir componente sem dados e confirmar ausência de exceção.'};
test('small UI patch is prepared without executing generated source',()=>{
 const patch=P.validatePatch(proposal,before,path);assert.equal(patch.changedLines,1);assert.match(patch.content,/\?\./);
 P.validatePatch({...proposal,content:'globalThis.compromised = true; throw new Error("stop");'},before,path);
 assert.equal(globalThis.compromised,undefined);
});
test('traversal, security, finance, CRM and dependency paths cannot be edited automatically',()=>{
 for(const p of ['assets/../api/auth.js','src/components/auth/Login.tsx','src/pages/Financeiro.tsx','src/components/CRM.tsx','package.json','assets/a%2e.js','assets/a\\b.js','.github/workflows/test.yml'])assert.equal(P.allowedPath(p),false,p);
});
test('new outbound calls, credentials and dynamic execution require review',()=>{
 for(const content of ['fetch("/send");','eval("payload");','const token="Bearer abc";','const x=process.env.SECRET;','document.body.innerHTML = value;'])assert.throws(()=>P.validatePatch({...proposal,content},before,path),/PATCH_REQUIRES_REVIEW/);
});
test('syntax errors and oversized patches never become drafts',()=>{
 assert.throws(()=>P.validatePatch({...proposal,content:'function {'},before,path),/PATCH_SYNTAX_INVALID/);
 assert.throws(()=>P.validatePatch({...proposal,content:Array.from({length:61},(_,i)=>'// '+i).join('\n')},before,path),/PATCH_TOO_LARGE/);
});
test('automatic target comes from a scoped file in evidence',()=>{
 assert.equal(P.evidencePath({pacote:{componente:'Payment'}}),null);
 assert.equal(P.evidencePath({pacote:{amostras:[{detalhes:{stack:'at src/components/Widget.tsx:12'}}]}}),'src/components/Widget.tsx');
});
test('READY deploy and disappearing alerts alone do not establish resolution',()=>{
 const args={deployment:{id:'dpl_a',readyState:'READY',target:'production',meta:{githubCommitSha:'abc'}},productionId:'dpl_a',sha:'abc',found:{configurado:true,fontes:[{ok:true}],problemas:[]},problemId:'bug:a',since:'2026-10-16T00:00:00Z',now:Date.parse('2026-10-17T01:00:00Z')};
 assert.equal(P.resolvedEvidence(args),true);
 assert.equal(P.resolvedEvidence({...args,sha:'other'}),false);
 assert.equal(P.resolvedEvidence({...args,productionId:'dpl_b'}),false);
 assert.equal(P.resolvedEvidence({...args,since:'2026-10-17T00:30:00Z'}),false);
 assert.equal(P.resolvedEvidence({...args,found:{...args.found,fontes:[{ok:false}]}}),false);
 assert.equal(P.resolvedEvidence({...args,found:{...args.found,problemas:[{id:'bug:a'}]}}),false);
});
function loadOps(rest,extra={}){
 const files=['../api/_lib/supabase','../api/_lib/ai-connections','../api/_lib/rbac','../api/_lib/problems','../api/_lib/ai'];
 const mocks=[{rest,getProfileById:extra.getProfileById|| (async()=>null)},{execute:extra.execute|| (async()=>{throw Error('Unexpected external call')})},{hasPermission:()=>true},{detect:extra.detect|| (async()=>({configurado:true,problemas:[]}))},{safeContext:p=>p}];
 const old=files.map(x=>require.cache[require.resolve(x)]);
 files.forEach((x,i)=>require.cache[require.resolve(x)]={id:require.resolve(x),filename:require.resolve(x),loaded:true,exports:mocks[i]});
 const id=require.resolve('../api/_lib/agent-operations');delete require.cache[id];const ops=require(id);
 files.forEach((x,i)=>{const key=require.resolve(x);if(old[i])require.cache[key]=old[i];else delete require.cache[key]});delete require.cache[id];return ops;
}
test('manual MCP mode blocks API-based code generation before reserving or reading code',async()=>{
 const calls=[];const ops=loadOps(async q=>{calls.push(q);return q.startsWith('dev_agent_settings')?[{ai_connection_id:'11111111-1111-1111-1111-111111111111'}]:[{enabled:true,kind:'openai',last_status:'error'}]});
 await assert.rejects(()=>ops.prepare({id:'actor'},{problem_id:'bug'}),/MANUAL_ANALYSIS_ONLY/);assert.equal(calls.length,1);
});
test('mutated patch hash blocks commit without any repository write',async()=>{
 const ops=loadOps(async()=>[{state:'draft',patch_hash:'reviewed'}]);
 await assert.rejects(()=>ops.commit({}, {id:'11111111-1111-1111-1111-111111111111',patch_hash:'changed'}),/RELEASE_BLOCKED/);
});
test('unapproved MCP tool blocks before an external invocation',async()=>{
 const ops=loadOps(async q=>q.startsWith('dev_agent_settings')?[{mcp_connection_id:'11111111-1111-1111-1111-111111111111'}]:[{enabled:true,last_status:'verified',tools:[{name:'crm_sync_progress',digest:'changed'}],approved_tools:{crm_sync_progress:'old'}}]);
 await assert.rejects(()=>ops.feed({}),/MCP_TOOL_DENIED/);
});
test('drawer shows MCP data and provider failure without inventing code actions',async()=>{
 const {parseHTML}=require('linkedom'),vm=require('node:vm'),fs=require('node:fs');
 const {window}=parseHTML('<html><body><div><button id="refreshBtn"></button></div></body></html>');
 const state={settings:{automatic:true},connections:[],suggested:{},report:{observed_at:new Date().toISOString(),data:{system_monitoring_status:{incompleto:true,fontes:[]}}},intelligence:require('../api/_lib/agent-intelligence').assess([]),fixes:[],blockers:['MCP_UNAVAILABLE'],canConfigure:false,canPrepare:false,canRelease:false};
 const writes=[];
 const DC={esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),api:async(url,o)=>{if(o?.method==='POST')writes.push(o);return {ok:true,data:state};},poll:()=>{},toast:()=>{},openDrawer:(title,body)=>{window.document.querySelector('.dc-overlay')?.remove();const e=window.document.createElement('div');e.className='dc-overlay';e.innerHTML=body;window.document.body.appendChild(e);return e;}};
 const ctx={window,document:window.document,DC,Date,console};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-ai-results.js'),'utf8'),ctx);
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-agent-operations.js'),'utf8'),ctx);
 window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
 await new Promise(setImmediate);await window.AgentOperations.show();
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/A conexão MCP não foi verificada/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Resumo do monitoramento/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Análise operacional/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Análise por regras · sem chamada de IA/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Fontes com registros recentes: 0\/8/);
 assert.equal(window.document.querySelector('#agentCommit'),null);assert.equal(window.document.querySelector('#agentDeploy'),null);
 assert.equal(writes.length,0);
});

test('overview evaluates only configured MCP history without invoking AI or extra MCP calls',async()=>{
 const id='11111111-1111-1111-1111-111111111111',calls=[];
 const ops=loadOps(async q=>{calls.push(q);
  if(q.startsWith('dev_agent_settings'))return [{mcp_connection_id:id}];
  if(q.startsWith('dev_ai_connections'))return [];
  return [];
 });
 const out=await ops.overview({});
 assert.equal(out.intelligence.mode,'rules');assert.equal(out.intelligence.status,'insufficient');
 assert.ok(calls.some(q=>q.startsWith('dev_agent_reports?connection_id=eq.'+id)&&q.endsWith('limit=14')));
});

test('scheduled cycle stops before MCP calls when configuring user is inactive',async()=>{
 const calls=[];
 const ops=loadOps(async(q,o)=>{calls.push(q);if(q.startsWith('dev_agent_settings?')&&!o)return [{automatic:true,configured_by:'owner'}];if(q==='rpc/dev_agent_claim_tick')return true;return [];});
 const r=await ops.tick();assert.deepEqual(r.errors,['CONFIGURING_USER_UNAVAILABLE']);
 assert.ok(!calls.some(q=>q.startsWith('dev_ai_connections')));
 assert.ok(calls.filter(q=>q.startsWith('dev_agent_settings?')).length>=3);
});
test('scheduled collection uses the authorized configuring principal, not a synthetic viewer',async()=>{
 const actors=[];const toolNames=['crm_sync_progress','system_monitoring_status'];
 const connection={id:'11111111-1111-1111-1111-111111111111',enabled:true,last_status:'verified',revision:'revision',tools:toolNames.map(name=>({name,digest:name})),approved_tools:Object.fromEntries(toolNames.map(name=>[name,name]))};
 const ops=loadOps(async(q,o)=>{
  if(q.startsWith('dev_agent_settings?')&&!o)return [{automatic:true,configured_by:'owner',mcp_connection_id:connection.id}];
  if(q==='rpc/dev_agent_claim_tick')return true;
  if(q.startsWith('dev_ai_connections?'))return [connection];
  return [];
 },{getProfileById:async()=>({id:'owner',active:true,role:'owner'}),execute:async(input,actor)=>{actors.push(actor.id);return {status:'succeeded',output:{result:JSON.stringify({content:[{type:'text',text:'{"ok":true}'}]})}}}});
 assert.deepEqual((await ops.tick()).errors,[]);assert.deepEqual(actors,['owner','owner']);
});

test('manual ChatGPT/Work choice persists without selecting an OpenAI API connection',async()=>{
 const mcp='11111111-1111-1111-1111-111111111111',writes=[],tools=['crm_sync_progress','system_monitoring_status'];
 const mc={id:mcp,kind:'mcp',enabled:true,last_status:'verified',tools:tools.map(name=>({name,digest:name})),approved_tools:Object.fromEntries(tools.map(n=>[n,n]))};
 const ops=loadOps(async(q,options)=>{
  if(options?.method==='POST'){writes.push({q,body:JSON.parse(options.body)});return [{}];}
  if(q.startsWith('dev_ai_connections?id=eq.'))return [mc];
  if(q.startsWith('dev_ai_connections?'))return [mc];
  return [];
 });
 await ops.configure({id:'owner'},{mcp_connection_id:mcp,analysis_route:'work',manual_model:'GPT-6.1 Sol',automatic:true});
 assert.equal(writes.length,1);
 assert.equal(writes[0].body.analysis_route,'work');
 assert.equal(writes[0].body.manual_model,'GPT-6.1 Sol');
 assert.equal(writes[0].body.ai_connection_id,null);
 assert.equal(writes[0].body.automatic,true);
});
test('deterministic diagnosis returns grounded MCP-only result even when OpenAI is broken',async()=>{
 let modelCalls=0;
 const ops=loadOps(async q=>{
  if(q.startsWith('dev_agent_settings'))return [{analysis_route:'work',manual_model:'GPT-6.1 Sol',mcp_connection_id:'11111111-1111-1111-1111-111111111111'}];
  if(q.startsWith('dev_agent_reports'))return [];
  return [];
 },{detect:async()=>({configurado:true,problemas:[{id:'bug:test',titulo:'Tela não abre',tipo:'codigo',severidade:'high',descricao:'Falha reportada na abertura.'}]}),execute:async()=>{modelCalls++;throw Error('model call forbidden')}});
 const result=await ops.analyse({id:'owner'},'bug:test');
 assert.equal(result.ok,true);
 assert.equal(result.modo,'deterministic');
 assert.match(result.texto,/Execução de IA: NÃO REALIZADA/);
 assert.match(result.texto,/GPT-6.1 Sol/);
 assert.match(result.texto,/NÃO VERIFICADO/);
 assert.equal(modelCalls,0);
});

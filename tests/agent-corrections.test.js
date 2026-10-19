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
test('broken existing OpenAI blocks preparation before reserving or reading code',async()=>{
 const calls=[];const ops=loadOps(async q=>{calls.push(q);return q.startsWith('dev_agent_settings')?[{ai_connection_id:'11111111-1111-1111-1111-111111111111'}]:[{enabled:true,kind:'openai',last_status:'error'}]},{detect:async()=>({configurado:true,problemas:[{id:'bug',tipo:'codigo',dominio:'app'}]})});
 await assert.rejects(()=>ops.prepare({id:'actor'},{problem_id:'bug'}),/AI_UNAVAILABLE/);assert.equal(calls.length,2);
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
 const state={settings:{automatic:true},connections:[],suggested:{},report:{observed_at:new Date().toISOString(),data:{system_monitoring_status:{incompleto:true,fontes:[]}}},intelligence:require('../api/_lib/agent-intelligence').assess([]),crm_specialists:require('../api/_lib/crm-specialists').assess(null),fixes:[],blockers:['AI_UNAVAILABLE'],canConfigure:false,canPrepare:false,canRelease:false};
 const writes=[];
 const DC={esc:x=>String(x??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),api:async(url,o)=>{if(o?.method==='POST')writes.push(o);return {ok:true,data:state};},poll:()=>{},toast:()=>{},openDrawer:(title,body)=>{window.document.querySelector('.dc-overlay')?.remove();const e=window.document.createElement('div');e.className='dc-overlay';e.innerHTML=body;window.document.body.appendChild(e);return e;}};
 const ctx={window,document:window.document,DC,Date,console};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-ai-results.js'),'utf8'),ctx);
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-agent-operations.js'),'utf8'),ctx);
 window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
 await new Promise(setImmediate);await window.AgentOperations.show();
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/A conexão ChatGPT ou Claude precisa estar ativa/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Resumo do monitoramento/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Análise operacional/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Conferência automática dos dados recebidos pelo MCP/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Fontes com registros recentes: 0\/8/);
 assert.equal(window.document.querySelector('#agentCommit'),null);assert.equal(window.document.querySelector('#agentDeploy'),null);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Especialistas de sincronização CRM/);
 assert.match(window.document.querySelector('#agentOpsDrawer').textContent,/Faltam dados para concluir/);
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
 assert.equal(out.crm_specialists.agents.length,5);assert.deepEqual(out.blockers,['MCP_CONNECTION_NOT_FOUND']);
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
test('a correction stays in its agent report when the current alert disappears',async()=>{
 const {parseHTML}=require('linkedom'),vm=require('node:vm'),fs=require('node:fs');const {window}=parseHTML('<html><body></body></html>');
 const state={fixes:[{id:'fix-a',repo:'sra',problem_id:'bug:old',title:'Correção acompanhada',state:'verifying',notice:'Observando a versão publicada.'}],blockers:[]};
 const DC={esc:x=>String(x??''),api:async()=>({ok:true,data:state}),toast:()=>{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/dev-console-agent-operations.js'),'utf8'),{window,document:window.document,DC,Date});await window.AgentOperations.refresh();
 assert.match(window.AgentOperations.cardsFor([],'bugs'),/Correção acompanhada/);
 assert.doesNotMatch(window.AgentOperations.cardsFor([],'notificacoes'),/Correção acompanhada/);
});

test('preparation resolves agent identity from detected problem, not caller input',()=>{
 const fs=require('node:fs');
 const source=fs.readFileSync(require.resolve('../api/_lib/agent-operations'),'utf8');
 const segment=source.slice(source.indexOf('async function prepare('),source.indexOf('async function analyse('));
 assert.match(segment,/const agentId=require\('\.\/agents'\)\.agentOf\(p\)/);
 assert.match(segment,/input\.agent_id&&input\.agent_id!==agentId/);
 assert.match(segment,/s\.agent_profiles\?\.\[agentId\]\?\.enabled===false/);
 assert.doesNotMatch(segment,/const agentId=String\(input\.agent_id/);
});

test('overview identifies absent agents schema without faking a healthy report',async()=>{
 const missing=Object.assign(new Error('schema absent'),{data:{code:'PGRST205'}});
 const ops=loadOps(async query=>{
  if(query.startsWith('dev_ai_connections'))return [];
  if(query.startsWith('dev_agent_settings')||query.startsWith('dev_agent_fixes')||query.startsWith('dev_agent_ai_runs'))throw missing;
  return [];
 });
 const out=await ops.overview({role:'owner'});
 assert.equal(out.schemaReady,false);
 assert.equal(out.aiRunsAvailable,false);
 assert.deepEqual(out.blockers,['AGENT_SCHEMA_PENDING','MCP_CONNECTION_NOT_FOUND']);
 assert.equal(out.canConfigure,false);
 assert.deepEqual(out.fixes,[]);
});
test('overview does not suppress database authentication or connectivity errors',async()=>{
 const error=Object.assign(new Error('database unauthorized'),{status:401,data:{code:'42501'}});
 const ops=loadOps(async query=>{if(query.startsWith('dev_agent_settings'))throw error;return [];});
 await assert.rejects(()=>ops.overview({}),/database unauthorized/);
});
test('unapplied migration never enables scheduled agents or assigns AI automatically',()=>{
 const fs=require('node:fs');
 const sql=fs.readFileSync(require.resolve('../supabase/migrations/20261016215811_agent_mcp_corrections.sql'),'utf8');
 assert.match(sql,/select 'default',m\.id,null,false,m\.updated_by/);
});

test('first configuration does not activate scheduled execution or silently choose AI',async()=>{
 const id='11111111-1111-1111-1111-111111111111';
 const tools=P.READ_TOOLS.map(name=>({name,digest:name}));
 const mcp={id,kind:'mcp',enabled:true,last_status:'verified',tools,approved_tools:Object.fromEntries(tools.map(t=>[t.name,t.digest]))};
 let saved=null;
 const ops=loadOps(async(q,init={})=>{
  if(q.startsWith('dev_ai_connections?enabled=eq.true'))return [mcp];
  if(q.startsWith('dev_agent_settings?id=eq.default'))return [];
  if(q.startsWith('dev_ai_connections?id=eq.'))return [mcp];
  if(q.startsWith('dev_agent_settings?on_conflict=')){saved=JSON.parse(init.body);return [saved];}
  return [];
 });
 const r=await ops.configure({id:'actor'},{mcp_connection_id:id});
 assert.equal(r.ok,true);
 assert.equal(saved.automatic,false);
 assert.equal(saved.ai_connection_id,null);
 assert.deepEqual(saved.agent_profiles,{});
});

test('simulated MCP collection feeds Claude analysis and stores only execution metadata',async()=>{
 const mcpId='11111111-1111-1111-1111-111111111111';
 const aiId='22222222-2222-2222-2222-222222222222';
 const actor={id:'33333333-3333-3333-3333-333333333333'};
 const names=['crm_sync_progress','system_monitoring_status'];
 const mcp={id:mcpId,kind:'mcp',enabled:true,last_status:'verified',revision:'revision-mcp',tools:names.map(name=>({name,digest:name})),approved_tools:Object.fromEntries(names.map(name=>[name,name]))};
 const ai={id:aiId,kind:'anthropic',enabled:true,last_status:'verified',revision:'revision-ai',model:'claude-verified',models:['claude-verified']};
 const savedReports=[],runs=[],operations=[];
 const rest=async(query,request={})=>{
  if(query.startsWith('dev_agent_settings?id='))return [{mcp_connection_id:mcpId,ai_connection_id:aiId,agent_profiles:{bugs:{enabled:true,ai_connection_id:aiId,model:'claude-verified'}}}];
  if(query.startsWith('dev_ai_connections?id='))return [query.includes(mcpId)?mcp:ai];
  if(query==='dev_agent_reports'&&request.method==='POST'){const report=JSON.parse(request.body);savedReports.push(report);return [report];}
  if(query.startsWith('dev_agent_reports?'))return savedReports.slice().reverse();
  if(query==='dev_agent_ai_runs'&&request.method==='POST'){const record=JSON.parse(request.body);runs.push(record);return [record];}
  if(query.startsWith('dev_agent_ai_runs?id=eq.')&&request.method==='PATCH'){
   Object.assign(runs[0],JSON.parse(request.body));return [runs[0]];
  }
  return [];
 };
 const execute=async(input)=>{
  operations.push({action:input.action,tool:input.tool,model:input.model_override});
  if(input.action==='mcp_call'){
   const response=input.tool==='crm_sync_progress'?{status:'ok',verificado_em:new Date().toISOString(),leitura:{funis_selecionados:1,funis_lidos:1,passada_concluida:true,importacoes_com_erro_ultimas_24h:0,aguardando_revisao:0}}:{fontes:[]};
   return {status:'succeeded',output:{result:JSON.stringify({content:[{type:'text',text:JSON.stringify(response)}]})}};
  }
  if(input.action==='generate')return {status:'succeeded',output:{text:'Análise técnica com evidências, sem alterar o CRM.'}};
  throw new Error('Unexpected action');
 };
 const ops=loadOps(rest,{execute,detect:async()=>({configurado:true,problemas:[{id:'bug:network',tipo:'codigo',dominio:'app',titulo:'Falha de conexão'}]})});
 const report=await ops.feed(actor);
 assert.equal(report.connection_id,mcpId);
 assert.deepEqual(operations.slice(0,2).map(o=>o.tool),names);
 const analysis=await ops.analyse(actor,'bug:network');
 assert.equal(analysis.modelo,'claude-verified');
 assert.equal(operations.at(-1).model,'claude-verified');
 assert.equal(runs.length,1);
 assert.equal(runs[0].agent_id,'bugs');
 assert.equal(runs[0].status,'succeeded');
 assert.equal(runs[0].provider,'anthropic');
 assert.equal(JSON.stringify(runs).includes('Análise técnica'),false);
 assert.equal(JSON.stringify(runs).includes('crm_sync_progress'),false);
});

test('MCP-only analysis explains available evidence without invoking any AI provider',async()=>{
 const mcpId='11111111-1111-1111-1111-111111111111',calls=[];
 const ops=loadOps(async q=>{
  if(q.startsWith('dev_agent_settings?id='))return [{mcp_connection_id:mcpId,analysis_route:'mcp',agent_profiles:{}}];
  if(q.startsWith('dev_agent_reports?'))return [];
  return [];
 },{detect:async()=>({configurado:true,problemas:[{id:'bug:connection',titulo:'Erro de conexão',dominio:'app',explicacao:{oQue:'A fonte não respondeu.',comoResolver:['Verificar o serviço de origem.']}}]}),execute:async x=>{calls.push(x);throw Error('LLM must not run');}});
 const r=await ops.analyse({id:'actor'},'bug:connection');
 assert.equal(r.ok,true);
 assert.equal(r.modo,'rules');
 assert.match(r.texto,/sem IA generativa/);
 assert.match(r.texto,/dados insuficientes/);
 assert.match(r.texto,/Verificar o serviço de origem/);
 assert.equal(calls.length,0);
});
test('MCP-only scheduled cycle does not attempt automatic AI code generation',async()=>{
 const mcpId='11111111-1111-1111-1111-111111111111',calls=[];
 const ops=loadOps(async(q,init={})=>{
  calls.push(q);
  if(q.startsWith('dev_agent_settings?id='))return [{automatic:true,analysis_route:'mcp',ai_connection_id:'22222222-2222-2222-2222-222222222222',mcp_connection_id:mcpId,configured_by:'owner',agent_profiles:{}}];
  if(q==='rpc/dev_agent_claim_tick')return true;
  if(q.startsWith('dev_agent_reports?'))return [{connection_id:mcpId,observed_at:new Date().toISOString(),data:{}}];
  return [];
 },{getProfileById:async()=>({id:'owner',active:true,role:'owner'}),detect:async()=>({configurado:true,problemas:[{id:'bug:connection',tipo:'codigo',dominio:'app',pacote:{arquivo:'assets/widget.js'}}]})});
 const result=await ops.tick();
 assert.deepEqual(result.errors,[]);
 assert.equal(calls.some(q=>q.startsWith('dev_ai_connections')),false);
 assert.equal(calls.some(q=>q.startsWith('dev_agent_fixes?problem_id')),false);
});

test('paused MCP remains visible but is not counted as connected or suggested',async()=>{
 const id='11111111-1111-1111-1111-111111111111';
 const ops=loadOps(async q=>{
  if(q.startsWith('dev_agent_settings'))return [{mcp_connection_id:id,analysis_route:'mcp',agent_profiles:{}}];
  if(q.startsWith('dev_ai_connections?select='))return [{id,name:'MCP pausado',kind:'mcp',enabled:false,last_status:'verified',tools:[],approved_tools:{}}];
  return [];
 });
 const result=await ops.overview({});
 assert.equal(result.connections.length,1);
 assert.equal(result.connections[0].enabled,false);
 assert.equal(result.suggested.mcp,undefined);
 assert.equal(result.diagnostic.mcp.verified,false);
 assert.equal(result.diagnostic.mcp.toolsApproved,false);
 assert.equal(result.blockers.includes('MCP_CONNECTION_NOT_FOUND'),false);
});
test('MCP-only mode never labels a failed optional AI connection as blocker',async()=>{
 const mcp='11111111-1111-1111-1111-111111111111',ai='22222222-2222-2222-2222-222222222222';
 const tools=P.READ_TOOLS.map(name=>({name,digest:name}));
 const all=[
  {id:mcp,name:'MCP operacional',kind:'mcp',enabled:true,last_status:'verified',tools,approved_tools:Object.fromEntries(tools.map(t=>[t.name,t.digest]))},
  {id:ai,name:'IA com erro',kind:'openai',enabled:true,last_status:'error',model:'test-model',models:['test-model']}
 ];
 const setup=route=>loadOps(async query=>{
  if(query.startsWith('dev_agent_settings'))return [{mcp_connection_id:mcp,ai_connection_id:ai,analysis_route:route}];
  if(query.startsWith('dev_ai_connections?select='))return all;
  return [];
 });
 const rules=await setup('mcp').overview({});
 assert.equal(rules.diagnostic.mcp.verified,true);
 assert.equal(rules.blockers.includes('AI_UNAVAILABLE'),false);
 const generated=await setup('ai').overview({});
 assert.equal(generated.blockers.includes('AI_UNAVAILABLE'),true);
});

test('AI analysis mode requires an explicitly configured global or individual provider',async()=>{
 const id='11111111-1111-1111-1111-111111111111';
 const mcp={id,kind:'mcp',enabled:true,last_status:'verified',tools:[],approved_tools:{}};
 let writes=0;
 const ops=loadOps(async(q,init={})=>{
  if(q.startsWith('dev_agent_settings?id='))return [];
  if(q.startsWith('dev_ai_connections?select='))return [mcp];
  if(q.startsWith('dev_ai_connections?id='))return [mcp];
  if(init.method==='POST'){writes++;return [];}
  return [];
 });
 await assert.rejects(()=>ops.configure({id:'actor'},{mcp_connection_id:id,analysis_route:'ai'}),/AI_UNAVAILABLE/);
 assert.equal(writes,0);
});
test('UI does not silently pick a suggested AI when no global provider was selected',()=>{
 const fs=require('node:fs');
 const file=fs.readFileSync(require.resolve('../assets/dev-console-agent-operations.js'),'utf8');
 assert.match(file,/option\(c,s\?\.ai_connection_id\|\|null\)/);
 assert.doesNotMatch(file,/option\(c,s\?\.ai_connection_id\|\|state\.suggested\.ai\)/);
});

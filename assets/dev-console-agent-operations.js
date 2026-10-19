/* Agent reports and corrections stay inside the existing drawer. */
(()=>{'use strict';
 const API='/api/agentes?resource=operations';let state=null,open=false,detailId=null,lastNotice='';
 const labels={preparing:'Preparando',draft:'Pronta para revisão',committing:'Criando commit',awaiting_ci:'Aguardando CI',deploying:'Publicando',verifying:'Em verificação',resolved:'Resolvido e verificado',not_resolved:'Falha continua',unknown:'Revisão necessária',failed:'Falhou'};
 const esc=x=>DC.esc(String(x??''));
 async function request(action,extra={}){const r=await DC.api(API,{method:'POST',body:{action,...extra},timeout:60000});if(!r.ok){DC.toast(r.data?.erro||r.error||'Operação indisponível.',true);return null}return r.data;}
 function fmt(x){return x?new Date(x).toLocaleString('pt-BR'):'Sem registro';}
 async function refresh(){const r=await DC.api(API,{timeout:15000});if(!r.ok)return;state=r.data;
  const changed=state.fixes.find(x=>['resolved','not_resolved','failed'].includes(x.state));
  if(changed&&lastNotice!==changed.id+changed.updated_at){if(lastNotice)DC.toast(changed.notice,changed.state!=='resolved');lastNotice=changed.id+changed.updated_at;}
  const button=document.getElementById('agentOpsButton');if(button)button.textContent='Relatório e correções'+(state.fixes.filter(x=>x.state==='draft').length?' · '+state.fixes.filter(x=>x.state==='draft').length:'');
  if(open&&document.getElementById('agentOpsDrawer')&&!detailId&&!document.activeElement?.matches('input,select'))render();
 }
 function option(c,id){return `<option value="${esc(c.id)}"${c.id===id?' selected':''}>${esc(c.name)} · ${esc(c.status)}${c.model?' · '+esc(c.model):''}</option>`;}
 function settings(){const s=state.settings,choices=state.connections;
  if(!state.canConfigure)return '';
  const mode=s?.analysis_route||'mcp',model=s?.manual_model||'';
  return `<details><summary>Conexão MCP e modelo (seleção manual)</summary>
   <label>MCP existente<select id="agentMcp">${choices.filter(x=>x.kind==='mcp').map(c=>option(c,s?.mcp_connection_id||state.suggested.mcp)).join('')}</select></label>
   <label>Ambiente de análise<select id="agentRoute">
     ${[['mcp','MCP · diagnóstico por regras, sem IA'],['chatgpt','ChatGPT · análise manual'],['work','ChatGPT Work · análise manual']].map(([key,label])=>`<option value="${key}"${mode===key?' selected':''}>${label}</option>`).join('')}
    </select></label>
   <label>Modelo desejado (preenchimento manual)<input id="agentManualModel" maxlength="100" placeholder="Ex.: GPT-6.1 Sol" value="${esc(model)}"></label>
   <p class="dc-muted">O modelo acima registra somente sua preferência. Para ChatGPT/Work, abra esse ambiente e conecte o MCP nele: esta tela não inicia nem cobra uma chamada a um modelo. A coleta automática usa apenas o MCP autorizado.</p>
   <label><input type="checkbox" id="agentAutomatic"${s?.automatic?' checked':''}> Coletar e auditar via MCP no ciclo agendado (sem API OpenAI)</label>
   <button class="dc-btn" data-agent-action="configure">Salvar configurações</button></details>`;
 }
 function intelligence(){const a=state.intelligence;if(!a)return '';
  const priority={high:'Alta',warning:'Atenção',info:'Informativo'},t=a.trends;
  const delta=(x,label)=>Number.isSafeInteger(x)?`${label}: ${x>0?'+':''}${x} entre as coletas.`:'';
  const trend=t?.comparable?[delta(t.pending_delta,'Variação da fila de revisão'),delta(t.read_delta,'Variação do contador de leitura')].filter(Boolean).join(' '):'Sem duas coletas comparáveis para estimar tendência.';
  const card=f=>`<article class="dc-inspect-field"><strong>${esc(priority[f.severity]||'Atenção')} · ${esc(f.title)}</strong><p>${esc(f.evidence)}</p><p>Próximo passo: ${esc(f.next)}</p>${f.consecutive_samples>1?`<small>Presente em ${esc(f.consecutive_samples)} coletas consecutivas; não representa incidentes independentes.</small>`:''}</article>`;
  return `<section class="dc-inspect-field" aria-label="Análise operacional MCP"><strong>Análise operacional</strong><p>Análise por regras · sem chamada de IA</p><p role="status">${esc(a.summary)}</p><p>Fontes com registros recentes: ${esc(a.coverage.fresh)}/${esc(a.coverage.expected)} · Histórico: ${esc(a.coverage.history_samples)} coleta(s), até 14 dias.</p><details open><summary>Cobertura efetiva por agente</summary>${(a.agent_coverage||[]).map(c=>`<p><b>${esc(c.id)}</b> · ${c.status==='partial'?'Parcial':'NÃO VERIFICADO'} — ${esc(c.scope)}</p>`).join('')}</details><p>${esc(trend)}</p>${t?.comparable?'<small>Uma redução na fila não comprova importação ou resolução; contadores podem reiniciar.</small>':''}${a.findings.slice(0,5).map(card).join('')}${a.findings.length>5?`<details><summary>Mais ${esc(a.findings.length-5)} pontos</summary>${a.findings.slice(5).map(card).join('')}</details>`:''}${a.no_longer_observed.length?`<details><summary>Não observados nesta coleta</summary>${a.no_longer_observed.map(f=>`<p>${esc(f.title)}: ${esc(f.note)}</p>`).join('')}</details>`:''}<details><summary>Limites da análise</summary>${a.limits.map(x=>`<p>${esc(x)}</p>`).join('')}</details></section>`;
 }
 function render(){const r=state.report,age=r?Date.now()-Date.parse(r.observed_at):Infinity,stale=!Number.isFinite(age)||age< -300000||age>93600000;
  const human=r?Object.entries(r.data||{}).map(([tool,data])=>window.DCAiResults?.render(tool,data)?.html||'').join(''):'';
  const blockers=state.blockers.map(x=>x==='MCP_UNAVAILABLE'?'A conexão MCP não foi verificada ou alguma ferramenta obrigatória não está autorizada.':'A alimentação MCP ainda precisa ser configurada.').join(' ');
  const body=`<div id="agentOpsDrawer"><p>O MCP alimenta a auditoria dos agentes. A análise por regras não usa API. ChatGPT/Work e o modelo são escolhidos manualmente; correções de código exigem revisão e execução separadas.</p>${blockers?`<div class="dc-warn-box">${esc(blockers)}</div>`:''}${settings()}${intelligence()}<div class="dc-inspect-field"><strong>Relatório MCP</strong><p>Coleta: ${esc(fmt(r?.observed_at))} · ${stale?'Sem evidência recente':'Coleta recente'}</p><p>Último ciclo automático: ${esc(fmt(state.settings?.last_tick_at))}</p>${(state.settings?.last_errors||[]).length?`<p>Bloqueios do ciclo: ${esc(state.settings.last_errors.join(', '))}</p>`:''}${state.canFeed?'<button class="dc-btn" data-agent-action="feed">Atualizar dados pelo MCP</button>':''}${state.canCycle?'<button class="dc-btn" data-agent-action="cycle">Executar varredura agora</button>':''}${human}<details><summary>Dados consultados e horários das fontes</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify(r?.data||{},null,2))}</pre></details></div><div class="dc-inspect-field"><strong>Correções e acompanhamento</strong><p>Escopo automático: um arquivo de interface, até 60 linhas. Alterações de segurança, financeiro e CRM exigem revisão técnica.</p>${state.fixes.map(x=>`<button class="dc-btn" style="display:block;width:100%;text-align:left;margin:8px 0" data-fix="${esc(x.id)}">${esc(x.title)}<br><small>${esc(labels[x.state]||x.state)} · ${esc(x.notice)}</small></button>`).join('')||'<p>Nenhuma correção preparada.</p>'}</div><button class="dc-btn" data-agent-action="refresh">Atualizar acompanhamento</button></div>`;
  DC.openDrawer('Relatório dos agentes',body);bind();
 }
 function bind(){document.querySelectorAll('[data-agent-action]').forEach(b=>b.onclick=()=>act(b.dataset.agentAction,b));document.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>detail(b.dataset.fix));}
 async function act(action,button){button.disabled=true;
  try{if(action==='refresh'){await refresh();return}
   if(action==='configure')await request(action,{mcp_connection_id:document.getElementById('agentMcp').value,analysis_route:document.getElementById('agentRoute').value,manual_model:document.getElementById('agentManualModel').value,automatic:document.getElementById('agentAutomatic').checked});
   else if(action==='feed')await request('feed');
   else if(action==='cycle')await request('cycle');
   await refresh();
  }finally{button.disabled=false;}
 }
 async function show(){open=true;detailId=null;await refresh();if(state)render();else DC.toast('Relatório indisponível. Confira a sessão e a implantação.',true);}
 async function detail(id){detailId=id;const r=await DC.api(API+'&id='+encodeURIComponent(id),{timeout:20000});if(!r.ok){DC.toast(r.error||'Não foi possível abrir a correção.',true);return}const f=r.data.fix;
  const actions=state.canRelease?(f.state==='draft'?'<button class="dc-btn primary" id="agentCommit">Commit da correção</button>':f.state==='awaiting_ci'?'<button class="dc-btn primary" id="agentDeploy">Validar CI e fazer deploy</button>':''):'';
  DC.openDrawer('Correção · '+f.title,`<div id="agentOpsDrawer"><p><b>${esc(labels[f.state]||f.state)}</b></p><p role="status">${esc(f.notice)}</p><p>${esc(f.repository)} · ${esc(f.path)}</p><p>${esc(f.summary)}</p><p>Validação: ${esc(f.validation?.test||'Ainda não executada')}</p><p>${esc((f.validation?.checks||[]).join(' · '))}</p>${f.pr_number?`<p>PR #${esc(f.pr_number)} · commit ${esc(f.commit_sha?.slice(0,10))}</p>`:''}${f.merge_sha?`<p>Produção esperada: ${esc(f.merge_sha.slice(0,10))}</p>`:''}${f.verification?`<pre style="white-space:pre-wrap">${esc(JSON.stringify(f.verification,null,2))}</pre>`:''}<details><summary>Antes</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(f.original)}</pre></details><details open><summary>Correção proposta</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(f.content||'Proposta ainda não disponível.')}</pre></details><div class="dc-toolbar">${actions}<button class="dc-btn" id="agentDetailRefresh">Atualizar estado</button><button class="dc-btn" id="agentBack">Voltar ao relatório</button></div></div>`);
  document.getElementById('agentBack').onclick=show;document.getElementById('agentDetailRefresh').onclick=()=>detail(id);
  const release=async(action,b)=>{const ok=await DC.modal(action==='commit'?'Commit da correção':'Publicar correção',`<p>${action==='commit'?'Criar uma branch e PR com exatamente a proposta revisada?':'Publicar esta correção em produção após validar os testes do PR?'}</p><p>${esc(f.path)}</p>`,{confirmText:action==='commit'?'Criar commit':'Fazer deploy'});if(!ok)return;b.disabled=true;try{await request(action,{id:f.id,patch_hash:f.patch_hash});await refresh();await detail(id)}finally{b.disabled=false;}};
  const c=document.getElementById('agentCommit'),d=document.getElementById('agentDeploy');if(c)c.onclick=()=>release('commit',c);if(d)d.onclick=()=>release('deploy',d);
 }
 async function prepare(problemId){
  
  const box=DC.openDrawer('Preparar correção',`<label>Repositório<select id="agentRepo"><option value="sra">Sistema Sra. Luck</option><option value="console">Dev Console</option></select></label><label>Arquivo identificado na evidência<input id="agentPath" placeholder="src/components/Componente.tsx"></label><p>Uma proposta só será criada se a falha estiver ativa e a alteração passar pelas restrições de interface.</p><button class="dc-btn primary" id="agentPrepare">Preparar correção</button>`);
  const b=box.querySelector('#agentPrepare');b.onclick=async()=>{b.disabled=true;try{const r=await request('prepare',{problem_id:problemId,repo:box.querySelector('#agentRepo').value,path:box.querySelector('#agentPath').value});if(r){await refresh();await detail(r.id)}}finally{b.disabled=false;}};
 }
 document.addEventListener('DOMContentLoaded',()=>{const toolbar=document.getElementById('refreshBtn')?.parentElement;if(!toolbar)return;const b=document.createElement('button');b.id='agentOpsButton';b.className='dc-btn';b.textContent='Relatório e correções';b.onclick=show;toolbar.prepend(b);refresh();DC.poll(async()=>{if(state?.canVerify){for(const f of (state.fixes||[]).filter(f=>f.state==='verifying').slice(0,1))await request('verifyAction',{id:f.id});}await refresh();if(detailId&&document.getElementById('agentOpsDrawer')){const f=state?.fixes.find(x=>x.id===detailId);const sig=f?.revision;if(sig&&b.dataset.revision!==sig){b.dataset.revision=sig;await detail(detailId);}}},30000);});
 window.AgentOperations={show,prepare};
})();

(() => {
  const API='/api/ai-connections';let state=null,busy=false;
  const esc=v=>DC.esc(v??'—');
  const kinds={openai:'OpenAI',anthropic:'Claude · Anthropic',mcp:'Servidor MCP'};
  const date=v=>v?DC.dateTimeFmt.format(new Date(v)):'Nunca';
  const errors={KEY_REQUIRED:'Cadastre a chave no cofre.',UPSTREAM_HTTP:'O serviço recusou a chamada. Confira a chave, o modelo e os limites no provedor.',TIMEOUT:'Tempo limite: o resultado pode ser desconhecido. Não repita sem conferir.',NETWORK_ERROR:'Não foi possível confirmar a resposta do serviço.',TOOL_CHANGED:'A ferramenta mudou. Teste a conexão e revise sua autorização.',TOOL_ERROR:'O servidor MCP informou falha na ferramenta.',SCHEMA_UNSUPPORTED:'Esquema não suportado com segurança. Revise a ferramenta.',NO_TEXT_RESPONSE:'O provedor não retornou texto utilizável.',REMOTE_OPERATION_FAILED:'O serviço não concluiu uma operação válida.'};
  function status(c){if(!c.enabled)return ['Pausada','neutral'];if(c.connectionState==='verified')return [c.kind==='mcp'?'MCP responde':'API validada','ok'];if(c.last_status==='error')return ['Falha no teste','bad'];return ['Verificação pendente','warn'];}
  function card(c){const st=status(c);return `<article class="dc-int-card"><div class="dc-int-top"><span class="dc-logo-tile mono">${esc(c.kind==='mcp'?'MCP':c.kind==='openai'?'AI':'CL')}</span><div><strong>${esc(c.name)}</strong><small>${esc(kinds[c.kind])}</small></div>${DC.chip(...st)}</div><p class="dc-mono dc-ai-endpoint">${esc(c.endpoint)}</p><div class="dc-int-facts"><div><small>Cofre</small><b>${c.key_configured?'Chave cadastrada':c.auth_mode==='none'?'Sem autenticação':'Chave pendente'}</b></div><div><small>Limite diário</small><b>${c.daily_limit} operações</b></div><div><small>Último teste</small><b>${esc(date(c.last_check_at))}</b></div></div><p>${c.kind==='mcp'?`${c.tool_count??c.tools?.length??0} ferramentas · ${c.approved_count??Object.keys(c.approved_tools||{}).length} autorizadas`:`Modelo: ${esc(c.model||'selecione após testar')} · ${c.model_count??c.models?.length??0} modelos retornados${c.model_list_limited?' (lista parcial)':''}`}</p>${c.last_error_code?`<p class="dc-problem-result bad">${esc(errors[c.last_error_code]||'Falha na operação')} <small>${esc(c.last_error_code)}</small></p>`:''}<div class="dc-int-actions">${state.canManage?`<button class="dc-btn" data-ai-action="edit" data-id="${c.id}">Configurar</button><button class="dc-btn" data-ai-action="discover" data-id="${c.id}">Testar conexão</button>${c.kind==='mcp'?`<button class="dc-btn" data-ai-action="tools" data-id="${c.id}">Ferramentas</button>`:''}`:''}${state.canExecute?`<button class="dc-btn" data-ai-action="run" data-id="${c.id}" ${!c.enabled?'disabled':''}>${c.kind==='mcp'?'Executar ferramenta':'Testar resposta'}</button>`:''}</div></article>`;}
  async function load(){
    const el=document.getElementById('inAiConnections');if(!el||busy)return;busy=true;
    try{const r=await DC.api(API,{timeout:20000});if(!r.ok){el.innerHTML='<div class="dc-warn-box">Não foi possível consultar as conexões de IA/MCP. Nenhum estado está comprovado.</div>';return;}
      state=r.data;document.querySelectorAll('[data-ai-new]').forEach(b=>{b.hidden=!state.canManage;});
      el.innerHTML=['providers','mcp'].map(group=>`<section class="dc-ai-section"><h3>${group==='providers'?'Provedores de IA':'Servidores MCP'}</h3><div class="dc-int-grid">${state.connections.filter(c=>group==='mcp'?c.kind==='mcp':c.kind!=='mcp').map(card).join('')||'<div class="dc-empty">Nenhuma conexão cadastrada.</div>'}</div></section>`).join('');
      const history=document.getElementById('inAiHistory');
      history.innerHTML=state.runs?`<h3>Execuções recentes</h3><p class="dc-ai-help">Horários locais. Limite diário reinicia à meia-noite UTC. Prompts, argumentos e respostas não são guardados neste histórico.</p><div class="dc-table-wrap"><table class="dc-ai-history"><thead><tr><th>Quando</th><th>Conexão</th><th>Operação</th><th>Resultado</th><th>Tokens entrada / saída</th></tr></thead><tbody>${state.runs.map(r=>`<tr><td>${esc(date(r.started_at))}</td><td>${esc(state.connections.find(c=>c.id===r.connection_id)?.name||r.connection_id)}</td><td>${esc(r.action)}${r.target?' · '+esc(r.target):''}</td><td>${esc(r.status)}${r.error_code?' · '+esc(r.error_code):''}</td><td>${esc(r.input_tokens)} / ${esc(r.output_tokens)}</td></tr>`).join('')||'<tr><td colspan="5">Nenhuma operação executada.</td></tr>'}</tbody></table></div><details><summary>Alterações de configuração (${state.events?.length||0} recentes)</summary><ul>${(state.events||[]).map(e=>`<li>${esc(date(e.created_at))} · ${esc(state.connections.find(c=>c.id===e.connection_id)?.name||e.connection_id)} · ${esc(e.action)}</li>`).join('')}</ul></details>`:'<p>Seu perfil não permite consultar o histórico.</p>';
    }finally{busy=false;}
  }
  function form(c={kind:'openai'}){
    const provider=c.kind!=='mcp';
    const input=(name,label,value,type='text',extra='')=>`<label class="dc-ai-field">${label}<input class="dc-input" name="${name}" type="${type}" value="${esc(value??'')}" ${extra}></label>`;
    return `<form class="dc-ai-form" data-ai-form autocomplete="off"><p class="dc-ai-help">${provider?'Use uma chave de API própria do provedor. O acesso à API é configurado separadamente do aplicativo de chat.':'MCP remoto por HTTPS / Streamable HTTP. OAuth interativo e processos locais (stdio) não estão habilitados nesta versão.'}</p><div class="dc-grid g2">${input('name','Nome da conexão',c.name||kinds[c.kind])}${provider?'<label class="dc-ai-field">Provedor<input class="dc-input" value="'+esc(kinds[c.kind])+'" disabled></label>':input('endpoint','Endereço MCP (HTTPS)',c.endpoint||'','url','required placeholder="https://servidor.exemplo.com/mcp"')} ${!provider?`<label class="dc-ai-field">Autenticação<select class="dc-input" name="auth_mode">${[['none','Sem autenticação'],['bearer','Bearer token'],['api-key','Cabeçalho x-api-key']].map(([v,label])=>`<option value="${v}" ${c.auth_mode===v?'selected':''}>${label}</option>`).join('')}</select></label>`:''}${input('secret',c.key_configured?'Chave no cofre · deixe vazio para manter':'Chave / token de acesso','','password','autocomplete="new-password" spellcheck="false"')}${provider?`<label class="dc-ai-field">Modelo<select class="dc-input" name="model"><option value="">Selecione após testar a conexão</option>${(c.models||[]).map(m=>`<option ${c.model===m?'selected':''} value="${esc(m)}">${esc(m)}</option>`).join('')}</select></label>`:''}${input('daily_limit','Máximo de operações por dia (UTC)',c.daily_limit||20,'number','min="1" max="500"')}${input('timeout_ms','Tempo limite (milissegundos)',c.timeout_ms||20000,'number','min="3000" max="30000"')}${provider?input('max_output_tokens','Máximo de tokens de saída por geração',c.max_output_tokens||512,'number','min="64" max="8192"'):''}</div><label class="dc-ai-check"><input type="checkbox" name="enabled" ${c.enabled?'checked':''}> Ativar para execução manual</label>${c.key_configured?'<label class="dc-ai-check"><input type="checkbox" name="remove_key"> Remover a credencial atual do cofre</label>':''}<p class="dc-ai-help">Salvar não executa ferramentas nem envia um prompt. Testes e execuções contam no limite diário. Limites monetários devem ser configurados também no provedor.</p><p data-ai-feedback role="status"></p><button class="dc-btn primary" type="submit">Salvar no Console</button></form>`;
  }
  function edit(c){
    const ov=DC.openDrawer('Configurar · '+kinds[c.kind],form(c),{footer:'<span class="dc-ai-help">Credencial cifrada e acessível somente pelo backend.</span>'});
    const f=ov.querySelector('[data-ai-form]');f.addEventListener('submit',async e=>{
      e.preventDefault();const b=f.querySelector('[type=submit]');if(b.disabled)return;
      const values=Object.fromEntries(new FormData(f));values.enabled=f.elements.enabled.checked;values.remove_key=f.elements.remove_key?.checked===true;
      const r=await DC.action(b,()=>DC.api(API,{method:'POST',body:{...values,action:'save',id:c.id,revision:c.revision,kind:c.kind},timeout:20000}));
      f.elements.secret.value='';
      if(r?.ok){f.querySelector('[data-ai-feedback]').textContent='Configuração salva. Teste a conexão para consultar o serviço.';c=r.data.connection;await load();}
      else f.querySelector('[data-ai-feedback]').textContent=r?.error||'Não foi possível salvar.';
    });
  }
  async function discover(c,button){
    const r=await DC.action(button,()=>DC.api(API,{method:'POST',body:{action:'discover',id:c.id,revision:c.revision,run_id:crypto.randomUUID()},timeout:55000}));
    if(r?.ok)DC.toast(r.data.status==='succeeded'?'Consulta real concluída. Confira os modelos ou ferramentas retornados.':(errors[r.data.error_code]||'O teste não comprovou a conexão.'),r.data.status!=='succeeded');
    await load();
  }
  function tools(c){
    const ov=DC.openDrawer('Ferramentas · '+c.name,`<p class="dc-ai-help">As descrições e os esquemas são fornecidos pelo servidor. Autorize apenas ferramentas revisadas. Anotações de “somente leitura” não garantem ausência de alterações. Uma mudança no esquema exige nova autorização.</p>${c.tools.map(t=>`<section class="dc-ai-tool"><strong>${esc(t.name)}</strong><p>${esc(t.description)}</p><details><summary>Esquema dos argumentos</summary><pre>${esc(JSON.stringify(t.inputSchema,null,2))}</pre></details><button class="dc-btn" data-ai-tool="${esc(t.name)}">${c.approved_tools[t.name]===t.digest?'Revogar autorização':'Autorizar execução manual'}</button></section>`).join('')||'<p>Teste a conexão para descobrir as ferramentas.</p>'}`);
    ov.querySelectorAll('[data-ai-tool]').forEach(b=>b.onclick=async()=>{
      const t=c.tools.find(t=>t.name===b.dataset.aiTool),allowed=c.approved_tools[t.name]!==t.digest;
      if(allowed&&!await DC.modal('Autorizar ferramenta',`<p>Autorizar <strong>${esc(t.name)}</strong> em <strong>${esc(c.name)}</strong> para execução manual por usuários com permissão de IA?</p>`,{confirmText:'Autorizar'}))return;
      const r=await DC.action(b,()=>DC.api(API,{method:'POST',body:{action:'approve',id:c.id,revision:c.revision,tool:t.name,digest:t.digest,allowed}}));
      if(r?.ok){c=r.data.connection;b.textContent=allowed?'Revogar autorização':'Autorizar execução manual';await load();}
    });
  }
  function run(c){
    const available=(c.tools||[]).filter(t=>c.approved_tools[t.name]===t.digest);
    if(c.kind==='mcp'&&!available.length)return DC.toast('Autorize uma ferramenta revisada primeiro.',true);
    if(c.kind!=='mcp'&&!c.model)return DC.toast('Teste a conexão, selecione um modelo e salve.',true);
    const isMcp=c.kind==='mcp',toolLabel=t=>window.DCAiResults?.title(t?.name)||t?.name||'Ferramenta MCP';
    const noArgs=t=>['crm_sync_progress','crm_audit_history','system_monitoring_status','mcp_capabilities'].includes(t?.name)&&
      !Object.keys(t?.inputSchema?.properties||{}).length&&!t?.inputSchema?.required?.length;
    const options=available.map((t,i)=>'<option value="'+esc(t.name)+'"'+(i===0?' selected':'')+'>'+esc(toolLabel(t))+'</option>').join('');
    const help='<p class="dc-ai-help">Destino: '+esc(c.endpoint)+' · '+(isMcp?'Consulta autorizada. Nenhum dado é modificado automaticamente.':'O texto será enviado ao provedor de IA.')+'</p>';
    const fields=isMcp?
      '<label class="dc-ai-field">O que deseja consultar?<select name="tool" class="dc-input">'+options+'</select></label>'+
      '<p class="dc-ai-help" data-ai-tool-hint></p>'+
      '<label class="dc-ai-field" data-ai-args>Parâmetros da consulta (JSON)<textarea class="dc-input" name="arguments" rows="4" maxlength="24000">{}</textarea></label>':
      '<p>Modelo: <strong>'+esc(c.model)+'</strong> · até '+c.max_output_tokens+' tokens de saída</p>'+
      '<label class="dc-ai-field">Mensagem de teste<textarea class="dc-input" name="prompt" rows="6" maxlength="8000" placeholder="Digite somente o conteúdo que deseja enviar ao provedor."></textarea></label>';
    const ov=DC.openDrawer((isMcp?'Consultar · ':'Execução manual · ')+c.name,
      '<form data-ai-run class="dc-ai-form">'+help+fields+
      '<button type="submit" class="dc-btn primary">Revisar e executar</button>'+
      '<p role="status" data-ai-run-status></p><div class="dc-ai-report-out" data-ai-output aria-live="polite"></div></form>',
      {footer:'<span class="dc-ai-help">Consulta sob confirmação. Não existe agente automático nesta tela.</span>'});
    const f=ov.querySelector('[data-ai-run]');let request=null;
    if(isMcp){
      const updateSelection=()=>{
        const select=f.querySelector('[name="tool"]');
        const tool=available.find(t=>t.name===select.value)||available[0];
        if(tool && !select.value)select.value=tool.name;
        const empty=noArgs(tool);
        if(empty)f.querySelector('[data-ai-args]').setAttribute('hidden','');
        else f.querySelector('[data-ai-args]').removeAttribute('hidden');
        f.querySelector('[data-ai-tool-hint]').textContent=empty?
          'Esta consulta não precisa de parâmetros. Basta revisar e executar.':
          'Esta ferramenta exige um JSON compatível com os parâmetros autorizados.';
      };
      f.querySelector('[name="tool"]').addEventListener('change',updateSelection);updateSelection();
    }
    f.onsubmit=async e=>{
      e.preventDefault();const button=f.querySelector('[type=submit]');if(button.disabled)return;
      const target=isMcp?(f.querySelector('[name="tool"]').value||available[0]?.name):c.model;
      const tool=isMcp?available.find(t=>t.name===target):null;
      let args=null;
      try{args=isMcp?(noArgs(tool)?{}:JSON.parse(f.querySelector('[name="arguments"]').value)):null;}
      catch{return DC.toast('Confira o JSON dos parâmetros antes de continuar.',true);}
      const content=isMcp?JSON.stringify(args):f.querySelector('[name="prompt"]').value;
      const details=isMcp&&noArgs(tool)?'Nenhum parâmetro é necessário.':
        '<pre class="dc-ai-output">'+esc(content)+'</pre>';
      if(!await DC.modal('Confirmar consulta',
        '<p>Consultar <strong>'+esc(isMcp?toolLabel(tool):target)+'</strong> usando <strong>'+esc(c.name)+'</strong>?</p>'+
        '<p class="dc-ai-help">Destino: '+esc(c.endpoint)+'</p>'+details+
        '<p>'+(isMcp?'A ferramenta pode ter efeitos no serviço remoto. Confira as permissões.':'A geração pode consumir créditos do provedor.')+'</p>',
        {confirmText:'Confirmar e executar'}))return;
      request=request||crypto.randomUUID();
      const r=await DC.action(button,()=>DC.api(API,{method:'POST',
        body:{action:isMcp?'mcp_call':'generate',id:c.id,revision:c.revision,
          run_id:request,confirmed:true,...(isMcp?{tool:target,arguments:args}:{prompt:content})},timeout:55000}));
      const done=r?.ok&&r.data.status==='succeeded';
      f.querySelector('[data-ai-run-status]').textContent=done?
        (isMcp?'Consulta concluída. Confira o resultado abaixo.':'Resposta recebida e execução registrada.'):
        r?.ok?(errors[r.data.error_code]||'Operação não concluída. Consulte o histórico.'):
          (r?.error||'Resultado não confirmado. Não repita automaticamente.');
      const output=f.querySelector('[data-ai-output]');
      if(done&&isMcp&&window.DCAiResults){
        const report=window.DCAiResults.render(target,r.data?.output?.result);
        output.innerHTML=report.html+
          '<button class="dc-btn dc-ai-copy" type="button" data-ai-copy>Copiar resumo</button>';
        output.querySelector('[data-ai-copy]').addEventListener('click',async()=>{
          if(typeof navigator==='undefined'||!navigator.clipboard?.writeText){
            DC.toast('Não foi possível copiar automaticamente neste navegador.',true);return;
          }
          try{await navigator.clipboard.writeText(report.text);DC.toast('Resumo copiado.');}
          catch{DC.toast('Não foi possível copiar o resumo.',true);}
        });
      }else{
        const plain=done?r.data?.output?.text||r.data?.output?.result||'':'';
        output.textContent=typeof plain==='string'?plain:JSON.stringify(plain);
      }
      // Não repetir automaticamente uma chamada depois de timeout ou resposta desconhecida.
      button.disabled=true;await load();
    };
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelector('[data-tab="ai"]')?.addEventListener('click',load);
    document.querySelectorAll('[data-ai-new]').forEach(b=>b.onclick=()=>{if(state?.canManage)edit({kind:b.dataset.aiNew});});
    document.getElementById('aiRefresh')?.addEventListener('click',load);
    document.getElementById('inAiConnections')?.addEventListener('click',async e=>{
      const b=e.target.closest('[data-ai-action]');if(!b)return;let c=state?.connections.find(c=>c.id===b.dataset.id);if(!c)return;
      if(b.dataset.aiAction!=='discover'){const r=await DC.api(API+'?id='+encodeURIComponent(c.id));if(!r.ok)return;c=r.data.connection;}
      if(b.dataset.aiAction==='edit')edit(c);if(b.dataset.aiAction==='discover')discover(c,b);if(b.dataset.aiAction==='tools')tools(c);if(b.dataset.aiAction==='run')run(c);
    });
  });
  window.DCAi={load};
})();

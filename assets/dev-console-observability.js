(() => {
  const ids = new Set(['posthog','guardian']);
  let latest = null, refreshPage = null, opened = null, loading = null;
  const esc = v => DC.esc(v == null ? '—' : String(v));
  const when = v => v && Number.isFinite(Date.parse(v)) ? DC.dateTimeFmt.format(new Date(v)) : '—';
  const stateTone = x => x.conexaoLiveVerificada ? 'ok' : ['erro_autenticacao','erro_configuracao'].includes(x.estado) ? 'bad' : 'warn';
  const field = (label,value) => `<div class="dc-inspect-field"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
  function unavailable() {
    return {ok:false,podeConfigurar:false,podeExecutarGuardian:false,integracoes:[
      {id:'posthog',nome:'PostHog'}, {id:'guardian',nome:'Guardian'},
    ].map(x=>({...x,grupo:'observabilidade',ativo:true,estado:'indisponivel',estadoValidacao:'indisponivel',
      statusLabel:'Consulta indisponível',conexaoLiveVerificada:false,credenciaisConfiguradas:false,
      ultimaVerificacao:null,latenciaMs:null,detalhes:'O backend de observabilidade não respondeu. Estado e métricas não comprovados.'}))};
  }
  async function load() {
    if (loading) return loading;
    loading = (async()=>{
      try {
        const r = await DC.api('/api/observability-integrations',{timeout:30000});
        latest = r.ok && Array.isArray(r.data?.integracoes) ? r.data : unavailable();
      } catch { latest = unavailable(); }
      const live = document.querySelector('[data-observe-live]');
      if (live) {
        const current = latest.integracoes.find(x=>x.id === live.dataset.observeLive);
        if (current) live.innerHTML = liveHtml(current);
      }
      return latest;
    })().finally(()=>{loading=null});
    return loading;
  }
  const table = (caption,head,rows) => `<div class="dc-table-wrap"><table class="dc-observe-table"><caption>${esc(caption)}</caption><thead><tr>${head.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function posthogBody(x) {
    const metrics = Array.isArray(x.metrics) ? table('Eventos da Sra. Luck · janela de 7 dias',
      ['Evento','Ambiente','Últimas 24h','Último recebimento'],
      x.metrics.map(m=>[m.evento,m.ambiente,m.total24h,when(m.ultimo)])) :
      '<div class="dc-observe-note">Métricas desconhecidas: a consulta não foi concluída.</div>';
    return `<div class="dc-observe-grid">${field('API',x.apiConnected?'Consulta autenticada':'Não comprovada')}${field('Projeto',x.projectId)}${field('Último evento · produção',when(x.lastProd))}${field('Último evento · homologação',when(x.lastPreview))}</div>
      ${metrics}${Array.isArray(x.metrics)&&!x.metrics.length?'<p class="dc-observe-muted">A consulta foi concluída e não encontrou os eventos esperados. Sem dados não significa instalação ativa.</p>':''}
      <p class="dc-observe-muted">Somente métricas agregadas. Gravação de sessões e perfis pessoais continuam desativados na integração do aplicativo. Esta consulta não comprova a configuração de outras instalações no projeto.</p>
      <p class="dc-observe-muted">O Console monitora a coleta. Interromper a coleta do aplicativo exige desativar VITE_POSTHOG_ENABLED e publicar uma nova versão.</p>`;
  }
  function guardianBody(x) {
    return `<div class="dc-observe-grid">${field('Última coleta persistida',when(x.lastRunAt))}${field('Idade da coleta',x.ageHours==null?'—':x.ageHours.toFixed(1)+' h')}${field('Agenda declarada',x.schedule)}${field('Credencial do agendador',x.schedulerCredentialConfigured?'Configurada · execução depende das evidências':'Não comprovada')}</div>
      <p class="dc-observe-muted">Coletor atualizado não significa recursos saudáveis. As situações abaixo vêm dos snapshots persistidos; nenhuma varredura é iniciada ao abrir a tela.</p>
      ${Array.isArray(x.sources)?table('Últimas evidências por fonte',['Fonte','Situação registrada','Coletado em'],x.sources.map(s=>[s.source,s.status,when(s.observedAt)])):'<div class="dc-observe-note">Fontes desconhecidas.</div>'}
      ${Array.isArray(x.incidents)?table('Incidentes de infraestrutura abertos'+(x.incidentsLimited?' · até 50 mais recentes':''),['Título','Severidade','Situação','Último sinal'],x.incidents.map(i=>[i.title,i.severity,i.status,when(i.lastSeenAt)])):'<div class="dc-observe-note">Incidentes desconhecidos.</div>'}
      ${Array.isArray(x.incidents)&&!x.incidents.length?'<p class="dc-observe-muted">A consulta não retornou incidentes de infraestrutura abertos.</p>':''}
      ${Array.isArray(x.history)?table('Histórico de coletas do Guardian',['Coletado em','Situação registrada'],x.history.map(h=>[when(h.observedAt),h.status])):''}`;
  }
  function configBody(x) {
    if (!latest?.podeConfigurar) return '<p class="dc-observe-muted">Somente owner ou developer pode alterar as credenciais técnicas.</p>';
    return `<form class="dc-observe-form" data-posthog-form autocomplete="off">
      <p class="dc-observe-muted">Crie uma chave pessoal no PostHog restrita a este projeto, com project:read e query:read. A conexão PostHog do ChatGPT não fornece essa credencial ao Console.</p>
      <label>ID do projeto<input class="dc-input" name="project" inputmode="numeric" pattern="[0-9]{1,12}" value="${esc(x.projectId||'604507')}" required></label>
      <label>Região<select class="dc-input" name="host"><option value="https://us.posthog.com"${String(x.projectUrl||'').startsWith('https://eu.')?'':' selected'}>US</option><option value="https://eu.posthog.com"${String(x.projectUrl||'').startsWith('https://eu.')?' selected':''}>EU</option></select></label>
      <label>Chave pessoal de leitura<input class="dc-input" type="password" name="key" placeholder="${x.credenciaisConfiguradas?'Deixe em branco para manter a chave':'phx_…'}" autocomplete="new-password" spellcheck="false"></label>
      <div class="dc-observe-actions"><button class="dc-btn primary" type="submit">Salvar configuração</button>${x.credenciaisConfiguradas?'<button class="dc-btn" type="button" data-observe-action="remove-key">Remover chave do cofre</button>':''}</div>
      <p class="dc-observe-muted">Salvar não valida a integração. Depois, execute “Verificar evidências”. Remover do cofre não remove uma chave configurada por variável de ambiente.</p>
    </form>`;
  }
  function liveHtml(x) {
    return `<div class="dc-int-top"><span class="dc-logo-tile"><img src="assets/logos/${x.id}.svg" alt="Logo ${esc(x.nome)}"></span><strong>${esc(x.nome)}</strong>${DC.chip(x.statusLabel||'Não comprovado',stateTone(x))}</div>
      <div class="dc-observe-note">${esc(x.detalhes)}</div><p class="dc-observe-muted">Consulta ao backend: ${esc(when(x.checkedAt||latest.generatedAt))} · validação concluída: ${esc(when(x.ultimaVerificacao))}</p>${x.id==='posthog'?posthogBody(x):guardianBody(x)}`;
  }
  async function open(id) {
    if (!ids.has(id)) return;
    if (!latest) await load();
    opened=id;
    const x=latest.integracoes.find(x=>x.id===id);
    if (!x) return;
    const tabs=[['visao','Evidências',`<div data-observe-live="${id}" aria-live="polite">${liveHtml(x)}</div>`]];
    if(id==='posthog')tabs.push(['config','Configuração',configBody(x)]);
    const history = latest.history?.filter(h=>h.action==='observability.verify'||(id==='guardian'?h.action==='infra.guardian.scan':String(h.resourceId||'').startsWith('POSTHOG_')));
    tabs.push(['historico','Auditoria',Array.isArray(history)?table('Registros recentes do Console',['Quando','Ação','Configuração'],history.map(h=>[when(h.createdAt),h.action,h.resourceId||'—'])):'<p class="dc-observe-muted">Auditoria indisponível ou sem permissão de leitura.</p>']);
    const footer=`<button class="dc-btn" data-observe-action="verify">Verificar evidências</button>
      ${id==='guardian'&&latest.podeExecutarGuardian?'<button class="dc-btn primary" data-observe-action="scan">Executar varredura</button>':''}
      ${id==='guardian'?'<a class="dc-btn" href="infraestrutura.html">Infraestrutura</a>':''}
      ${id==='posthog'&&x.projectUrl?`<a class="dc-btn" href="${esc(x.projectUrl)}" target="_blank" rel="noopener noreferrer">Abrir PostHog</a>`:''}`;
    const ov=DCIntegracoes.abrirLivre(id,x.nome,tabs,footer);
    ov?.addEventListener('click',async e=>{
      const b=e.target.closest('[data-observe-action]');if(!b)return;
      const action=b.dataset.observeAction;
      if(action==='scan'){
        if(!await DC.modal('Executar Guardian','<p>Consulta os recursos reais, persiste snapshots e pode abrir ou mitigar incidentes de infraestrutura. Não altera dados financeiros.</p>',{confirmText:'Executar varredura'}))return;
        const r=await DC.action(b,()=>DC.api('/api/infra-scan',{method:'POST',body:{},timeout:60000}));
        if(!r?.ok)return;
        if(r.data?.problems?.erro)DC.toast('Coleta persistida; a Central de Problemas retornou uma falha.',true);
      }else if(action==='remove-key'){
        if(!await DC.modal('Remover chave do Console','<p>O Console deixará de consultar o PostHog se não houver uma chave em variável de ambiente. A coleta do aplicativo continua independente.</p>',{confirmText:'Remover chave'}))return;
        const r=await DC.action(b,()=>DC.api('/api/connections-secrets',{method:'POST',body:{action:'remove',key:'POSTHOG_PERSONAL_API_KEY'}}));
        if(!r?.ok)return;
      }else if(action==='verify'){
        const r=await DC.action(b,()=>DC.api('/api/observability-integrations',{method:'POST',body:{action:'verify'},timeout:30000}));
        if(!r?.ok)return;
        latest=r.data;
      }
      await refreshPage?.();
      if(document.body.contains(ov))await open(id);
    });
    ov?.querySelector('[data-posthog-form]')?.addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');
      const project=form.elements.project.value.trim(),host=form.elements.host.value,key=form.elements.key.value.trim();
      if(!/^[0-9]{1,12}$/.test(project)||!['https://us.posthog.com','https://eu.posthog.com'].includes(host)||key&&!/^phx_[A-Za-z0-9_-]+$/.test(key))return DC.toast('Confira projeto, região e chave pessoal phx_.',true);
      if(!key&&!x.credenciaisConfiguradas)return DC.toast('Informe a chave pessoal de leitura.',true);
      const values=[['POSTHOG_PROJECT_ID',project],['POSTHOG_API_HOST',host],...(key?[['POSTHOG_PERSONAL_API_KEY',key]]:[])];
      const r=await DC.action(button,async()=>{
        for(const [name,value]of values){const result=await DC.api('/api/connections-secrets',{method:'POST',body:{action:'save',key:name,value}});if(!result.ok)return result;}
        return{ok:true};
      },{success:'Configuração salva. Verifique as evidências.'});
      form.elements.key.value='';
      if(r?.ok){await refreshPage?.();if(document.body.contains(ov))await open(id);}
    });
  }
  async function test(id,button) {
    const r=await DC.action(button,()=>DC.api('/api/observability-integrations',{method:'POST',body:{action:'verify'},timeout:30000}));
    if(r?.ok){latest=r.data;const x=latest.integracoes.find(x=>x.id===id);DC.toast(x?.detalhes||'Consulta concluída.',!x?.conexaoLiveVerificada);}
    await refreshPage?.();
  }
  window.DCObservability={has:id=>ids.has(id),load,open,test,bindRefresh:fn=>{refreshPage=fn}};
})();

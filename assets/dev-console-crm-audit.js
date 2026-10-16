(() => {
  const API='/api/crm-audit';
  let busy=false;
  const esc=v=>DC.esc(v??'—');
  const date=v=>v?DC.dateTimeFmt.format(new Date(v)):'Não informado';
  const issueLabels={
    SINCRONIZACAO_PAUSADA:'Sincronização do RD pausada',
    SELECAO_ALTERADA:'Seleção de funis alterada; nova conferência necessária',
    PASSADA_NAO_INICIADA:'Importação ainda não iniciada',
    PASSADA_INCOMPLETA:'Há uma passagem de leitura ainda não concluída',
    SEM_FUNIS:'Nenhum funil selecionado',
    FUNIS_INCONSISTENTES:'Divergência na quantidade de funis',
    ETAPA_DESCONHECIDA:'Estado de etapa não reconhecido',
    FALHAS_RECENTES:'Execuções com falha nas últimas 24 horas',
    SEM_EXECUCOES:'Nenhum histórico de execução disponível',
    SEM_EXECUCAO_RECENTE:'Última execução registrada há mais de 48 horas',
    DATA_EXECUCAO_INVALIDA:'Data da última execução inválida',
    ULTIMA_EXECUCAO_FALHOU:'A última execução da importação falhou',
    PROGRESSO_INCOMPLETO:'Métricas de progresso indisponíveis',
    REVISAO_NAO_VERIFICADA:'Não foi possível consultar revisões',
    REVISAO_PENDENTE:'Negociações aguardando revisão'
  };
  function render(run){
    const d=run.details||{},l=d.leitura||{},state=run.status;
    const title=state==='ok'?'Leitura e progresso sem alertas conhecidos':
      state==='warning'?'Pontos de atenção na sincronização':
      state==='failed'?'Auditoria indisponível':state==='running'?'Auditoria em andamento':'Situação não verificada';
    const issues=Array.isArray(d.problemas)?d.problemas:[];
    return `<article class="dc-int-card">
      <div class="dc-int-top"><div><strong>${esc(title)}</strong><small>${esc(date(run.started_at))} · ${esc(d.modo||'agendada')}</small></div>${DC.chip(state==='ok'?'Leitura OK':state==='warning'?'Atenção':state==='failed'?'Falhou':'Pendente',state==='ok'?'ok':state==='warning'?'warn':state==='failed'?'bad':'neutral')}</div>
      ${d.error_code?`<p class="dc-ai-help">Falha técnica: ${esc(d.error_code)}. Nenhum dado foi alterado.</p>`:''}
      ${l.funis_selecionados!==undefined?`<div class="dc-int-facts"><div><small>Funis selecionados</small><b>${esc(l.funis_selecionados)}</b></div><div><small>Negociações lidas</small><b>${esc(l.negocios_lidos)}</b></div><div><small>Revisões pendentes</small><b>${esc(l.aguardando_revisao)}</b></div><div><small>Erros nas últimas 24h</small><b>${esc(l.importacoes_com_erro_ultimas_24h)}</b></div></div>`:''}
      ${issues.length?`<p><strong>Verificações:</strong> ${issues.map(s=>esc(issueLabels[s]||s)).join(' · ')}</p>`:''}
      <p class="dc-ai-help">Reconciliação individual de IDs elegíveis no RD × importados: <strong>não comprovada</strong>. As contagens de negociações lidas não significam clientes efetivamente cadastradas.</p>
    </article>`;
  }
  async function load(){
    const root=document.getElementById('inAiCrmAudit');if(!root||busy)return;busy=true;
    try{
      const r=await DC.api(API,{timeout:20000});
      if(!r.ok){root.innerHTML='<div class="dc-warn-box">Não foi possível consultar o histórico da auditoria CRM. Sem resultado verificado.</div>';return;}
      const rows=r.data.rows||[];
      root.innerHTML=`<div class="dc-int-panel-intro"><div><h3>Auditoria diária do CRM</h3><p>Verificação automática da importação RD → Sra. Luck, sem alterar clientes ou executar ferramentas MCP.</p></div><div class="dc-toolbar"><button class="dc-btn" data-crm-audit-refresh>Atualizar</button>${r.data.canRun?'<button class="dc-btn primary" data-crm-audit-run>Verificar agora</button>':''}</div></div>
       <p class="dc-ai-help">Agendada diariamente às 11:15 UTC (08:15 em Brasília; no plano Hobby a execução pode ocorrer durante essa hora). A análise usa o progresso e as execuções reais, não uma simulação.</p>
       <div class="dc-int-grid">${rows.length?render(rows[0]):'<div class="dc-empty">Nenhuma auditoria executada. A rotina será verificada após a publicação e o primeiro acionamento autenticado.</div>'}</div>
       ${rows.length>1?`<details><summary>Histórico de auditorias (${rows.length})</summary><ul>${rows.slice(1).map(x=>`<li>${esc(date(x.started_at))} · ${esc(x.status)} ${x.details?.error_code?'· '+esc(x.details.error_code):''}</li>`).join('')}</ul></details>`:''}`;
    }finally{busy=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    document.querySelector('[data-tab="ai"]')?.addEventListener('click',load);
    document.getElementById('inAiCrmAudit')?.addEventListener('click',async e=>{
      const el=e.target.closest('[data-crm-audit-refresh],[data-crm-audit-run]');if(!el)return;
      if(el.hasAttribute('data-crm-audit-refresh'))return load();
      if(!await DC.modal('Executar auditoria de leitura', '<p>Consultar o estado real da importação do RD sem alterar clientes, pagamentos, funis ou contatos? Nenhuma ferramenta MCP será executada.</p>',{confirmText:'Executar verificação'}))return;
      const r=await DC.action(el,()=>DC.api(API,{method:'POST',body:{},timeout:45000}));
      DC.toast(r?.ok?(r.data.status==='ok'?'Leitura concluída. A conciliação de IDs permanece pendente.':'Verificação registrada. Consulte os alertas.'):'A auditoria não pôde ser comprovada.',!r?.ok);
      await load();
    });
  });
})();
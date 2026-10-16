/* Formatação local de respostas MCP: nenhum dado enviado para outro serviço. */
(() => {
  'use strict';
  const TITLES = Object.freeze({
    system_monitoring_status:'Monitoramento do sistema',
    crm_sync_progress:'Situação da sincronização CRM',
    crm_audit_history:'Histórico de auditorias',
    mcp_capabilities:'O que esta conexão consegue consultar'
  });
  const SOURCES = Object.freeze({
    storage:'Armazenamento',dev_runtime:'Dev Console',vercel:'Vercel',
    cloudflare:'Cloudflare',supabase:'Banco Sra. Luck',dev_supabase:'Banco Dev Console',
    backups:'Backups',guardian:'Guardian'
  });
  const STATES = Object.freeze({
    healthy:['Saudável','ok'],ok:['Normal','ok'],success:['Normal','ok'],
    degraded:['Atenção','warn'],warning:['Atenção','warn'],critical:['Crítico','bad'],
    down:['Indisponível','bad'],error:['Falha','bad'],failed:['Falhou','bad'],
    running:['Em andamento','info'],unknown:['Não verificado','neutral']
  });
  const PROBLEMS = Object.freeze({
    SINCRONIZACAO_PAUSADA:'Sincronização pausada',
    SELECAO_ALTERADA:'Seleção dos funis alterada',
    PASSADA_NAO_INICIADA:'Leitura ainda não iniciada',
    PASSADA_INCOMPLETA:'Leitura dos funis incompleta',
    SEM_FUNIS:'Nenhum funil selecionado',
    FUNIS_INCONSISTENTES:'Quantidade de funis inconsistente',
    PROGRESSO_INCOMPLETO:'Progresso sem dados suficientes',
    ETAPA_DESCONHECIDA:'Etapa não reconhecida',
    FALHAS_RECENTES:'Falhas recentes na sincronização',
    SEM_EXECUCOES:'Nenhuma execução registrada',
    SEM_EXECUCAO_RECENTE:'Sem execução recente',
    ULTIMA_EXECUCAO_FALHOU:'Última execução apresentou falha',
    REVISAO_PENDENTE:'Há registros aguardando revisão',
    REVISAO_NAO_VERIFICADA:'Quantidade em revisão não verificada',
    DATA_EXECUCAO_INVALIDA:'Data da execução inconsistente'
  });
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[c]);
  const number = value => Number.isSafeInteger(value) && value >= 0 ?
    new Intl.NumberFormat('pt-BR').format(value) : 'Não informado';
  function date(value) {
    const d = typeof value === 'string' ? new Date(value) : new Date(NaN);
    if (!Number.isFinite(d.getTime())) return 'Data não informada';
    return new Intl.DateTimeFormat('pt-BR',{
      timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric',
      hour:'2-digit',minute:'2-digit',hour12:false
    }).format(d)+' (Brasília)';
  }
  const validObject = x => x && typeof x === 'object' && !Array.isArray(x);
  function decode(raw) {
    let data=raw;
    // Resposta do backend {result:"{\"content\":[{\"text\":\"{...}\"}]}"}.
    for (let i=0;i<5;i++) {
      if(typeof data==='string'){
        if(data.length>65536) return null;
        try { data=JSON.parse(data); continue; }catch{return null;}
      }
      if(validObject(data) && typeof data.result === 'string'){data=data.result;continue;}
      if(validObject(data) && Array.isArray(data.content)){
        if(data.isError === true) return {isError:true};
        const parts=data.content.filter(c=>c && c.type==='text' && typeof c.text==='string');
        if(parts.length===1){data=parts[0].text;continue;}
        return null;
      }
      break;
    }
    return validObject(data) ? data : null;
  }
  function badge(label,tone='neutral') {return '<span class="dc-ai-report-badge is-'+tone+'">'+esc(label)+'</span>';}
  function metric(label,value) {
    return '<div class="dc-ai-report-metric"><small>'+esc(label)+'</small><strong>'+esc(value)+'</strong></div>';
  }
  function heading(title,description,level='info') {
    return '<div class="dc-ai-report-heading"><div class="dc-ai-report-ico is-'+level+'">'+(level==='ok'?'✓':level==='warn'?'!':level==='bad'?'×':'i')+'</div><div><strong>'+esc(title)+'</strong><p>'+esc(description)+'</p></div></div>';
  }
  function note(message) {return '<p class="dc-ai-report-note">'+esc(message)+'</p>';}
  const technique = raw => '<details class="dc-ai-report-technical"><summary>Detalhes técnicos (JSON)</summary><pre>'+
    esc(typeof raw === 'string' ? raw : JSON.stringify(raw,null,2))+'</pre></details>';
  function formatMonitoring(data) {
    if(!Array.isArray(data.fontes)) return null;
    const valid=data.fontes.filter(x=>validObject(x) && typeof x.fonte==='string').slice(0,30);
    const healthy=valid.filter(x=>x.estado==='healthy').length;
    const attention=valid.filter(x=>x.estado!=='healthy').length;
    let message = !valid.length ? 'Ainda não encontrei registros de monitoramento nesta consulta.' :
      healthy+' fonte'+(healthy===1?' está saudável':'s estão saudáveis')+
      (attention ? ' e '+attention+' precisa'+(attention===1?'':'m')+' de atenção.' : '.');
    const warning=attention>0 || data.incompleto===true;
    const lines=valid.map(f=>{
      const state=STATES[f.estado]||STATES.unknown;
      return '<div class="dc-ai-report-line"><div><strong>'+esc(SOURCES[f.fonte]||f.fonte)+
        '</strong><small>Último registro: '+esc(date(f.observado_em))+'</small></div>'+
        badge(state[0],state[1])+'</div>';
    }).join('');
    const plain=['Monitoramento do sistema',message,...valid.map(f=>
      (SOURCES[f.fonte]||f.fonte)+': '+(STATES[f.estado]||STATES.unknown)[0]+
      ' — '+date(f.observado_em)),
      'Os registros são históricos e não comprovam disponibilidade em tempo real.'].join('\n');
    return {html:heading('Resumo do monitoramento',message,warning?'warn':'ok')+
      '<div class="dc-ai-report-metrics">'+metric('Saudáveis',number(healthy))+metric('Exigem atenção',number(attention))+'</div>'+
      (valid.length?'<div class="dc-ai-report-lines">'+lines+'</div>':'')+
      (data.incompleto===true?note('A consulta retornou dados incompletos.'):'')+
      note('A situação acima reflete o último registro de cada serviço. Não significa que tudo esteja funcionando em tempo real.'),text:plain};
  }
  function formatProgress(data){
    if(!validObject(data.leitura))return null;
    const l=data.leitura,p=Array.isArray(data.problemas)?data.problemas.slice(0,30):[];
    const problems=p.map(v=>PROBLEMS[v] || (typeof v==='string' && /^[A-Z0-9_]{1,56}$/.test(v)?'Alerta técnico: '+v:'Alerta não identificado'));
    const complete=l.passada_concluida===true;
    const message=complete?
      'A leitura de funis foi marcada como concluída. Ainda precisamos conferir se as negociações corretas chegaram ao cadastro.' :
      'A leitura ainda não está comprovadamente concluída. Confira os alertas e os dados abaixo.';
    const level=problems.length||!complete?'warn':'info';
    const items=problems.length?'<div class="dc-ai-report-alerts"><strong>Pontos que precisam de atenção</strong><ul>'+
      problems.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul></div>':
      note('Nenhum alerta de progresso identificado nesta leitura.');
    const stats=metric('Funis selecionados',number(l.funis_selecionados))+
      metric('Funis lidos',number(l.funis_lidos))+
      metric('Negociações lidas',number(l.negocios_lidos))+
      metric('Aguardando revisão',number(l.aguardando_revisao));
    const extra=metric('Execuções de leitura',number(l.execucoes_paginadas))+
      metric('Falhas nas últimas 24h',number(l.importacoes_com_erro_ultimas_24h));
    const plain=['Sincronização CRM',message,
      'Funis: '+number(l.funis_lidos)+' de '+number(l.funis_selecionados),
      'Negociações lidas: '+number(l.negocios_lidos),
      'Aguardando revisão: '+number(l.aguardando_revisao),
      ...problems.map(v=>'Atenção: '+v),
      'Paridade por ID: NÃO COMPROVADA.',
      'Verificado em: '+date(data.verificado_em)].join('\n');
    return {html:heading('Situação da sincronização',message,level)+
      '<div class="dc-ai-report-metrics">'+stats+extra+'</div>'+items+
      '<div class="dc-ai-report-alerts"><strong>Conferência de cadastros pendente</strong><p>Esses números mostram o avanço da leitura, mas não provam que todas as negociações elegíveis foram importadas, sem duplicidade.</p></div>'+
      note('Consulta realizada em: '+date(data.verificado_em)),text:plain};
  }
  function formatHistory(data){
    if(!Array.isArray(data.execucoes))return null;
    const records=data.execucoes.slice(0,14);
    const failed=records.filter(x=>x.status==='failed'||x.status==='warning').length;
    const desc=records.length?
      'Encontrei '+records.length+' execução'+(records.length===1?'':'ões')+' registrada'+(records.length===1?'':'s')+
      (failed?' e '+failed+' com alerta ou falha.':'.'):
      'Ainda não existem auditorias registradas no histórico consultado.';
    const html=records.map(row=>{
      const state=STATES[row.status]||STATES.unknown;
      const alerts=Array.isArray(row.problemas)?row.problemas.slice(0,10).map(x=>PROBLEMS[x]||'Alerta técnico').join(' · '):'';
      const detail='Negociações lidas: '+number(row.leitura?.negocios_lidos)+
        (alerts?' · '+alerts:'')+(row.error_code?' · Erro: '+String(row.error_code).slice(0,56):'');
      return '<div class="dc-ai-report-line"><div><strong>'+esc(date(row.iniciada_em))+'</strong><small>'+
        esc(detail)+'</small></div>'+badge(state[0],state[1])+'</div>';
    }).join('');
    return {html:heading('Auditorias recentes',desc,failed?'warn':'info')+
      (records.length?'<div class="dc-ai-report-lines">'+html+'</div>':'')+
      note('A reconciliação completa por ID entre o CRM e o cadastro ainda não foi comprovada.'),
      text:['Auditorias recentes',desc,...records.map(r=>date(r.iniciada_em)+': '+(STATES[r.status]||STATES.unknown)[0]),
        'Reconciliação por ID: não comprovada.'].join('\n')};
  }
  function formatCapabilities(data) {
    if(typeof data.acesso!=='string'||!Array.isArray(data.nao_disponivel))return null;
    const limitations=data.nao_disponivel.slice(0,12).filter(x=>typeof x==='string');
    const message='A conexão permite consultar informações técnicas e de progresso. Não tem permissão para modificar cadastros ou negociações.';
    return {html:heading('O que o MCP pode fazer',message,'info')+
      badge('Acesso: somente leitura','ok')+
      '<div class="dc-ai-report-alerts"><strong>Recursos ainda não disponíveis</strong><ul>'+
        limitations.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>'+
      note('A auditoria diária atual funciona separadamente de um agente autônomo.'),
      text:['Capacidades do MCP',message,'Ainda não disponível:',...limitations.map(x=>'- '+x)].join('\n')};
  }
  function render(tool,raw){
    const data=decode(raw);
    const labels={...TITLES};
    let report=null;
    if(data && data.isError===true){
      report={html:heading('A ferramenta retornou um erro','A consulta não entregou um resultado confiável. Confira o histórico e a fonte.','bad'),text:'Consulta MCP: ferramenta retornou erro.'};
    }else if(data && tool==='system_monitoring_status') report=formatMonitoring(data);
    else if(data && tool==='crm_sync_progress') report=formatProgress(data);
    else if(data && tool==='crm_audit_history') report=formatHistory(data);
    else if(data && tool==='mcp_capabilities') report=formatCapabilities(data);
    if(!report){
      report={html:heading('Resultado recebido','Esta ferramenta ainda não tem um modelo de relatório visual. A resposta original está disponível nos detalhes técnicos.','info'),
        text:(labels[tool]||'Consulta MCP')+': retorno recebido, sem interpretação automática.'};
    }
    const display=report.html+technique(raw);
    return {html:'<section class="dc-ai-report">'+display+'</section>',text:report.text};
  }
  const api={render,title:tool=>TITLES[tool]||tool,decode};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(typeof window!=='undefined')window.DCAiResults=api;
})();

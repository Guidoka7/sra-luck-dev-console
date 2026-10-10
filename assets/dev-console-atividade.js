// Atividade: linha do tempo do Sra Luck em frases simples, em duas colunas (Problemas | Deu certo).
// Fonte: GET /api/admin/monitoramento-jornada (Sra Luck, via sra-proxy, permissão monitoring.view).
// Nada aqui grava dados: a tela só lê. Sem CPF completo nem data de nascimento (o backend já mascara).
(()=>{
 const {$,esc}=DC;
 const AREAS={login:'Login',acesso:'Acesso ao app',pagamento:'Pagamento',boletos:'Pagamento',agenda:'Agenda',agendamentos:'Agenda',jornada:'Jornada',clube:'Clube de Vantagens',perfil:'Perfil',clientes:'Cadastro',notificacoes:'Notificações',app:'App',tela:'Telas do app',sistema:'Sistema',admin:'Admin'};
 const ORIGEM={app:'App da cliente',equipe:'Equipe (Admin)',sistema:'Sistema',tela:'Tela do app'};
 const RESULTADO={ok:['Deu certo','ok'],falha:['Não conseguiu','bad'],alerta:['Fora da regra','warn']};
 const POLL_MS=120000;
 const S={data:null,dias:1,cliente:null,clienteNome:null,area:'',q:'',tipo:'',carregadoEm:0,carregando:false,itens:new Map()};

 const areaLabel=a=>AREAS[a]||(a?String(a).charAt(0).toUpperCase()+String(a).slice(1).replace(/_/g,' '):'Outros');
 const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
 const horaFmt=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
 const diaKey=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
 function diaLabel(key){
  const hoje=DC.isoToday();const ontem=diaKey(new Date(Date.now()-864e5).toISOString());
  if(key===hoje)return'Hoje';if(key===ontem)return'Ontem';
  const [y,m,d]=key.split('-');return`${d}/${m}/${y}`;
 }

 // Destaca quem fez (nome da cliente, da equipe ou "Alguém com o CPF …") no começo da frase.
 function fraseHtml(it){
  const f=String(it.frase||'');const n=it.quem?.nome;let pre=null;
  if(n&&f.startsWith(n+' (equipe)'))pre=n+' (equipe)';else if(n&&f.startsWith(n))pre=n;
  else{const m=f.match(/^(Alguém com o CPF \S+|Alguém da equipe|O sistema|Uma cliente|Cliente removida)/);if(m)pre=m[1]}
  return pre?`<b>${esc(pre)}</b>${esc(f.slice(pre.length))}`:esc(f);
 }
 const passa=it=>{
  if(S.area&&areaLabel(it.area)!==S.area)return false;
  if(S.tipo&&it.resultado!==S.tipo)return false;
  if(S.q){const alvo=norm(`${it.frase} ${it.motivo||''} ${areaLabel(it.area)} ${it.tecnico?.rota||''}`);if(!norm(S.q).split(/\s+/).every(t=>alvo.includes(t)))return false}
  return true;
 };
 function itemHtml(it){
  const meta=[areaLabel(it.area),ORIGEM[it.origem]||it.origem].filter(Boolean).join(' · ');
  const simbolo=it.resultado==='ok'?'✓':it.resultado==='alerta'?'!':'✕';
  return`<button type="button" class="dc-at-item ${esc(it.resultado)}" data-id="${esc(it.id)}"><span class="dc-at-sym" aria-hidden="true">${simbolo}</span><span class="dc-at-body"><span class="dc-at-frase">${fraseHtml(it)}</span>${it.motivo?`<span class="dc-at-motivo">${esc(it.motivo)}</span>`:''}<span class="dc-at-meta">${esc(meta)}</span></span><time datetime="${esc(it.quando)}" title="${esc(DC.dateTimeFmt.format(new Date(it.quando)))}">${esc(horaFmt.format(new Date(it.quando)))}</time></button>`;
 }
 function listaHtml(itens,vazio){
  if(!itens.length)return`<div class="dc-at-vazio">${vazio}</div>`;
  let dia=null,out='';
  for(const it of itens){const k=diaKey(it.quando);if(k!==dia){dia=k;out+=`<div class="dc-at-dia">${esc(diaLabel(k))}</div>`}out+=itemHtml(it)}
  return out;
 }

 function renderFiltros(){
  const chips=[];
  if(S.cliente)chips.push(`<span class="dc-at-filtro">Só: <b>${esc(S.clienteNome||'esta cliente')}</b><button type="button" data-limpar="cliente" aria-label="Remover filtro de cliente">×</button></span>`);
  if(S.tipo)chips.push(`<span class="dc-at-filtro">Mostrando: <b>${esc(RESULTADO[S.tipo][0])}</b><button type="button" data-limpar="tipo" aria-label="Remover filtro de resultado">×</button></span>`);
  $('atFiltros').innerHTML=chips.join('');
  $('atFiltros').querySelectorAll('[data-limpar]').forEach(b=>b.onclick=()=>{const k=b.dataset.limpar;if(k==='cliente'){S.cliente=null;S.clienteNome=null;load()}else{S.tipo='';render()}});
  document.querySelectorAll('#atCards [data-tipo]').forEach(c=>{const ativo=c.dataset.tipo===S.tipo;c.classList.toggle('on',ativo);c.setAttribute('aria-pressed',String(ativo));});
 }


 function renderHero(){
  if(!S.data)return;
  const r=S.data.resumo||{}, falhas=Number(r.falhas||0), alertas=Number(r.alertas||0);
  const total=falhas+alertas,headline=$('atHeroHeadline'),sub=$('atHeroSub'),signal=$('atHeroSignal');
  signal.className='dc-at-hero-signal '+(falhas?'bad':alertas?'warn':'ok');
  headline.textContent=falhas?falhas+' falha(s) no período':alertas?alertas+' ocorrência(s) fora da regra':'Nenhuma falha registrada no período';
  sub.textContent=total
   ?'Abra uma ocorrência para consultar as evidências, seguir o roteiro de triagem e confirmar o resultado após a intervenção.'
   :'A leitura não registrou falhas ou alertas neste intervalo. Isso não substitui testes de disponibilidade.';
  const itens=S.data.problemas||[];
  const foco=itens.find(it=>it.resultado==='falha')||itens.find(it=>it.resultado==='alerta')||null;
  const box=$('atPriority');
  box.hidden=!foco;
  if(foco){
   $('atPriorityTitle').textContent=foco.frase||'Ocorrência que requer investigação';
   $('atPriorityReason').textContent=foco.motivo||'Motivo não informado. Consulte os dados técnicos para começar a triagem.';
   $('atPriorityStatus').textContent=foco.resultado==='falha'?'Última falha disponível':'Último alerta disponível';
   $('atPriorityOpen').dataset.id=foco.id;
  }else $('atPriorityOpen').removeAttribute('data-id');
 }
 function render(){
  const d=S.data;renderFiltros();if(!d)return;
  renderHero();
  const r=d.resumo||{};
  $('atFalhas').textContent=DC.fmt.format(r.falhas||0);$('atAlertas').textContent=DC.fmt.format(r.alertas||0);
  $('atOk').textContent=DC.fmt.format(r.deuCerto||0);$('atClientes').textContent=DC.fmt.format(r.clientesComProblema||0);
  $('atPeriodo').textContent=S.dias===1?'nas últimas 24 horas':`nos últimos ${S.dias} dias`;
  const nb=$('navBadge-atividade');if(nb){const n=(r.falhas||0)+(r.alertas||0);nb.textContent=n>99?'99+':n;nb.style.display=n?'inline-flex':'none'}

  const todos=[...(d.problemas||[]),...(d.sucessos||[])];S.itens=new Map(todos.map(i=>[i.id,i]));
  const areas=[...new Set(todos.map(i=>areaLabel(i.area)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const sel=$('atArea');if(S.area&&!areas.includes(S.area))areas.push(S.area);
  sel.innerHTML='<option value="">Todas as áreas</option>'+areas.map(a=>`<option${a===S.area?' selected':''}>${esc(a)}</option>`).join('');

  const problemas=S.tipo==='ok'?[]:(d.problemas||[]).filter(passa);
  const sucessos=S.tipo&&S.tipo!=='ok'?[]:(d.sucessos||[]).filter(passa);
  const filtrando=!!(S.q||S.area||S.tipo);
  $('atProblemasN').textContent=problemas.length;$('atSucessosN').textContent=sucessos.length;
  $('atProblemas').innerHTML=listaHtml(problemas,S.tipo==='ok'?'Mostrando só o que deu certo.':filtrando?'Nenhum problema com esses filtros.':'Nenhuma falha registrada nesta leitura.');
  $('atSucessos').innerHTML=listaHtml(sucessos,S.tipo&&S.tipo!=='ok'?'Mostrando só os problemas.':filtrando?'Nada com esses filtros.':'Nenhuma ação registrada no período.');

  const motivos=d.motivosFrequentes||[];
  $('atMotivos').hidden=!motivos.length||!!S.cliente;
  $('atMotivosLista').innerHTML=motivos.map(m=>`<button type="button" class="dc-at-motivo-item" data-q="${esc(m.motivo)}"><b>${DC.fmt.format(m.total)}×</b><span>${esc(m.motivo)}</span><small>último ${esc(DC.relTime(m.ultimo))}</small></button>`).join('');
  $('atMotivosLista').querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{S.q=b.dataset.q;$('atBusca').value=S.q;render()});
  window.lucide?.createIcons();
  window.DCActivityMotion?.onRender();
 }


 // Roteiros de triagem são sugestões operacionais, não diagnósticos comprovados.
 // Evitar resoluções automáticas: a linha do tempo é somente leitura.
 function triagem(it){
  const t=it.tecnico||{}, http=Number(t.status)||0, area=String(it.area||'').toLowerCase();
  const alvo=norm([it.motivo,it.frase,t.acao,t.rota].filter(Boolean).join(' '));
  if(it.resultado==='ok')return{
   titulo:'Registro concluído',hipotese:'Esta ocorrência foi registrada como bem-sucedida pelo monitoramento.',
   passos:[['Conferir o contexto','Compare a ação, a origem e o horário com a operação esperada.'],
    ['Validar se necessário','Caso esteja investigando uma falha anterior, verifique se a ação concluída corresponde ao mesmo fluxo e cliente.']],
   href:'visao-geral.html',rotulo:'Visão Geral'
  };
  if(http===401||http===403||/token|credenc|oauth|acesso negad|sem permiss|autenticac/.test(alvo)){
   return{titulo:'Autenticação ou autorização',
    hipotese:'A requisição pode ter sido recusada por token, credencial, sessão, permissão ou configuração de acesso. O motivo exato depende dos logs.',
    passos:[['Conferir resposta e origem','Verifique o HTTP, a rota, a hora e o Request ID abaixo.'],
     ['Revisar acesso','Compare a permissão da operação e o estado do conector; não copie tokens ou segredos em mensagens.'],
     ['Confirmar com teste real','Após a correção por pessoa autorizada, repita a operação original e verifique o novo evento.']],
    href:'integracoes.html',rotulo:'Revisar integrações'};
  }
  if(http===404||/rota nao encontrad|endpoint inexist|nao foi encontrad/.test(alvo)){
   return{titulo:'Rota ou versão publicada',
    hipotese:'O recurso pode não existir no deploy ativo, ter sido renomeado ou apontar para endereço incorreto.',
    passos:[['Identificar a rota','Confira método, caminho e código HTTP na evidência técnica.'],
     ['Conferir versão publicada','Compare a branch principal com o deploy e verifique se a rota está disponível nesse ambiente.'],
     ['Testar novamente','Após publicar a versão correta, confirme o endpoint e o fluxo na aplicação.']],
    href:'engenharia.html',rotulo:'Conferir deploys'};
  }
  if(http===429||/limite de requis|rate limit|muitas requis/.test(alvo)){
   return{titulo:'Limite de requisições',
    hipotese:'O serviço pode ter aplicado limite de uso ou recebido um volume acima da capacidade configurada.',
    passos:[['Medir recorrência','Confira se a falha aparece várias vezes no mesmo intervalo.'],
     ['Inspecionar integração','Verifique limites, retries e agendadores antes de alterar frequência de chamadas.'],
     ['Revalidar','Depois de ajustar a carga, faça um teste controlado e confira o evento novo.']],
    href:'infraestrutura.html',rotulo:'Ver infraestrutura'};
  }
  if(http>=500||/timeout|tempo limite|indispon.vel|conex.o falh|nao respondeu|erro interno/.test(alvo)){
   return{titulo:'Falha no serviço ou dependência',
    hipotese:'O backend ou uma dependência pode ter falhado, ficado lento ou indisponível. Isso não identifica sozinho a causa-raiz.',
    passos:[['Localizar a requisição','Use o horário, endpoint e Request ID para correlacionar os logs.'],
     ['Consultar saúde e incidentes','Confira API, banco, provedores e alterações de deploy no mesmo período.'],
     ['Confirmar a recuperação','Depois da intervenção, execute o teste correspondente e procure evidência da operação concluída.']],
    href:'problemas.html',rotulo:'Abrir Central de Problemas'};
  }
  if(/pagament|boleto|parcela|pix|cobranc/.test(area+' '+alvo)){
   return{titulo:'Operação financeira não concluída',
    hipotese:'O evento sugere uma falha no fluxo financeiro. Confira a origem antes de qualquer intervenção; não registre uma baixa apenas para apagar o alerta.',
    passos:[['Conferir a operação','Identifique parcela, lançamento e integração envolvida usando apenas os dados permitidos.'],
     ['Verificar o sistema de origem','Compare a operação com a situação do provedor financeiro e o histórico de sincronização.'],
     ['Validar novamente','Depois do ajuste autorizado na origem, sincronize e confirme que o novo evento corresponde ao status real.']],
    href:'integracoes.html',rotulo:'Ver integrações'};
  }
  if(/agenda|agendamento|reuniao|jornada|cliente|perfil|cadastro/.test(area)){
   return{titulo:'Revisar regra ou etapa da jornada',
    hipotese:'A atividade pode ter sido impedida por uma regra de negócio, campo obrigatório ou etapa incompleta.',
    passos:[['Localizar a etapa','Confira quem tentou, qual ação foi executada e o motivo apresentado.'],
     ['Revisar regras','Valide permissões, dados necessários e o estado da cliente na área administrativa.'],
     ['Confirmar o resultado','Repita o processo permitido e compare o evento novo com a ocorrência original.']],
    href:'sistema.html',rotulo:'Abrir Admin Sra. Luck'};
  }
  return{titulo:'Investigação orientada',
   hipotese:'Ainda não há evidências suficientes nesta atividade para determinar a causa. O motivo informado é um ponto de partida.',
   passos:[['Registrar o contexto','Guarde horário, área, motivo e Request ID, quando disponível.'],
    ['Cruzar com a Central de Problemas','Verifique logs, incidentes e mudanças que ocorreram no mesmo período.'],
    ['Reproduzir e confirmar','Reexecute a ação somente em condições seguras e verifique a próxima evidência.']],
   href:'problemas.html',rotulo:'Abrir Central de Problemas'};
 }
 function relatorio(it,p){
  const t=it.tecnico||{};
  return ['Sra. Luck / Dev Console — ficha de investigação',
   'Status: '+(RESULTADO[it.resultado]?.[0]||it.resultado),
   'Quando: '+(it.quando||'—'),
   'Área: '+areaLabel(it.area),
   'Origem: '+(ORIGEM[it.origem]||it.origem||'—'),
   'Evento: '+String(it.frase||'—'),
   'Motivo informado: '+String(it.motivo||'Não informado'),
   'HTTP: '+String(t.status||'—'),
   'Rota: '+[t.metodo,t.rota].filter(Boolean).join(' '),
   'Request ID: '+String(t.requestId||'—'),
   'Orientação sugerida (não confirmada): '+p.titulo,
   'Confirmar resolução somente após novo teste comprovado.'].join('\n');
 }
 function abrir(id){
  const it=S.itens.get(id);if(!it)return;
  const [rot,tom]=RESULTADO[it.resultado]||[it.resultado,'neutral'];
  const p=triagem(it),t=it.tecnico||{};
  const quando=new Date(it.quando),quandoText=Number.isFinite(quando.getTime())?DC.dateTimeFmt.format(quando):'—';
  const linhas=[
   ['Data e hora',quandoText],
   ['Área',areaLabel(it.area)],
   ['Origem',ORIGEM[it.origem]||it.origem||'—'],
   ['Ação',t.acao||'Não informada'],
   ['Endpoint',[t.metodo,t.rota].filter(Boolean).join(' ')||'Não informado'],
   ['Resposta HTTP',t.status==null?'Não informado':String(t.status)],
   ['Request ID',t.requestId||'Não informado']
  ];
  const evidencias=linhas.map(([a,b])=>`<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  const passos=p.passos.map(([h,d])=>`<li><strong>${esc(h)}</strong>${esc(d)}</li>`).join('');
  const corpo=`<div class="dc-at-investigation">
   <div class="dc-at-investigation-overline">CASE REVIEW / EVENT ${esc(it.id||'—')}</div>
   <div class="dc-at-investigation-hero ${tom==='bad'?'bad':tom==='warn'?'warn':'ok'}">
    <div class="dc-at-investigation-heading">${DC.chip(rot,tom)}<small>${esc(areaLabel(it.area))} / ${esc(quandoText)}</small></div>
    <h3>${fraseHtml(it)}</h3>${it.motivo?`<p>${esc(it.motivo)}</p>`:''}
   </div>
   <div class="dc-at-investigation-grid">
    <section class="dc-at-investigation-section"><header><h3>01 · O que sabemos</h3><small>EVIDÊNCIAS</small></header>
     <dl class="dc-at-investigation-evidence">${evidencias}</dl></section>
    <section class="dc-at-investigation-section"><header><h3>02 · Onde investigar</h3><small>HIPÓTESE / TRIAGEM</small></header>
     <p class="dc-at-investigation-note"><b>${esc(p.titulo)}.</b> ${esc(p.hipotese)}</p>
     <div class="dc-at-investigation-links"><a class="dc-btn primary" href="${esc(p.href)}">${esc(p.rotulo)} ↗</a>
      ${it.resultado==='ok'?'': '<a class="dc-btn" href="problemas.html">Central de Problemas ↗</a>'}</div>
    </section>
    <section class="dc-at-investigation-section full"><header><h3>03 · Passo a passo seguro</h3><small>INVESTIGAÇÃO ASSISTIDA</small></header>
     <ol class="dc-at-investigation-steps">${passos}</ol>
    </section>
   </div>
   <div class="dc-at-investigation-footnote">Nenhuma ação nesta tela corrige ou encerra a falha. Para considerar resolvido, confirme o resultado com um teste real e uma nova evidência do monitoramento.</div>
  </div>`;
  const rodape=[
   it.quem?.clienteId?`<button class="dc-btn" type="button" data-at="cliente">Histórico desta cliente</button>`:'',
   `<button class="dc-btn" type="button" data-at="copia">Copiar ficha técnica</button>`,
   t.requestId?'<button class="dc-btn" type="button" data-at="rid">Copiar request ID</button>':'',
   '<button class="dc-btn primary" type="button" data-at="atualizar">Atualizar evidências</button>'
  ].join('');
  const ov=DC.openDrawer('Diagnóstico · '+rot,corpo,{footer:rodape});
  ov.querySelector('.dc-drawer')?.classList.add('dc-at-investigation-drawer');
  ov.querySelector('[data-at="cliente"]')?.addEventListener('click',()=>{S.cliente=it.quem.clienteId;S.clienteNome=it.quem.nome;DC.closeDrawer();load()});
  ov.querySelector('[data-at="rid"]')?.addEventListener('click',()=>DC.copy(t.requestId));
  ov.querySelector('[data-at="copia"]')?.addEventListener('click',()=>DC.copy(relatorio(it,p)));
  ov.querySelector('[data-at="atualizar"]')?.addEventListener('click',async()=>{
   DC.closeDrawer();await load();
   if(S.itens.has(id))abrir(id);
   else DC.toast('Esta ocorrência não apareceu na leitura atual. Isso não comprova que a falha foi resolvida.');
  });
 }

 function aviso(html,tom='warn'){$('atAviso').innerHTML=html?`<div class="${tom==='bad'?'dc-at-aviso bad':'dc-at-aviso'}">${html}</div>`:''}
 async function load(){
  if(S.carregando)return;S.carregando=true;
  try{
   if(!DC.currentUser&&!await DC.guard())return;
   DC.setTopStatus('Atualizando…');
   const qs=new URLSearchParams({dias:String(S.dias)});if(S.cliente)qs.set('cliente',S.cliente);
   const r=await DC.api(`/api/admin/monitoramento-jornada?${qs}`,{timeout:30000});
   if(!r.ok){
    S.data=null;S.itens.clear();$('atPriority').hidden=true;$('atMotivos').hidden=true;$('atMotivosLista').innerHTML='';$('atHeroSignal').className='dc-at-hero-signal neutral';
    $('atHeroHeadline').textContent='Monitoramento indisponível';$('atHeroSub').textContent='Não foi possível verificar os eventos agora; consulte a Central de Problemas enquanto a conexão é restabelecida.';
    ['atFalhas','atAlertas','atOk','atClientes'].forEach(id=>$(id).textContent='—');
    ['atProblemasN','atSucessosN'].forEach(id=>$(id).textContent='—');
    ['atProblemas','atSucessos'].forEach(id=>$(id).innerHTML='<div class="dc-at-vazio">Sem dados para mostrar.</div>');
    if(r.data?.codigo==='MIGRATION_127_PENDENTE')aviso('<b>Falta um passo no banco do Sra Luck.</b> A linha do tempo precisa da <span class="dc-mono">migration_127_eventos_jornada.sql</span> aplicada. Enquanto isso, os erros técnicos continuam na Central de Problemas.');
    else if(r.status===404)aviso('<b>O Sra Luck publicado ainda não tem esta função.</b> Ela chega com o PR da linha do tempo (Atividade). Até lá, use a Central de Problemas.');
    else if(r.status===403)aviso('<b>Sem permissão.</b> Seu papel no Dev Console não pode ver o monitoramento.','bad');
    else aviso(`<b>Não foi possível carregar a atividade.</b> ${esc(r.error||'Tente de novo em instantes.')}`,'bad');
    DC.setTopStatus('Indisponível',r.status===403?'bad':'warn');return;
   }
   aviso('');S.data=r.data;S.carregadoEm=Date.now();render();
   DC.setTopStatus(`Atualizado ${horaFmt.format(new Date())}`,'ok');
  }finally{S.carregando=false}
 }

 function relogio(){const e=$('dcNow');if(e)e.textContent=DC.dateTimeFmt.format(new Date())}
 document.addEventListener('DOMContentLoaded',()=>{
  relogio();setInterval(relogio,30000);
  $('atDias').querySelectorAll('[data-dias]').forEach(b=>b.onclick=()=>{S.dias=Number(b.dataset.dias);$('atDias').querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b));});load()});
  let t=null;$('atBusca').oninput=e=>{clearTimeout(t);t=setTimeout(()=>{S.q=e.target.value.trim();render()},180)};
  $('atArea').onchange=e=>{S.area=e.target.value;render()};
  document.querySelectorAll('#atCards [data-tipo]').forEach(c=>c.onclick=()=>{S.tipo=S.tipo===c.dataset.tipo?'':c.dataset.tipo;render()});
  $('atPriorityOpen').onclick=e=>{const id=e.currentTarget.dataset.id;if(id)abrir(id)};
  document.addEventListener('keydown',e=>{
   if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!document.querySelector('.dc-overlay')){
    e.preventDefault();$('atBusca').focus();
   }
  });
  $('refreshBtn').onclick=load;
  document.querySelector('.dc-at-cols').addEventListener('click',e=>{const b=e.target.closest('.dc-at-item');if(b)abrir(b.dataset.id)});
  load();
  // Atualiza sozinho a cada 2 min, só com a aba visível (sem consultas com a aba esquecida aberta).
  DC.poll(async()=>{if(document.visibilityState==='visible')await load()},POLL_MS);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-S.carregadoEm>POLL_MS)load()});
 });
})();

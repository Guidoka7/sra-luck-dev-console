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
  if(S.tipo&&S.tipo!=='ok'&&it.resultado!=='ok'&&it.resultado!==S.tipo)return false;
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
  document.querySelectorAll('#atCards [data-tipo]').forEach(c=>c.classList.toggle('on',c.dataset.tipo===S.tipo));
 }

 function render(){
  const d=S.data;renderFiltros();if(!d)return;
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
  $('atProblemas').innerHTML=listaHtml(problemas,S.tipo==='ok'?'Mostrando só o que deu certo.':filtrando?'Nenhum problema com esses filtros.':'Nenhum problema no período. Tudo funcionando.');
  $('atSucessos').innerHTML=listaHtml(sucessos,S.tipo&&S.tipo!=='ok'?'Mostrando só os problemas.':filtrando?'Nada com esses filtros.':'Nenhuma ação registrada no período.');

  const motivos=d.motivosFrequentes||[];
  $('atMotivos').hidden=!motivos.length||!!S.cliente;
  $('atMotivosLista').innerHTML=motivos.map(m=>`<button type="button" class="dc-at-motivo-item" data-q="${esc(m.motivo)}"><b>${DC.fmt.format(m.total)}×</b><span>${esc(m.motivo)}</span><small>último ${esc(DC.relTime(m.ultimo))}</small></button>`).join('');
  $('atMotivosLista').querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{S.q=b.dataset.q;$('atBusca').value=S.q;render()});
  window.lucide?.createIcons();
 }

 function abrir(id){
  const it=S.itens.get(id);if(!it)return;const [rot,tom]=RESULTADO[it.resultado]||[it.resultado,'neutral'];const t=it.tecnico||{};
  const tecnico=[t.acao&&DC.field('Ação',t.acao,{mono:true}),t.rota&&DC.field('Rota',`${t.metodo||''} ${t.rota}`.trim(),{mono:true}),t.status&&DC.field('Resposta HTTP',String(t.status),{mono:true}),t.requestId&&DC.field('Request ID',t.requestId,{mono:true})].filter(Boolean).join('');
  const corpo=`<div class="dc-at-detalhe ${esc(it.resultado)}"><p class="dc-at-frase">${fraseHtml(it)}</p>${it.motivo?`<p class="dc-at-motivo">${esc(it.motivo)}</p>`:''}</div>
   ${DC.field('Resultado',rot)}${DC.field('Quando',`${DC.dateTimeFmt.format(new Date(it.quando))} (${DC.relTime(it.quando)})`)}${DC.field('Área',areaLabel(it.area))}${DC.field('De onde veio',ORIGEM[it.origem]||it.origem)}
   ${tecnico?`<div class="dc-at-tecnico"><h3>Detalhes técnicos</h3>${tecnico}</div>`:''}`;
  const botoes=[it.quem?.clienteId?`<button class="dc-btn primary" data-at="cliente">Ver tudo de ${esc(it.quem.nome||'esta cliente')}</button>`:'',t.requestId?'<button class="dc-btn" data-at="rid">Copiar request ID</button>':'',it.resultado!=='ok'?'<a class="dc-btn" href="problemas.html">Central de Problemas</a>':''].join('');
  const ov=DC.openDrawer(rot,corpo,{footer:botoes});
  ov.querySelector('[data-at="cliente"]')?.addEventListener('click',()=>{S.cliente=it.quem.clienteId;S.clienteNome=it.quem.nome;DC.closeDrawer();load()});
  ov.querySelector('[data-at="rid"]')?.addEventListener('click',()=>DC.copy(t.requestId));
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
    S.data=null;['atProblemas','atSucessos'].forEach(id=>$(id).innerHTML='<div class="dc-at-vazio">Sem dados para mostrar.</div>');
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
  $('atDias').querySelectorAll('[data-dias]').forEach(b=>b.onclick=()=>{S.dias=Number(b.dataset.dias);$('atDias').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));load()});
  let t=null;$('atBusca').oninput=e=>{clearTimeout(t);t=setTimeout(()=>{S.q=e.target.value.trim();render()},180)};
  $('atArea').onchange=e=>{S.area=e.target.value;render()};
  document.querySelectorAll('#atCards [data-tipo]').forEach(c=>c.onclick=()=>{S.tipo=S.tipo===c.dataset.tipo?'':c.dataset.tipo;render()});
  $('refreshBtn').onclick=load;
  document.querySelector('.dc-at-cols').addEventListener('click',e=>{const b=e.target.closest('.dc-at-item');if(b)abrir(b.dataset.id)});
  load();
  // Atualiza sozinho a cada 2 min, só com a aba visível (sem consultas com a aba esquecida aberta).
  DC.poll(async()=>{if(document.visibilityState==='visible')await load()},POLL_MS);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-S.carregadoEm>POLL_MS)load()});
 });
})();

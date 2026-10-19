/* Two agent workspaces, backed by the existing monitoring and MCP snapshots. */
(()=>{'use strict';
 // Fixed SVG artwork: each specialty has its own silhouette and moving accent.
 const SYMBOLS={
  monitoring:['#79ddbc','<path d="M16 3 27 7v8c0 7-5 12-11 15C10 27 5 22 5 15V7Z"/><path class="symbol-accent" d="m9 17 4-4 4 6 3-4h5"/>'],
  crm:['#d6a2c6','<rect x="3" y="4" width="9" height="8" rx="2"/><rect x="20" y="20" width="9" height="8" rx="2"/><path d="M12 8h8a5 5 0 0 1 5 5v7M20 24h-8a5 5 0 0 1-5-5v-7"/><path class="symbol-accent" d="m22 16 3 4 3-4M4 16l3-4 3 4"/>'],
  scope:['#a8b9ff','<path d="M4 6h24l-9 11v9l-6 3V17Z"/><path class="symbol-accent" d="M9 11h14"/>'],
  identity:['#80d8ea','<circle cx="12" cy="11" r="5"/><path d="M3 27v-3a9 9 0 0 1 13-8"/><circle cx="23" cy="21" r="6"/><path class="symbol-accent" d="m27 26 3 4m-10-9 2 2 4-4"/>'],
  won:['#eac27c','<path d="M9 4h14v8a7 7 0 0 1-14 0Zm0 3H4v3a6 6 0 0 0 6 6m13-9h5v3a6 6 0 0 1-6 6M16 19v7m-7 3h14"/><path class="symbol-accent" d="m12 10 3 3 5-5"/>'],
  required:['#a9dda1','<path d="M10 5H6v24h20V5h-4"/><rect x="10" y="2" width="12" height="6" rx="2"/><path class="symbol-accent" d="m10 18 4 4 8-9"/>'],
  links:['#d6a2c6','<path d="m13 20-2 2a6 6 0 0 1-9-9l7-7a6 6 0 0 1 9 0m1 6 2-2a6 6 0 0 1 9 9l-7 7a6 6 0 0 1-9 0"/><path class="symbol-accent" d="m11 21 10-10"/>'],
  saude:['#79ddbc','<path d="M16 28 5 18C-3 10 8 0 16 9c8-9 19 1 11 9Z"/><path class="symbol-accent" d="M4 16h7l3-6 4 12 3-6h7"/>'],
  bugs:['#eea697','<rect x="9" y="9" width="14" height="19" rx="7"/><path d="m12 9-2-5m10 5 2-5M9 14H3m6 7H3m20-7h6m-6 7h6M16 10v17"/><path class="symbol-accent" d="m5 28 5-4m17 4-5-4"/>'],
  app:['#93b7ff','<rect x="7" y="2" width="18" height="28" rx="4"/><path d="M13 6h6m-4 20h2"/><path class="symbol-accent" d="m11 16 4 4 7-8"/>'],
  notificacoes:['#eac27c','<path d="M5 23h22l-3-5v-7a8 8 0 0 0-16 0v7Zm8 4a3 3 0 0 0 6 0"/><path class="symbol-accent" d="M3 8 1 12m28-4 2 4"/>'],
  jornada:['#b8a3ef','<circle cx="7" cy="7" r="4"/><circle cx="25" cy="25" r="4"/><path d="M11 7h11a6 6 0 0 1 0 12H10a3 3 0 0 0 0 6h11"/><path class="symbol-accent" d="m17 3 4 4-4 4"/>'],
  integracoes:['#80d8ea','<path d="M11 3v7m10-7v7M7 10h18v5a9 9 0 0 1-18 0Zm9 14v6"/><path class="symbol-accent" d="m14 13-2 5h6l-2 4"/>'],
  infra:['#a8b9ff','<rect x="3" y="3" width="26" height="10" rx="3"/><rect x="3" y="19" width="26" height="10" rx="3"/><path d="M8 8h8M8 24h8"/><circle class="symbol-accent" cx="24" cy="8" r="1"/><circle class="symbol-accent" cx="24" cy="24" r="1"/>']
 };
 function icon(id){const [color,art]=SYMBOLS[id]||SYMBOLS.monitoring;return `<svg class="dc-agent-symbol" style="--symbol-color:${color}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${art}</svg>`;}
 const CATALOG=[
  {id:'scope',name:'Guardião dos funis',icon:'layers',mission:'Confere a seleção e protege os funis excluídos.'},
  {id:'identity',name:'Identidade e duplicidades',icon:'users',mission:'Identifica correspondências ambíguas entre os cadastros.'},
  {id:'won',name:'Preferência pelo vendido',icon:'badge-check',mission:'Confere a prioridade do vendido elegível sobre o perdido.'},
  {id:'required',name:'Qualidade do cadastro',icon:'file-text',mission:'Verifica fechamento do contrato e modalidade.'},
  {id:'links',name:'Reconciliação dos vínculos',icon:'git-compare-arrows',mission:'Acompanha divergências entre os vínculos locais.'}
 ];
 const STATUS={paused:['Pausado no relatório','neutral'],insufficient:['Faltam dados para concluir','warn'],attention:['Revisão necessária','bad'],observed:['Sem divergências nos dados verificados','ok']};
 const METRICS={funis_excluidos_importados:'Registros fora da seleção',vendas_excluidas_em_conflito:'Vendidos em funis excluídos',identidades_ambiguas:'Identidades ambíguas',perdidos_preferidos_com_venda:'Perdidos com vendido correspondente',sem_fechamento:'Fechamento sem confirmação',sem_modalidade:'Modalidade sem confirmação',divergencias_vinculo:'Divergências de vínculo'};
 const esc=x=>DC.esc(String(x??''));
 let snapshot=null,unavailable=false,selected='monitoring',detail=null;
 const date=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Sem registro';
 function select(group,focus=false){
  if(!['monitoring','crm'].includes(group))return;selected=group;
  document.querySelectorAll('[data-agent-group]').forEach(b=>{const on=b.dataset.agentGroup===group;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;b.classList.toggle('is-selected',on);if(on&&focus)b.focus();});
  document.getElementById('agPanelMonitoring').hidden=group!=='monitoring';document.getElementById('agPanelCrm').hidden=group!=='crm';
 }
 function updateMonitoring(data){
  const agents=Array.isArray(data?.agentes)?data.agentes:[],attention=agents.filter(a=>['critico','atencao','aviso'].includes(a.status)).length,unknown=agents.filter(a=>a.status==='desconhecido').length;
  document.getElementById('agMonitoringMeta').textContent=`${agents.length} agente(s) · ${attention} com alertas${unknown?' · '+unknown+' sem cobertura completa':''}`;
 }
 function renderCrm(){
  snapshot=window.AgentOperations?.crmSnapshot?.()||null;
  const agents=snapshot?.agents||[],active=agents.filter(a=>a.enabled).length,attention=agents.filter(a=>a.status==='attention').length;
  document.getElementById('agCrmMeta').textContent=snapshot?`${active} relatório(s) habilitado(s)${attention?' · '+attention+' com alertas':''}${unavailable?' · atualização indisponível':''}${agents.some(a=>a.status==='insufficient')?' · cobertura incompleta':''}`:unavailable?'Consulta indisponível':'5 especialidades · aguardando evidências';
  document.getElementById('agCrmContext').textContent=snapshot?`${unavailable?'Atualização indisponível. Últimos dados conhecidos · ':'Dados do MCP · '}evidência: ${date(snapshot.observed_at)} · consulta: ${date(snapshot.queried_at)} (Brasília).`:unavailable?'Não foi possível consultar os especialistas. Use Atualizar para tentar novamente.':'Aguardando o relatório MCP. Os estados serão exibidos após a consulta.';
  document.getElementById('agCrmGrid').innerHTML=CATALOG.map(c=>{
   const a=agents.find(x=>x.id===c.id),[label,tone]=STATUS[a?.status]||STATUS.insufficient;
   return `<button type="button" class="dc-agent-row dc-crm-agent-card" data-crm-agent="${c.id}" aria-label="Abrir ${esc(c.name)}"><span class="dc-agent-avatar">${icon(c.id)}</span><span class="dc-agent-row-copy"><strong>${esc(c.name)}</strong><small>${Number.isSafeInteger(a?.issues)?esc(a.issues)+' ocorrência(s)':'Contagem não confirmada'}</small></span>${DC.chip(label,tone)}<span class="dc-agent-row-arrow" aria-hidden="true">↗</span></button>`;
  }).join('');renderCrmNews(agents);window.lucide?.createIcons();
 }
 function newsGroup(id,name,items,crm=false){
  const open=crm?`data-crm-agent="${esc(id)}"`:`data-news-agent="${esc(id)}"`;
  return `<section class="dc-agent-news-group" aria-label="${esc(name)}"><button type="button" class="dc-agent-news-heading" ${open}><span class="dc-agent-avatar">${icon(id)}</span><strong>${esc(name)}</strong><span aria-hidden="true">↗</span></button><ul>${items.length?items.map(n=>`<li class="dc-agent-news-item ${['ruim','atencao','boa'].includes(n.tipo)?n.tipo:'info'}"><span class="dc-agent-news-kind">${esc({ruim:'Prioridade',atencao:'Atenção',boa:'Confirmado',info:'Acompanhamento'}[n.tipo]||'Acompanhamento')}</span><p>${esc(n.texto)}</p></li>`).join(''):'<li class="dc-agent-news-empty">Nenhuma novidade registrada para este agente nesta consulta.</li>'}</ul></section>`;
 }
 function renderMonitoringNews(data){
  const order={ruim:0,atencao:1,boa:2};
  document.getElementById('agFeed').innerHTML=(data?.agentes||[]).map(a=>newsGroup(a.id,a.nome,(data.novidades||[]).filter(n=>n.agente===a.id).slice().sort((a,b)=>(order[a.tipo]??3)-(order[b.tipo]??3)))).join('')||'<p class="dc-agent-news-empty">Aguardando a consulta dos agentes.</p>';
 }
 function renderCrmNews(agents){
  const feed=document.getElementById('agCrmFeed');if(!feed)return;
  feed.innerHTML=CATALOG.map(c=>{const a=agents.find(x=>x.id===c.id),label=STATUS[a?.status]?.[0]||STATUS.insufficient[0];
   return newsGroup(c.id,c.name,[{tipo:unavailable||!a||a.status==='insufficient'?'atencao':a.status==='attention'?'ruim':a.status==='observed'?'boa':'info',texto:unavailable?'A atualização falhou. Os últimos resultados precisam ser consultados com essa limitação.':a?.explanation?.oQue||label}],true);
  }).join('');
 }
 function reportText(a){
  const e=a?.explanation;
  if(!e)return '<div class="dc-explain"><b>O que sabemos até agora</b><p>O relatório ainda não trouxe uma explicação detalhada deste resultado. Atualize os dados para conferir.</p><b>O que fazer agora</b><p>Abra o relatório completo para consultar as informações disponíveis. Não altere cadastros sem confirmar o caso.</p></div>';
  return `<div class="dc-explain"><b>O que aconteceu</b><p>${esc(e.oQue)}</p><b>Como isso afeta a operação</b><p>${esc(e.porQue)}</p><b>O que fazer agora</b><ol>${(e.comoResolver||[]).map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>`;
 }
 function openCrm(id){
  const c=CATALOG.find(x=>x.id===id);if(!c)return;
  const a=snapshot?.agents.find(x=>x.id===id),[label,tone]=STATUS[a?.status]||STATUS.insufficient;
  detail=id;
  const rows=Object.entries(a?.metrics||{}).map(([key,value])=>`<div class="dc-crm-metric"><span>${esc(METRICS[key]||key)}</span><strong>${Number.isSafeInteger(value)?esc(value):'Sem confirmação'}</strong></div>`).join('');
  DC.openDrawer(c.name,`<div class="dc-crm-agent-detail"><span class="dc-agent-avatar">${icon(c.id)}</span><p>${esc(c.mission)}</p>${DC.chip(label,tone)}${reportText(a)}<details><summary>Números e data da verificação</summary><div class="dc-inspect-field"><strong>Dados consultados</strong><p>Origem: cópia local dos dados do CRM, consultada pelo MCP</p><p>Dados registrados em: ${esc(date(snapshot?.observed_at))} (Brasília)</p>${rows||'<p>As métricas deste especialista ainda não estão disponíveis.</p>'}</div></details><details><summary>O que esta verificação ainda não confirma</summary>${(snapshot?.limitations||['Sem evidência disponível para confirmar o estado.']).map(x=>`<p>${esc(x)}</p>`).join('')}</details><div class="dc-toolbar"><button type="button" class="dc-btn" id="agCrmReport">Alimentação e relatório MCP</button><button type="button" class="dc-btn" id="agCrmBack">Voltar aos especialistas</button></div></div>`);
  if(window.AgentReports){const box=document.querySelector('.dc-crm-agent-detail');if(box){const explanation=box.querySelector('.dc-explain');if(explanation){while(box.firstChild&&box.firstChild!==explanation)box.firstChild.remove();}box.innerHTML=window.AgentReports.crm(c,a,snapshot,DC.chip(label,tone),box.innerHTML);}window.AgentReports.mount();}
  document.getElementById('agCrmReport').onclick=()=>{detail=null;window.AgentOperations?.show();};
  document.getElementById('agCrmBack').onclick=()=>{detail=null;DC.closeDrawer();select('crm');};window.lucide?.createIcons();
 }
 document.addEventListener('DOMContentLoaded',()=>{
  document.querySelectorAll('[data-agent-symbol]').forEach(el=>{el.innerHTML=icon(el.dataset.agentSymbol);});
  const tabs=[...document.querySelectorAll('[data-agent-group]')];
  tabs.forEach((b,i)=>{b.onclick=()=>select(b.dataset.agentGroup);b.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(tabs[next].dataset.agentGroup,true);};});
  document.getElementById('agCrmFeed').onclick=e=>{const b=e.target.closest('[data-crm-agent]');if(b)openCrm(b.dataset.crmAgent);};
  document.getElementById('agFeed').onclick=e=>{const b=e.target.closest('[data-news-agent]');if(b)window.openAgent?.(b.dataset.newsAgent);};
  document.getElementById('agCrmGrid').onclick=e=>{const b=e.target.closest('[data-crm-agent]');if(b)openCrm(b.dataset.crmAgent);};
  // Both views use the existing refresh paths and permissions.
  document.getElementById('refreshBtn').addEventListener('click',()=>window.AgentOperations?.refresh?.());
  renderCrm();select(selected);if(window.G?.data)updateMonitoring(window.G.data);
 });
 window.addEventListener('agent-operations-updated',()=>{unavailable=false;renderCrm();if(detail&&document.querySelector('.dc-crm-agent-detail')&&!document.activeElement?.matches('input,select'))openCrm(detail);});
 window.addEventListener('agent-operations-unavailable',()=>{unavailable=true;renderCrm();});
 window.AgentGroups={icon,reportText,renderMonitoringNews,updateMonitoring,monitoringUnavailable:()=>{document.getElementById('agMonitoringMeta').textContent='Consulta indisponível · tente atualizar';}};
})();

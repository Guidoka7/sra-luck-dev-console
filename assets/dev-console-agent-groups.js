/* Two agent workspaces, backed by the existing monitoring and MCP snapshots. */
(()=>{'use strict';
 const CATALOG=[
  {id:'scope',name:'Guardião dos funis',icon:'filter',mission:'Confere a seleção e protege os funis excluídos.'},
  {id:'identity',name:'Identidade e duplicidades',icon:'users',mission:'Identifica correspondências ambíguas entre os cadastros.'},
  {id:'won',name:'Preferência pelo vendido',icon:'badge-check',mission:'Confere a prioridade do vendido elegível sobre o perdido.'},
  {id:'required',name:'Qualidade do cadastro',icon:'clipboard-check',mission:'Verifica fechamento do contrato e modalidade.'},
  {id:'links',name:'Reconciliação dos vínculos',icon:'git-compare-arrows',mission:'Acompanha divergências entre os vínculos locais.'}
 ];
 const STATUS={paused:['Pausado no relatório','neutral'],insufficient:['Evidência insuficiente','warn'],attention:['Revisão necessária','bad'],observed:['Sem divergência observada','ok']};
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
   return `<button type="button" class="dc-agent-card dc-crm-agent-card" data-crm-agent="${c.id}" aria-label="Abrir ${esc(c.name)}"><div class="dc-agent-head"><span class="dc-agent-avatar"><i data-lucide="${c.icon}"></i></span><div><strong>${esc(c.name)}</strong><small>${esc(c.mission)}</small></div></div><div class="dc-agent-card-status">${DC.chip(label,tone)}</div><div class="dc-agent-foot"><span>${Number.isSafeInteger(a?.issues)?esc(a.issues)+' ocorrência(s)':'Contagem não confirmada'}</span><span>Ver detalhes →</span></div></button>`;
  }).join('');window.lucide?.createIcons();
 }
 function openCrm(id){
  const c=CATALOG.find(x=>x.id===id);if(!c)return;
  const a=snapshot?.agents.find(x=>x.id===id),[label,tone]=STATUS[a?.status]||STATUS.insufficient;
  detail=id;
  const rows=Object.entries(a?.metrics||{}).map(([key,value])=>`<div class="dc-crm-metric"><span>${esc(METRICS[key]||key)}</span><strong>${Number.isSafeInteger(value)?esc(value):'Sem confirmação'}</strong></div>`).join('');
  DC.openDrawer(c.name,`<div class="dc-crm-agent-detail"><span class="dc-agent-avatar"><i data-lucide="${c.icon}"></i></span><p>${esc(c.mission)}</p>${DC.chip(label,tone)}<div class="dc-inspect-field"><strong>Evidências</strong><p>Origem: MCP · espelho local do CRM</p><p>Observação: ${esc(date(snapshot?.observed_at))} (Brasília)</p>${rows||'<p>As métricas deste especialista ainda não estão disponíveis.</p>'}</div><div class="dc-inspect-field"><strong>Próximo passo</strong><p>${esc(a?.next||'Atualize a alimentação MCP para consultar as evidências deste especialista.')}</p></div><details><summary>Alcance e limites</summary>${(snapshot?.limitations||['Sem evidência disponível para confirmar o estado.']).map(x=>`<p>${esc(x)}</p>`).join('')}</details><div class="dc-toolbar"><button type="button" class="dc-btn" id="agCrmReport">Alimentação e relatório MCP</button><button type="button" class="dc-btn" id="agCrmBack">Voltar aos especialistas</button></div></div>`);
  document.getElementById('agCrmReport').onclick=()=>{detail=null;window.AgentOperations?.show();};
  document.getElementById('agCrmBack').onclick=()=>{detail=null;DC.closeDrawer();select('crm');};window.lucide?.createIcons();
 }
 document.addEventListener('DOMContentLoaded',()=>{
  const tabs=[...document.querySelectorAll('[data-agent-group]')];
  tabs.forEach((b,i)=>{b.onclick=()=>select(b.dataset.agentGroup);b.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(tabs[next].dataset.agentGroup,true);};});
  document.getElementById('agCrmGrid').onclick=e=>{const b=e.target.closest('[data-crm-agent]');if(b)openCrm(b.dataset.crmAgent);};
  // Both views use the existing refresh paths and permissions.
  document.getElementById('refreshBtn').addEventListener('click',()=>window.AgentOperations?.refresh?.());
  renderCrm();select(selected);if(window.G?.data)updateMonitoring(window.G.data);
 });
 window.addEventListener('agent-operations-updated',()=>{unavailable=false;renderCrm();if(detail&&document.querySelector('.dc-crm-agent-detail')&&!document.activeElement?.matches('input,select'))openCrm(detail);});
 window.addEventListener('agent-operations-unavailable',()=>{unavailable=true;renderCrm();});
 window.AgentGroups={updateMonitoring,monitoringUnavailable:()=>{document.getElementById('agMonitoringMeta').textContent='Consulta indisponível · tente atualizar';}};
})();

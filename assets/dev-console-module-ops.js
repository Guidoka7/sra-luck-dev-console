/* Read-only operations inspector. No mutations, no optimistic states, no sample data. */
(()=>{
'use strict';
const API='/api/infra-scan?mode=module-ops&module=';
const esc=v=>window.DC.esc(v);
const validModules=new Set(['supabase','supabase-dev','vercel','github','stores']);
const safeNumber=n=>typeof n==='number'&&Number.isFinite(n);
const tone={normal:'#6bdfbe',warning:'#f0bd74',critical:'#f37e8b',unknown:'#7794a7'};
function displayDate(raw){
 if(!raw)return'Sem data';const d=new Date(raw);
 return Number.isFinite(d.getTime())?d.toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'medium'}):'Data inválida';
}
function label(state){return ({normal:'Normal · amostra',warning:'Atenção',critical:'Crítico',unknown:'Sem medida',observed:'Consulta concluída',ci_failed:'CI falhou no SHA atual',ci_unverified:'CI não comprovado no SHA atual',unavailable:'Falha na consulta',not_configured:'Não conectado',observed_partial:'Provedores consultados'})[state]||'Sem evidência'}
function link(href,text){
 const a=document.createElement('a');a.className='dc-btn';a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=text+' ↗';return a;
}
function text(tag,value,cls){const e=document.createElement(tag);e.textContent=value;e.className=cls||'';return e}
function tag(container,tagName,value,cls){const e=text(tagName,value,cls);container.append(e);return e}
function renderGauge(g,container){
 const metric=document.createElement('button');metric.type='button';metric.className='ops-gauge';
 const value=safeNumber(g.value)?Math.max(0,Math.min(100,g.value)):null;
 const state=tone[g.state]?g.state:'unknown';
 const ring=document.createElement('span');ring.className='ops-ring';ring.setAttribute('aria-hidden','true');
 ring.style.setProperty('--slice',(value==null?0:value)+'%');ring.style.setProperty('--tint',tone[state]);
 const valueText=text('span',value==null?'—':(Math.round(value*10)/10).toLocaleString('pt-BR')+'%','ops-ring-number');
 ring.append(valueText);metric.append(ring);
 const desc=document.createElement('span');desc.className='ops-gauge-desc';
 desc.append(text('strong',g.label||'Métrica'),text('small',label(state)));
 metric.append(desc);metric.setAttribute('aria-label',(g.label||'Métrica')+': '+label(state)+(value==null?'':', '+value+'%'));
 metric.addEventListener('click',()=>{
  const detail=container.parentElement.querySelector('.ops-gauge-detail');
  if(detail)detail.textContent=g.label+': '+(value==null?'medição indisponível':value.toLocaleString('pt-BR')+'%')+'. '+(g.evidence||'Sem informação adicional.');
 });
 container.append(metric);
}
function render(result,root,key,contextNode,embedded=false){
 root.replaceChildren();
 const state=result?.state||'unavailable';
 const top=text('div','','ops-status-line');
 top.append(tag(top,'span',label(state),'ops-status '+(result.providerOk&&state!=='ci_failed'&&state!=='ci_unverified'?'observed':'warn')));
 if(result.observedAt)tag(top,'small','Consulta: '+displayDate(result.observedAt));
 root.append(top);
 if(result.provenance)tag(root,'p','Fonte: '+result.provenance,'ops-provenance');
 if(result.warning)tag(root,'p','Aviso: '+result.warning,'ops-warning');
 if(Array.isArray(result.gauges)&&result.gauges.length){
  const grid=text('div','','ops-gauge-grid');result.gauges.forEach(g=>renderGauge(g,grid));root.append(grid);
  tag(root,'div','Clique em uma métrica para ver a evidência correspondente.','ops-gauge-detail');
 }
 if(key==='supabase'||key==='supabase-dev'){
  const s=result.services||{};
  const p=text('div','','ops-stat-row');
  tag(p,'strong',s.databaseProbe?'Banco: '+(s.databaseProbe.ok?'respondendo':'falha HTTP '+(s.databaseProbe.status??'?')):'Banco: sem probe específico');
  tag(p,'span','Latência do provedor: '+(safeNumber(s.providerLatencyMs)?s.providerLatencyMs+' ms':'não disponível'));
  root.append(p);
  if(s.oomKillsDelta!=null)tag(root,'p','OOM kills desde a última amostra válida: '+s.oomKillsDelta,'ops-warning');
  if(s.postgresRestartsDelta!=null)tag(root,'p','Reinícios do Postgres desde a última amostra: '+s.postgresRestartsDelta,'ops-warning');
  if(Array.isArray(s.connectionSignals)&&s.connectionSignals.length){
   const d=document.createElement('details');d.className='ops-expand';d.append(tag(d,'summary','Contadores reais de conexões ('+s.connectionSignals.length+')'));
   const l=document.createElement('div');s.connectionSignals.forEach(c=>tag(l,'p',c.name+': '+c.value));d.append(l);root.append(d);
  }else tag(root,'p','Conexões do banco: métrica não recebida.','ops-subtle');
  tag(root,'p',result.note||'','ops-subtle');
 }
 if(key==='vercel'){
  tag(root,'p','Modo Git do Console: MANUAL (política do vercel.json da main). Não é um comando de publicação.','ops-policy');
  if(result.projectId)tag(root,'p','Projeto conectado: '+result.projectId,'ops-subtle');
  tag(root,'h4','Últimos deployments consultados','ops-subhead');
  const list=text('div','','ops-list');
  (result.recentDeployments||[]).forEach(d=>{
   const card=text('div','','ops-list-row');
   const pill=text('span',d.state||'UNKNOWN','ops-deploy-pill '+String(d.state==='READY'?'ok':d.state==='ERROR'?'bad':'pending'));
   card.append(pill,text('span',(d.target||'preview')+' · '+(d.ref||'branch não informado'),'ops-list-branch'),text('time',displayDate(d.createdAt),'ops-list-time'));
   list.append(card);
  });
  root.append(list);if(!result.recentDeployments?.length)tag(root,'p','Nenhum deployment retornado.','ops-subtle');
  tag(root,'p','Amostra: '+(result.returnedCount||0)+' de até '+(result.returnedLimit||8)+' deployments consultados — não representa a quota mensal.','ops-subtle');
  tag(root,'p',result.guardrail||'','ops-warning');
  if(!embedded)root.append(link('https://vercel.com/dashboard','Abrir Vercel'),link('https://github.com/Guidoka7/sra-luck-dev-console/actions/workflows/manual-release.yml','Solicitar deploy manual'),link('https://github.com/Guidoka7/sra-luck-dev-console/actions/workflows/deployment-policy.yml','Solicitar modo manual/automático'));
 }
 if(key==='github'){
  const ci=result.ci;
  if(ci){
   tag(root,'p','Commit main confirmado: '+(ci.sha||'não confirmado'),'ops-subtle');
   tag(root,'p','Validação do SHA: '+({passed:'CI aprovado',failed:'CI com falha',pending:'CI em andamento',unverified:'Sem comprovação'}[ci.state]||'Sem comprovação')+'. '+(ci.reason||''),'ops-warning');
   for(const check of ci.checks||[])tag(root,'p',check.name+': '+(check.conclusion||check.status||'sem execução'),'ops-subtle');
  }
  if(result.guardian)tag(root,'p','Guardian: '+(result.guardian.conclusion||'sem execução')+
   ' · '+displayDate(result.guardian.lastRunAt)+'. '+result.guardian.note,'ops-warning');
  tag(root,'h4','CI e rotinas recentes','ops-subhead');
  const list=text('div','','ops-list');
  (result.workflows||[]).forEach(w=>{
   const card=text('div','','ops-list-row');
   const status=w.conclusion||w.status||'unknown';
   card.append(text('span',status,'ops-deploy-pill '+(status==='success'?'ok':status==='failure'?'bad':'pending')));
   card.append(text('span',w.name+' · '+(w.branch||'sem branch'),'ops-list-branch'));
   card.append(text('time',displayDate(w.createdAt),'ops-list-time'));list.append(card);
  });
  root.append(list);
  tag(root,'p',result.note||'Não foi possível consultar os workflows.','ops-subtle');
  if(!embedded)root.append(link('https://github.com/Guidoka7/sra-luck-dev-console/actions','Abrir ações e logs'));
 }
 if(key==='stores'){
  if(window.renderMobileOps)window.renderMobileOps(result,root,contextNode,embedded);
  else tag(root,'p','Interface de monitoramento mobile indisponível. Sem status comprovado.','ops-warning');
 }
}
function open(id){
 const map={'infra-supabase':['supabase','Supabase · Sra. Luck'],
  'infra-vercel':['vercel','Vercel · Deploy e funções'],
  'infra-git':['github','GitHub · CI e branches'],
  'dev-deploy':['vercel','Gerenciamento de versões'],
  'mobile':['stores','Aplicativos · Play Store e App Store'],
  'mob-android':['stores','Play Store · Publicações'],
  'mob-ios':['stores','App Store · Publicações'],
  'mob-update':['stores','Versões e atualizações'],
  'mob-push':['stores','Firebase e notificações nativas']};
 const spec=map[id];if(!spec)return false;
 const [initial,title]=spec;
 const html='<div class="ops-inspector"><div class="ops-eyebrow">CONTROLE TÉCNICO / EVIDÊNCIA DO PROVEDOR</div><p class="ops-intro">Apenas consultas reais autenticadas. Ausência de chave, métrica ou integração nunca aparece como saudável.</p>'+
  (id==='infra-supabase'?'<div class="ops-switch"><button type="button" data-ops-source="supabase" class="selected">Sra. Luck</button><button type="button" data-ops-source="supabase-dev">Banco Dev</button></div>':'')+
  '<div class="ops-output" aria-live="polite">Consultando evidências…</div></div>';
 const ov=DC.openDrawer(title,html,{footer:'<button type="button" class="dc-btn" id="opsRetry">Atualizar diagnóstico</button><button type="button" class="dc-btn" id="opsClose">Fechar</button>'});
 ov.querySelector('.dc-drawer')?.classList.add('wide','ops-drawer');
 const output=ov.querySelector('.ops-output');let selected=initial,sequence=0;
 async function refresh(){
  const requestSequence=++sequence;output.textContent='Consultando '+selected+'…';
  const response=await DC.api(API+encodeURIComponent(selected),{timeout:29000});
  if(requestSequence!==sequence||!output.isConnected)return;
  if(!response.ok && !response.data?.module){output.textContent='Consulta falhou: '+(response.error||'HTTP '+response.status)+'. Nenhum status confirmado.';return}
  render(response.data||{},output,selected,id);
  const p=response.data||{};
  const ciFailed=selected==='github'&&p.state==='ci_failed';
  const ciOk=selected==='github'&&p.state==='observed';
  const observed=selected==='github'?ciOk:p.providerOk===true;
  const state=p.configured===false||ciFailed||p.providerOk===false&&selected!=='stores'?'attention':'partial';
  window.ecoReportNodeEvidence?.(id,{node:id,state,
   checks:[{state:p.configured===false?'not_configured':ciFailed?'error':observed?'responsive':selected==='stores'?'partial':'not_tested',level:'provider'}]});
 }
 ov.querySelectorAll('[data-ops-source]').forEach(btn=>btn.addEventListener('click',()=>{
  selected=btn.dataset.opsSource;
  ov.querySelectorAll('[data-ops-source]').forEach(el=>el.classList.toggle('selected',el===btn));
  refresh();
 }));
 ov.querySelector('#opsRetry')?.addEventListener('click',refresh);
 ov.querySelector('#opsClose')?.addEventListener('click',()=>ov.querySelector('.dc-drawer-close')?.click());
 refresh();return true;
}
window.openEcosystemOperations=open;
window.EcoModuleOperations={render,validModules};
})();


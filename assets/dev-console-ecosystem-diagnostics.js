/* Diagnostics inspector for ALL map nodes that do not already have a
 * specialized inspector. Every action is backed by a real GET or existing UI.
 * No timers, optimistic health states, fake logs, or credential access.
 */
(()=>{'use strict';
 const api='/api/infra-scan?mode=ecosystem-node&node=';
 const status={
  functional:{label:'QA funcional de auditoria comprovado',css:'attention'},
  partial:{label:'Consultas verificadas · QA funcional pendente',css:'attention'},
  attention:{label:'Atenção · ver evidências',css:'warning'},
  pending:{label:'Sem teste funcional homologado',css:'unknown'},
  excluded:{label:'Fora do escopo atual',css:'unknown'}
 };
 const checks={
  responsive:{label:'Consulta validada',css:'attention'},stale:{label:'Dados vencidos',css:'warning'},
  error:{label:'Falha observada',css:'critical'},unavailable:{label:'Indisponível',css:'critical'},
  blocked:{label:'Acesso bloqueado pelo contrato',css:'warning'},not_configured:{label:'Sem configuração',css:'unknown'},
  not_tested:{label:'Teste pendente',css:'unknown'},historical:{label:'Histórico eventual',css:'unknown'},missing:{label:'Sem registros',css:'warning'},
  partial:{label:'Parcial',css:'attention'},excluded:{label:'Não testar Admin',css:'unknown'}
 };
 function make(tag,cls,value){const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)e.textContent=String(value);return e}
 function fmtDate(v){const t=Date.parse(v||'');return Number.isFinite(t)?new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Sem hora confirmada'}
 function render(root,report){
  root.replaceChildren();
  if(!report||!report.ok){root.append(make('p','eco-module-alert','Diagnóstico indisponível. Nenhum status confirmado.'));return}
  const s=status[report.state]||status.pending;
  const hd=make('div','eco-module-result-heading');
  hd.append(make('span','eco-module-state '+s.css,s.label),make('time','eco-module-clock','Consultado '+fmtDate(report.checkedAt)));root.append(hd);
  root.append(make('p','eco-module-explainer',report.feature||'Sem descrição adicional.'));
  root.append(make('p','eco-module-contract',report.verification||'Teste ponta a ponta pendente.'));
  const heading=make('h3','eco-module-section','Verificações e evidências');root.append(heading);
  const list=make('div','eco-module-tests');
  for(const c of report.checks||[]){
   const s=checks[c.state]||{label:'Sem evidência',css:'unknown'};
   const article=make('article','eco-module-test');
   const header=make('div','eco-module-test-top');
   header.append(make('strong','',c.label||c.id),make('span','eco-module-check '+s.css,s.label));article.append(header);
   article.append(make('p','eco-module-evidence',c.evidence||'Evidência não disponível.'));
   const data=make('div','eco-module-meta');
   data.append(make('small','',c.source||'Fonte desconhecida'));
   if(Number.isFinite(c.httpStatus))data.append(make('small','','HTTP '+c.httpStatus));
   if(Number.isFinite(c.latencyMs))data.append(make('small','',c.latencyMs+' ms'));
   data.append(make('small','',fmtDate(c.lastAt||c.checkedAt)));
   article.append(data);list.append(article);
  }
  root.append(list);
  if(report.qa){
   root.append(make('h3','eco-module-section','QA funcional · operações reais'));
   root.append(make('p','eco-module-intro',report.qa.note));
   const results=make('div','eco-module-tests');
   for(const result of report.qa.results||[]){
    const card=make('article','eco-module-test');
    card.append(make('strong','',result.label),make('p','eco-module-evidence',(result.passed?'Cenário executado com sucesso':'Cenário falhou')+' · alcance: '+result.scope+' · '+fmtDate(result.finishedAt)));
    for(const step of result.steps||[])card.append(make('p','eco-module-evidence',(step.passed?'✓ ':'✕ ')+step.label+' · '+step.detail));
    card.append(make('small','','Evidência: '+result.id));results.append(card);
   }root.append(results);
   for(const scenario of report.qa.scenarios||[]){
    if(!scenario.executable){root.append(make('p','eco-module-next','QA de alteração é registrado ao salvar uma mudança desejada no formulário abaixo.'));continue}
    const b=make('button','dc-btn','Executar QA: '+scenario.label);b.type='button';
    const user=DC.currentUser;b.disabled=!(user?.role==='owner'||user?.permissions?.includes('*')||user?.permissions?.includes(scenario.permission));
    const message=make('p','eco-module-intro','Este cenário usa a fonte real e registra seu resultado.');message.setAttribute('role','status');
    b.addEventListener('click',async()=>{
     b.disabled=true;message.textContent='Executando operação real…';
     try{
      const response=await DC.api('/api/infra-scan?mode=ecosystem-qa-run',{method:'POST',body:{node:report.node,scenario:scenario.id},timeout:55000});
      if(!response.ok){message.textContent='QA não executado: '+(response.error||response.data?.erro||'HTTP '+response.status);return}
      const outcome=response.data;
      message.textContent=(outcome.report?.passed?'Cenário passou':'Cenário não passou')+' · '+(outcome.evidenceSaved?'evidência persistida: '+outcome.evidence.id:'SEM confirmação de persistência')+'. '+(outcome.report?.moduleApproved?'Auditoria homologada.':'As demais funções do módulo continuam pendentes.');
      for(const step of outcome.report?.steps||[])message.append(make('p','eco-module-evidence',(step.passed?'✓ ':'✕ ')+step.label+' · '+step.detail));
     }catch{message.textContent='A execução não foi confirmada. Reconsulte o histórico antes de repetir.'}
     finally{b.disabled=false}
    });root.append(b,message);
   }
   for(const requirement of report.qa.requirements||[]){root.append(make('p','eco-module-next',requirement.label+' · '+requirement.evidenceRequired));}
  }
  window.EcoModuleSettings?.render(root,report);
  root.append(make('h3','eco-module-section','Funções deste módulo'));
  const abilities=make('div','eco-module-abilities');
  for(const cap of report.capabilities||[]){
   const x=make('div','eco-module-ability');
   x.append(make('span','eco-module-cap-dot '+(cap.available?'enabled':'disabled'),'●'));
   const body=make('div','');
   body.append(make('strong','',cap.name),make('p','',cap.detail));
   x.append(body);abilities.append(x);
  }root.append(abilities);
  if(report.testAction?.id&&/^[a-zA-Z][a-zA-Z0-9]{0,59}$/.test(report.testAction.id)){
   const retest=make('section','eco-module-retest');
   const b=make('button','dc-btn','↻ '+(report.testAction.label||'Retestar endpoint'));
   b.type='button';const msg=make('p','eco-module-retest-evidence',
    'Esse teste executa GET no endpoint específico e tenta registrar a latência na auditoria técnica; não corrige a aplicação.');
   msg.setAttribute('role','status');
   b.addEventListener('click',async()=>{
    b.disabled=true;msg.textContent='Retestando fonte autorizada…';
    try{
     const response=await DC.api('/api/problemas',{method:'POST',body:{teste:report.testAction.id},timeout:20000});
     const data=response.data?.fonte;
     if(!response.ok||!data){msg.textContent='Reteste indisponível: '+(response.error||'HTTP '+response.status);return}
     const observed=data.testadoEm?fmtDate(data.testadoEm):'Sem horário retornado';
     const state=data.naoConfigurado?'Conector não configurado':data.ok?'API respondeu':'Falha no endpoint';
     msg.textContent=state+' · HTTP '+(data.status||'rede')+' · '+
      (Number.isFinite(data.ms)?data.ms+' ms':'latência indisponível')+
      ' · Histórico '+(data.gravado===true?'registrado':data.gravado===false?'NÃO persistido':'não confirmado')+
      ' · '+observed+'. Isso não comprova a função ponta a ponta.';
    }catch{msg.textContent='Reteste falhou. Nenhuma recuperação foi comprovada.'}
    finally{b.disabled=false}
   });
   retest.append(b,msg);root.append(retest);
  }
  root.append(make('h3','eco-module-section','Como finalizar a homologação'));
  root.append(make('p','eco-module-next',report.next||'Registrar evidência real de teste.'));
  const links=make('nav','eco-module-links');
  links.setAttribute('aria-label','Abrir controles do módulo');
  for(const item of report.links||[]){
   if(!/^[a-z][a-z0-9-]*\.html$/.test(item.href||''))continue;
   const a=make('a','dc-btn',item.label+' ↗');
   a.href=item.href;links.append(a);
  }root.append(links);
 }
 function open(id,title){
  if(!/^[a-z][a-z0-9-]{0,79}$/.test(id||''))return false;
  const html='<div class="eco-module-diagnostic">'+
   '<div class="eco-module-kicker">DEV CONSOLE · CENTRO DE DIAGNÓSTICO</div>'+
   '<p class="eco-module-intro">Funções e fontes específicas deste módulo. Alterações usam o contrato autorizado e são conferidas após salvar.</p>'+
   '<div class="eco-module-report" role="status">Consultando fontes autorizadas…</div></div>';
  const overlay=DC.openDrawer(title||id,html,{footer:
   '<button type="button" class="dc-btn primary" id="ecoModuleRefresh">Reconsultar evidências</button>'+
   '<button type="button" class="dc-btn" id="ecoModuleClose">Fechar</button>'});
  overlay.querySelector('.dc-drawer')?.classList.add('wide','eco-module-specific');
  let seq=0;
  const target=overlay.querySelector('.eco-module-report'),refresh=overlay.querySelector('#ecoModuleRefresh');
  async function run(){
   const n=++seq;refresh.disabled=true;target.textContent='Verificando o módulo '+(title||id)+'…';
   try{
    const r=await DC.api(api+encodeURIComponent(id),{timeout:23000});
    if(n!==seq||!target.isConnected)return;
    if(!r.ok){target.replaceChildren(make('p','eco-module-alert','Falha na consulta: '+(r.error||'HTTP '+r.status)+'. Nenhuma conexão confirmada.'));return}
    render(target,r.data);
    // Cor de uma consulta parcial nunca será verde "funcionando perfeitamente".
    window.ecoReportNodeEvidence?.(id,r.data);
   }catch{if(n===seq&&target.isConnected)target.textContent='A consulta falhou. Estado não confirmado.'}
   finally{if(n===seq)refresh.disabled=false}
  }
  refresh.addEventListener('click',run);
  overlay.querySelector('#ecoModuleClose')?.addEventListener('click',()=>overlay.querySelector('[data-close]')?.click());
  run();return true;
 }
 window.openEcosystemDiagnostics=open;
})();


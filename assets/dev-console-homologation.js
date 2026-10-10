/* Manual QA inspector: classify evidence, never automatically "fix" or trigger deploys. */
(()=>{'use strict';
 const button=document.querySelector('#homologateAll');
 if(!button||!window.DC)return;
 const label={observed:'Consulta confirmada',stale:'Dados desatualizados',not_configured:'Configuração pendente',
 unverified:'Não verificado',configured_unverified:'Chave cadastrada, sem teste',not_tested:'Teste específico pendente',excluded:'Fora do escopo',failed:'Falha específica comprovada'};
 const classOf=x=>x==='observed'?'ok':x==='failed'?'bad':x==='stale'?'warn':'unknown';
 const e=(tag,cl,value)=>{const d=document.createElement(tag);if(cl)d.className=cl;if(value!=null)d.textContent=value;return d};
 function render(out,report){
  out.replaceChildren();
  if(!report?.ok||!Array.isArray(report.items)){
   out.append(e('p','qa-error','O servidor não forneceu evidências suficientes. Nenhuma área foi homologada.'));return;
  }
  const info=e('p','qa-meta','Consulta: '+new Date(report.asOf).toLocaleString('pt-BR')+
   ' · '+report.durationMs+' ms · verificações técnicas: '+report.items.length+' (o mapa tem 66 nós; testes pendentes permanecem cinza)');
  out.append(info);
  const counts=e('div','qa-counts');
  for(const [state,title] of [['observed','Fontes respondendo'],['stale','Desatualizados'],['failed','Falhas verificadas'],
   ['notConfigured','Sem configuração'],['unverified','Sem prova'],['notTested','QA específico pendente']]){
   const div=e('div','qa-count');
   div.append(e('strong','',String(report.counts?.[state]||0)),e('small','',title));counts.append(div);
  }out.append(counts);
  const list=e('div','qa-matrix-items');
  for(const item of report.items){
   const d=e('article','qa-item');
   const header=e('div','qa-item-head');
   header.append(e('strong','',item.label),e('span','qa-tag '+classOf(item.status),label[item.status]||'Sem evidência'));
   d.append(header);
   d.append(e('p','qa-evidence',item.evidence||'Sem evidência retornada'));
   d.append(e('p','qa-next','PRÓXIMO PASSO · '+(item.next||'Conferir manualmente')));
   d.append(e('small','qa-provenance','Fonte: '+(item.source||'não informada')+' · '+(item.checkedAt?new Date(item.checkedAt).toLocaleString('pt-BR'):'Sem hora')));
   list.append(d);
  }out.append(list);
  out.append(e('p','qa-footnote',report.note||'Sinal confirmado não garante homologação ponta a ponta.'));
 }
 button.addEventListener('click',()=>{
  const html='<div class="qa-dashboard"><p class="qa-intro">A rotina consulta bancos, APIs e metadados já autorizados. Nenhum pagamento, token, login, deploy ou notificação é alterado.</p>'+
  '<div id="qaMatrixRoot" role="status">Consultando evidências atuais…</div></div>';
  const overlay=DC.openDrawer('Sra. Luck · Homologação dos módulos',html,{footer:
   '<button class="dc-btn primary" id="qaRefreshNow" type="button">Executar nova verificação</button>'});
  overlay.querySelector('.dc-drawer')?.classList.add('wide','qa-drawer');
  const root=overlay.querySelector('#qaMatrixRoot');
  async function verify(){
   root.textContent='Verificando módulos e fontes reais…';
   const r=await DC.api('/api/infra-scan?mode=qa-matrix',{timeout:30000});
   if(!root.isConnected)return;
   if(!r.ok){root.textContent='Falha na consulta: '+(r.error||'HTTP '+r.status)+'. Todos os itens ficam não verificados.';return}
   render(root,r.data);
   // Concilia resultados da homologação com os pontos específicos do SVG,
   // preservando a distinção: fonte respondeu != E2E do negócio aprovado.
   window.ecoUseMatrixReport?.(r.data);
  }
  overlay.querySelector('#qaRefreshNow')?.addEventListener('click',verify);
  verify();
 });
})();

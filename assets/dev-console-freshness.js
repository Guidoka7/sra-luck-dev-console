/* Observability panel: evidence freshness, distinct from service health.
   No mutation, no assertions of "healthy" based solely on historical rows. */
(()=>{
 'use strict';
 const page=document.querySelector('.dc-overview-workspace');
 if(!page||typeof DC==='undefined')return;
 const section=document.createElement('section');section.className='dc-v2-freshness';
 section.setAttribute('aria-label','Frescor das evidências técnicas');
 const head=document.createElement('div');head.className='dc-v2-freshness-head';
 head.innerHTML='<div><span>PROVA / OBSERVABILIDADE</span><h2>Atualidade dos dados</h2><p>Leituras persistidas no banco técnico. Não representam, por si só, disponibilidade em tempo real.</p></div>';
 const reload=document.createElement('button');reload.className='dc-btn';reload.type='button';reload.textContent='Consultar evidências';
 head.appendChild(reload);
 const grid=document.createElement('div');grid.className='dc-v2-freshness-grid';
 const stamp=document.createElement('p');stamp.className='dc-v2-freshness-stamp';stamp.textContent='Aguardando consulta ao histórico autenticado.';
 section.append(head,grid,stamp);
 const old=document.querySelector('.dc-overview-section-nav');
 if(old)old.before(section);else page.append(section);
 const labels={recent:'Leitura recente',stale:'Dados vencidos',missing:'Sem histórico',unavailable:'Consulta indisponível',historical:'Histórico eventual'};
 let loading=false;
 function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
 async function load(){
  if(loading)return;loading=true;reload.disabled=true;reload.textContent='Consultando…';
  try{
   const r=await DC.api('/api/infra-scan?mode=freshness',{timeout:15000});
   grid.replaceChildren();
   const rows=Array.isArray(r.data?.sources)?r.data.sources:[];
   if(!rows.length){
    grid.append(element('div','dc-v2-freshness-empty',
      r.status===403?'Sem permissão para consultar infraestrutura.':
      'Não foi possível verificar as leituras. O estado continua indeterminado.'));
    stamp.textContent='Nenhum estado confirmado. Verifique a sessão e a infraestrutura.';
    return;
   }
   for(const row of rows){
    const state=['recent','stale','missing','unavailable','historical'].includes(row.state)?row.state:'unavailable';
    const item=element('div','dc-v2-source '+state);
    const top=element('div','dc-v2-source-top');
    top.append(element('strong','',row.label||row.key),element('span','dc-v2-source-state',labels[state]));
    item.append(top);
    const date=row.lastAt?new Date(row.lastAt).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'Sem data comprovada';
    item.append(element('p','dc-v2-source-stamp','Última leitura: '+date));
    item.append(element('small','dc-v2-source-note',row.explanation||'Estado desconhecido'));
    grid.append(item);
   }
   const measured=r.data?.asOf?new Date(r.data.asOf).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'não confirmado';
   stamp.textContent='Consulta realizada: '+measured+' · A janela de frescor é uma referência operacional, não uma garantia de funcionamento.';
  }catch{grid.replaceChildren(element('p','','Consulta indisponível. Não há prova de funcionamento.'))}
  finally{loading=false;reload.disabled=false;reload.textContent='Consultar evidências'}
 }
 reload.addEventListener('click',load);
 load();
})();

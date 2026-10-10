/* Sra. Luck Dev Console V2 — regroup navigation, never remove operational routes.
 * Existing anchors, badge nodes, IDs, listeners and permissions remain attached.
 * Preserves CRM/OAuth/VAPID secrets and integration code unmodified. */
(()=>{'use strict';
 const nav=document.querySelector('.dc-side .dc-nav');
 if(!nav||nav.dataset.v2Ready)return;
 nav.dataset.v2Ready='1';document.body.classList.add('dc-v2');
 const spec=[
  {title:'CENTRO DE COMANDO',href:'visao-geral.html',ico:'layout-dashboard',label:'Centro de Comando',extra:['monitoramento.html']},
  {title:'OCORRÊNCIAS',href:'problemas.html',ico:'shield-alert',label:'Ocorrências',extra:['atividade.html','incidentes.html','pendencias.html','agentes.html','admin-atividade.html']},
  {title:'MAPA',href:'mapa-ecossistema.html',ico:'orbit',label:'Mapa do Ecossistema',extra:[]},
  {title:'CONEXÕES',href:'integracoes.html',ico:'workflow',label:'Integrações',extra:['conexoes.html','notificacoes.html']},
  {title:'APLICAÇÕES',href:'sistema.html',ico:'panels-top-left',label:'Aplicações e Fluxos',extra:['app-cliente.html','jornada-v46.html','financeiro.html','carrossel.html','clube-vantagens.html','configuracoes-sra.html','equipe-permissoes.html']},
  {title:'ENGENHARIA',href:'infraestrutura.html',ico:'server-cog',label:'Engenharia e Dados',extra:['engenharia.html','bi.html']},
  {title:'SEGURANÇA',href:'dev-acessos.html',ico:'shield-check',label:'Segurança e Auditoria',extra:['marketing-senha.html']}
 ];
 const labels={
  'visao-geral.html':'Visão Geral','problemas.html':'Central de Problemas','atividade.html':'Atividades',
  'incidentes.html':'Incidentes','pendencias.html':'Pendências de integração','agentes.html':'Agentes de IA',
  'admin-atividade.html':'Atividade administrativa','monitoramento.html':'Logs e monitoramento',
  'mapa-ecossistema.html':'Mapa do Ecossistema','integracoes.html':'Catálogo de integrações',
  'conexoes.html':'Conexões','notificacoes.html':'Web Push e notificações',
  'sistema.html':'Admin Sra. Luck','app-cliente.html':'App das clientes',
  'jornada-v46.html':'Jornada V46','financeiro.html':'Financeiro','carrossel.html':'Carrossel',
  'clube-vantagens.html':'Clube de Vantagens','configuracoes-sra.html':'Configurações do Admin',
  'equipe-permissoes.html':'Equipe e permissões','infraestrutura.html':'Infraestrutura',
  'engenharia.html':'Deploys e código','bi.html':'Power BI','dev-acessos.html':'Acessos Dev',
  'marketing-senha.html':'Senha da área Marketing'
 };
 const icons={'monitoramento.html':'activity','admin-atividade.html':'history','app-cliente.html':'smartphone',
  'marketing-senha.html':'lock-keyhole','equipe-permissoes.html':'users','financeiro.html':'wallet',
  'carrossel.html':'layers','clube-vantagens.html':'gift'};
 const original=new Map();
 nav.querySelectorAll('a[href]').forEach(a=>{const href=(a.getAttribute('href')||'').split('?')[0];if(!original.has(href))original.set(href,a)});
 const current=location.pathname.split('/').pop()||'visao-geral.html';
 const container=document.createDocumentFragment(), seen=new Set();
 function aLink(href,label,ico,isTop=false){
  let a=original.get(href);
  if(!a){
   a=document.createElement('a');a.href=href;
   // supplementary routes were in the Admin subnavigation; preserve originals there
   const i=document.createElement('i');i.setAttribute('data-lucide',ico||'arrow-up-right');a.appendChild(i);
   a.appendChild(document.createTextNode(label||labels[href]||href));
  }
  a.classList.toggle('active',href===current);
  a.classList.toggle('dc-v2-main-link',isTop);
  a.classList.toggle('dc-v2-sub-link',!isTop);
  if(isTop){const text=a.querySelector('i')?.nextSibling;
   if(text?.nodeType===Node.TEXT_NODE)text.textContent=label;
  }
  seen.add(href);return a;
 }
 for(const group of spec){
  const section=document.createElement('div');section.className='dc-v2-section';
  const heading=document.createElement('div');heading.className='dc-v2-category';heading.textContent=group.title;section.appendChild(heading);
  const main=aLink(group.href,group.label,group.ico,true);
  section.appendChild(main);
  if(group.extra.length){
   const details=document.createElement('details');details.className='dc-v2-submenu';
   const open=group.extra.includes(current)||group.href===current;
   details.open=open;
   const summary=document.createElement('summary');
   summary.textContent='Ferramentas e diagnósticos';
   details.appendChild(summary);
   const links=document.createElement('div');links.className='dc-v2-sub-links';
   const own=aLink(group.href,labels[group.href],group.ico,false);
   // Only one DOM link per href; group main already points to main route.
   group.extra.forEach(href=>links.appendChild(aLink(href,labels[href],icons[href],false)));
   details.appendChild(links);section.appendChild(details);
  }
  container.appendChild(section);
 }
 // Preserve any unexpected link from a previous integration, never discard.
 const extras=[...original.entries()].filter(([href])=>!seen.has(href));
 if(extras.length){
  const d=document.createElement('details');d.className='dc-v2-submenu dc-v2-legacy';
  if(extras.some(([h])=>h===current))d.open=true;
  const s=document.createElement('summary');s.textContent='Outras ferramentas existentes';d.appendChild(s);
  const links=document.createElement('div');links.className='dc-v2-sub-links';
  extras.forEach(([href,a])=>{a.classList.toggle('active',href===current);links.appendChild(a)});
  d.appendChild(links);container.appendChild(d);
 }
 nav.replaceChildren(container);window.lucide?.createIcons();
 // Indicators are the original elements, preserved by moving anchors.
 // Never calculate "healthy" from CSS badges or missing telemetry.
 const shell=document.querySelector('.dc-side .dc-env-foot');
 if(shell)shell.textContent='Diagnóstico com evidência · Sem alterar integrações ou credenciais.';
})();
/* Visual-only map connections. No probes, credentials or writes. */
(function(root){
 'use strict';
 const palette={ok:'#65e3bf',warn:'#edbd6b',bad:'#fc7081',unknown:'#7993a7'};
 const icons={cliente:'M7 2h10v20H7z M10 18h4',admin:'M3 3h8v8H3z M14 3h7v5h-7z M14 11h7v10h-7z M3 14h8v7H3z',financeiro:'M3 6h18v14H3z M3 10h18 M15 15h3',console:'M4 5h16v14H4z M7 9l3 3-3 3 M12 15h5',infra:'M3 3h18v7H3z M3 14h18v7H3z M6 7h1 M6 18h1',integracoes:'M8 2v5 M16 2v5 M5 7h14v5a7 7 0 01-14 0z M12 19v3',marketing:'M3 10h5l12-6v16L8 14H3z M8 14l2 7',notificacoes:'M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4', 'nav-pwa':'M4 4h16v13H4z M8 21h8 M12 17v4', 'nav-webpush':'M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4', 'nav-firebase':'M12 2l6 9-3 11-6-6-2-6z M8 10l4-8 2 11-5 9-4-6z',bi:'M4 20V10h4v10 M10 20V4h4v16 M16 20v-8h4v8',mobile:'M7 2h10v20H7z M10 18h4',seguranca:'M12 2l8 4v6c0 5-8 10-8 10S4 17 4 12V6z M8 12l3 3 5-6',roadmap:'M7 3h14v18H7z M3 7h2 M3 12h2 M3 17h2 M11 8h6 M11 13h6'};
 const logos={'infra-supabase':'supabase','infra-vercel':'vercel','infra-git':'github','dev-deploy':'vercel','int-rd':'rd_station','int-ca':'conta_azul','fin-ca':'conta_azul','int-gemini':'gemini','int-meta':'meta','int-google':'googlecalendar','mkt-roi':'meta','mob-android':'android','mob-ios':'apple','nav-android':'android','nav-ios':'apple','nav-mobile-mob-android':'android','nav-mobile-mob-ios':'apple'};
 // A connection covers the subtree, including collapsed modules. Unknown children
 // prevent an axis from claiming that everything works; only alerts propagate.
 function connection(id,nodes,health){
  const ids=[];function visit(key){ids.push(key);for(const child of nodes[key]?.children||[])visit(child.id)}visit(id);
  const bad=ids.filter(key=>health[key]?.key==='bad'),warn=ids.filter(key=>health[key]?.key==='warn');
  const key=bad.length?'bad':warn.length?'warn':ids.every(key=>health[key]?.key==='ok')?'ok':'unknown';
  return {key,tone:palette[key],target:bad[0]||warn[0]||id,affected:bad.length+warn.length,total:ids.length};
 }
 function svg(tag,attrs,parent){const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);parent?.appendChild(el);return el}
 function decorate(nodes,health,selected,implementation){
  document.querySelectorAll('#world .node:not(.root)').forEach(g=>{
   const id=g.getAttribute('data-node-id');if(g.querySelector('.eco-node-identity'))return;
   const identity=svg('g',{class:'eco-node-identity','pointer-events':'none','aria-hidden':'true'},g);
   svg('rect',{x:-106,y:-16,width:30,height:30,rx:8,fill:'#eaf6ff',opacity:'.95'},identity);
   const logo=logos[id];
   if(logo){const img=svg('image',{x:-101,y:-11,width:20,height:20,href:'assets/logos/'+logo+'.svg'},identity);img.addEventListener('error',()=>{img.remove();svg('text',{x:-91,y:4,'text-anchor':'middle',fill:'#102434','font-size':11},identity).textContent=nodes[id].title.slice(0,2).toUpperCase()})}
   else {let axis=id;while(!icons[axis]){const parent=Object.values(nodes).find(n=>(n.children||[]).some(c=>c.id===axis));if(!parent)break;axis=parent.id}svg('path',{d:icons[axis]||icons.admin,transform:'translate(-101 -11) scale(.83)',fill:'none',stroke:'#244759','stroke-width':1.5,'stroke-linecap':'round','stroke-linejoin':'round'},identity)}
   const marker=g.querySelector('circle:not([stroke])');if(marker){marker.setAttribute('cx',-110);marker.setAttribute('cy',-19);marker.setAttribute('r',3.8)}
   g.querySelectorAll('.node-name,.secondary').forEach(t=>{if(Number(t.getAttribute('x'))<0)t.setAttribute('x',-68)});
   const name=g.querySelector('.node-name');if(name)name.textContent=nodes[id].title.length>23?nodes[id].title.slice(0,22)+'…':nodes[id].title;
  });
  document.querySelectorAll('#world .edges path[data-target]').forEach(path=>{
   const id=path.getAttribute('data-target'),h=connection(id,nodes,health);
   path.setAttribute('stroke',h.tone);path.setAttribute('opacity',h.key==='unknown'?'.4':'.88');path.dataset.health=h.key;
   let group=path.parentNode;
   if(!group.classList.contains('eco-link')){
    group=svg('g',{class:'eco-link',role:'button',tabindex:'0','data-link-target':id});path.replaceWith(group);group.appendChild(path);
    svg('path',{class:'eco-link-flow',fill:'none','pointer-events':'none'},group);
    svg('path',{class:'eco-link-hit',fill:'none',stroke:'transparent','stroke-width':18,'pointer-events':'stroke'},group);
    svg('title',{},group);
    const activate=e=>{e.stopPropagation();const target=group.dataset.diagnosticTarget;root.ecoFocusConnection?.(target);root.openEcosystemNode?.(target)};
    group.addEventListener('click',activate);group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(e)}});
   }
   group.dataset.health=h.key;group.dataset.implementation=implementation?.(id)?.state||'normal';group.dataset.diagnosticTarget=h.target;group.classList.toggle('selected',id===selected||h.target===selected);
   const labels={ok:'Conexão técnica validada',warn:'Atenção',bad:'Falha',unknown:'Sem evidência completa'};
   const label=(nodes[id]?.title||id)+' — '+labels[h.key]+(h.affected?' · '+h.affected+' módulo(s) em alerta':'')+' · Abrir diagnóstico';
   group.setAttribute('aria-label',label);group.querySelector('title').textContent=label;
   for(const overlay of group.querySelectorAll('.eco-link-flow,.eco-link-hit'))overlay.setAttribute('d',path.getAttribute('d'));
   group.querySelector('.eco-link-flow').setAttribute('stroke',h.tone);
  });
 }
 const api={connection,decorate,logos};root.EcoConnections=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);

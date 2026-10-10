/* Motion.dev-inspired cinematic microinteractions implemented with native WAAPI.
   Local-only, CSP compatible; animations must not affect event handlers/state. */
(()=>{
 'use strict';
 let entered=false,animations=[];
 const enabled=()=>typeof Element!=='undefined'&&typeof Element.prototype.animate==='function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function ease(node,delay=0,duration=280,y=9){
  if(!node||!enabled())return;
  const a=node.animate([{opacity:.68,transform:'translateY('+y+'px)'},{opacity:1,transform:'translateY(0)'}],
   {duration,delay,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
  a.onfinish=()=>{try{a.cancel()}catch{}};
  animations.push(a);
 }
 function onRender(){
  if(!enabled())return;
  if(!entered){
   entered=true;
   ease(document.querySelector('.dc-at-cinematic-hero'),0,420,12);
   document.querySelectorAll('#atCards > .dc-at-card').forEach((node,i)=>ease(node,90+i*45,330));
   ease(document.querySelector('.dc-at-command'),190,320);
  }
  // Feed refresh animates only new first rows, not every item or entire columns.
  for(const id of ['atProblemas','atSucessos']){
   const box=document.getElementById(id);
   const first=box?.querySelector('.dc-at-item');
   if(first && !first.dataset.atSeen){first.dataset.atSeen='true';ease(first,0,240,5)}
  }
 }
 window.DCActivityMotion={onRender};
})();

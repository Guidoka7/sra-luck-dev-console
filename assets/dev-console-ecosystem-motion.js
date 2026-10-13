/* Motion.dev-style microinteractions for native SVG nodes.
 * WAAPI engine is local, same-origin and CSP compatible: no CDN/dependency.
 * Only the presentation animates, never connectivity/status or business state.
 * Reduced motion and rapid reopening are honored.
 */
(()=>{
 'use strict';
 const animations=[];
 const motionAllowed=()=>typeof Element!=='undefined'&&
  typeof Element.prototype.animate==='function'&&
  !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
 function cancel(){
  for(const a of animations.splice(0)){try{a.cancel()}catch{}}
 }
 function run(element,keyframes,options){
  try{
   const a=element.animate(keyframes,options);
   animations.push(a);
   a.onfinish=()=>{try{a.cancel()}catch{}};
  }catch{}
 }
 function reveal(parentId,opened){
  cancel();
  if(!opened||!motionAllowed())return;
  const node=byId[parentId];
  if(!node?.children?.length)return;
  const children=node.children.slice(0,12);
  children.forEach((child,i)=>{
   const nodeEl=[...document.querySelectorAll('#world .node[data-node-id]')]
    .find(x=>x.getAttribute('data-node-id')===child.id);
   if(nodeEl)run(nodeEl,
    [{opacity:.08,filter:'blur(3px)'},{opacity:1,filter:'blur(0px)'}],
    {duration:Math.min(400,260+i*15),delay:i*34,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});
   const path=[...document.querySelectorAll('#world .edges path[data-target]')]
    .find(x=>x.getAttribute('data-target')===child.id);
   if(path)run(path,[{opacity:0},{opacity:.88}],
    {duration:300,delay:i*30,easing:'ease-out'});
  });
 }
 window.EcoTreeMotion={reveal,cancel};
})();

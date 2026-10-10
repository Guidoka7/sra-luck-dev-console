/* Integrações — microinterações com Web Animations API, seguindo as
   recomendações de Motion.dev: opacity/transform, stagger discreto e redução de movimento.
   Implementação local: não exige CDN nem alteração da CSP de segurança. */
(() => {
  'use strict';
  const canAnimate = () => typeof Element !== 'undefined' &&
    typeof Element.prototype.animate === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = [];
  function cancelActive() {
    active.forEach(a => { try { a.cancel(); } catch {} });
    active = [];
  }
  function animateContainer(container) {
    if (!container || !canAnimate()) return;
    cancelActive();
    const cards = container.id === 'inServices' || container.id === 'inCustomList'
      ? [...container.querySelectorAll(':scope > .dc-int-card')].slice(0, 12)
      : [];
    if (cards.length) {
      for (const [idx, card] of cards.entries()) {
        const a = card.animate(
          [{opacity:.65,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],
          {duration:260,delay:Math.min(idx,8)*24,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'}
        );
        a.onfinish=()=>{a.cancel();}; active.push(a);
      }
      return;
    }
    if (container.classList?.contains('dc-int-main-panel')) {
      const a = container.animate(
        [{opacity:.72,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:190,easing:'cubic-bezier(.2,.8,.2,1)'}
      );
      active.push(a);
    }
  }
  window.dcIntegrationsAnimate=animateContainer;
})();

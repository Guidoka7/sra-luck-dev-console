/* Sra. Luck — Overview Motion.
   Animações locais de opacity/transform seguindo princípios Motion.dev.
   Nenhum script externo: mantém CSP restrita. Não altera qualquer regra de negócio. */
(() => {
  'use strict';
  let animations = [];
  let initialRevealDone = false;
  const canAnimate = () => typeof Element !== 'undefined'
    && typeof Element.prototype.animate === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stop() {
    animations.forEach((a) => { try { a.cancel(); } catch {} });
    animations = [];
  }
  function reveal(node, delay = 0, duration = 280) {
    if (!node || !canAnimate()) return;
    const a = node.animate(
      [{ opacity: .7, transform: 'translateY(7px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration, delay, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'both' }
    );
    a.onfinish = () => { try { a.cancel(); } catch {} };
    animations.push(a);
  }
  // Executar apenas após render completo; não recolher estado de forms ou listeners.
  function onRender() {
    if (!canAnimate() || initialRevealDone) return;
    initialRevealDone = true;
    stop();
    reveal(document.getElementById('ovHero'), 0, 260);
    const containers = ['components', 'flows'];
    for (const id of containers) {
      const box = document.getElementById(id);
      if (!box) continue;
      const items = [...box.querySelectorAll('button.dc-ov-comp, button.dc-ov-flow')].slice(0, 9);
      items.forEach((node, i) => reveal(node, Math.min(i, 7) * 24, 270));
    }
  }
  function onHistoryRange() {
    if (!canAnimate()) return;
    [...document.querySelectorAll('#charts .dc-ov-chart')].slice(0, 3)
      .forEach((item, i) => reveal(item, i * 38, 240));
  }
  window.DCOverviewMotion = { onRender, onHistoryRange };
})();

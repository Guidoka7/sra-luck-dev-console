'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const page = fs.readFileSync(path.join(root,'visao-geral.html'),'utf8');
const js = fs.readFileSync(path.join(root,'assets/dev-console-overview.js'),'utf8');
const css = fs.readFileSync(path.join(root,'assets/dev-console.css'),'utf8');
const motion = fs.readFileSync(path.join(root,'assets/dev-console-overview-motion.js'),'utf8');

test('overview preserves every original data anchor and critical action', () => {
 const ids = ['dcBanner','dcTopStatus','dcNow','ovHero','ovDot','ovTitle','ovSub','ovCounts',
 'lastRefresh','refreshBtn','scanBtn','ovNext','components','incidents','flows','sync','changes',
 'histRange','charts','histNote','histSub'];
 for (const id of ids) assert.match(page,new RegExp('id="'+id+'"'),'missing '+id);
 for (const fn of ['renderHero','renderComponentes','renderIncidentes','renderFluxos','renderMudancas',
 'renderHistorico','drawerIncidente','drawerComponente','drawerFluxo','atualizar','varredura']) {
  assert.ok(js.includes(fn),'missing '+fn);
 }
 assert.match(js,/DC\.api\('\/api\/infra-scan'/);
});
test('section order prioritizes actions, alerts, health then flows, changes and history',() => {
 const ordered=['id="ovHero"','id="ovNext"','id="overview-alerts"','id="overview-components"',
 'id="overview-flows"','id="overview-changes"','id="overview-history"'];
 let prev=-1;
 for(const k of ordered){const at=page.indexOf(k);assert.ok(at>prev,'wrong order: '+k);prev=at;}
});
test('existing history range selector and interaction still operate',() => {
 for(const h of ['24','168','720']) assert.match(page,new RegExp('data-h="'+h+'"'));
 assert.match(js,/querySelectorAll\('button'\)/);
 assert.match(js,/renderHistorico\(\)/);
 assert.match(js,/aria-pressed/);
});
test('premium style is scoped, responsive, and respects reduced motion',() => {
 assert.match(css,/\.dc-overview-workspace/);
 assert.match(css,/\.dc-overview-operational-grid/);
 assert.match(css,/\.dc-overview-engineering-grid/);
 assert.match(css,/@media\(max-width:450px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(motion,/prefers-reduced-motion: reduce/);
 assert.match(motion,/Element\.prototype\.animate/);
 assert.match(page,/dev-console-overview-motion\.js\?v=1/);
 assert.match(page,/dev-console\.css\?v=6/);
 assert.ok(!page.includes('cdn.jsdelivr.net'));
});

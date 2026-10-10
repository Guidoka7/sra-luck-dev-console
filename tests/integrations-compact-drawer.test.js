'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const integration = fs.readFileSync(path.join(root, 'assets/dev-console-integracoes.js'), 'utf8');
const editor = fs.readFileSync(path.join(root, 'assets/dev-console-integracoes-editor.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'assets/dev-console.css'), 'utf8');
const page = fs.readFileSync(path.join(root, 'integracoes.html'), 'utf8');

test('drawers preserve every original tab and group navigation without removing mounted panels', () => {
  for (const key of ['visao', 'funcoes', 'dados', 'sync', 'webhooks', 'historico', 'regras']) {
    assert.match(integration, new RegExp("'"+key+"'"));
  }
  for (const key of ['central', 'operacao', 'origens', 'importacoes']) {
    assert.match(integration, new RegExp("'"+key+"'"));
  }
  for (const marker of ['dc-int-drawer-nav','dc-int-tab-panel','role="tabpanel"','data-painel','data-aba','aria-controls','aria-selected']) {
    assert.ok(integration.includes(marker), 'missing drawer marker: ' + marker);
  }
  assert.match(integration, /montarDrawer\(abas, ativa, id\)/);
  assert.match(integration, /carregarExtra\(chave\)/);
  assert.match(integration, /preencherFormularios\(ov, i\)/);
});

test('all integration credential actions stay wired and secrets are not rendered in plaintext', () => {
  for (const action of ['saveCredential', 'removeCredential', 'toggleProvider','configureRdWebhooks', 'oauthProvider', 'generateVapid', 'importVapid', 'testVapid']) {
    assert.ok(editor.includes(action), 'missing action: ' + action);
  }
  assert.match(editor, /dc-int-secret/);
  assert.match(editor, /autocomplete="off"/);
  assert.match(editor, /type="\$\{type\}"/);
  assert.match(editor, /Digite somente para substituir/);
});

test('drawer styling is isolated, responsive and respects reduced motion', () => {
  assert.match(css, /\.dc-integration-drawer/);
  assert.match(css, /\.dc-int-drawer-layout/);
  assert.match(css, /\.dc-gemini-drawer/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /@media\(max-width:780px\)/);
  assert.ok(!page.includes('cdn.jsdelivr.net'), 'cannot add an external script: CSP requires same-origin assets');
});

test('integration page preserves existing JS entrypoints and cache busting', () => {
  assert.match(page, /dev-console-integracoes\.js\?v=12/);
  assert.match(page, /dev-console-integracoes-editor\.js\?v=2/);
  assert.match(page, /dev-console\.css\?v=3/);
  assert.match(page, /function renderGeminiDrawer\(/);
  assert.match(page, /dc-gemini-drawer/);
});

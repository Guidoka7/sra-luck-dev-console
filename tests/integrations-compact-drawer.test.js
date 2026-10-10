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
  assert.match(page, /dev-console-integracoes\.js\?v=13/);
  assert.match(page, /dev-console-integracoes-editor\.js\?v=3/);
  assert.match(page, /dev-console\.css\?v=4/);
  assert.match(page, /function renderGeminiDrawer\(/);
  assert.match(page, /dc-gemini-drawer/);
});

test('all catalogued integrations share the same compact navigation and provider overview', () => {
  assert.match(editor, /const catalogado = Boolean\(DCIntegracoes\.integracao\(id\)\)/);
  assert.match(editor, /dc-int-universal-hero/);
  assert.match(editor, /DCIntegracoes\.abrir\(id,/);
  assert.match(editor, /DCIntegracoes\.abrirLivre\(id, x\.nome,/);
  assert.match(integration, /function abrirLivre\(/);
  assert.match(integration, /\['CONFIGURAÇÃO', \['visao', 'credenciais', 'funcoes', 'dados'\]\]/);
  assert.match(integration, /\['OPERAÇÃO', \['mensagem',/);
  assert.match(integration, /function montarDrawer\(/);
});

test('non-CRM providers have compact vault, grouped fields and preconditions', () => {
  assert.match(editor, /dc-int-provider-stack/);
  assert.match(editor, /dc-int-prereqs/);
  assert.match(editor, /dc-int-provider-vault/);
  assert.match(editor, /opcionais\.map\(\(campo\) => credencialHtml\(campo\)\)/);
  assert.match(editor, /obrigatorias\.map\(\(campo\) => credencialHtml\(campo\)\)/);
  assert.match(editor, /toggleProvider\('\$\{id\}',this\.checked,this\)/);
  assert.match(editor, /dc-int-vapid-stack/);
  for (const action of ['generateVapid','testVapid','importVapid']) {
    assert.match(editor, new RegExp('DCIntegrationEditor\\.'+action+'\\(this\\)'));
  }
});

test('Gemini preserves publishing workflow with separate history tab', () => {
  assert.match(page, /DCIntegracoes\.abrirLivre\('gemini-mensagem'/);
  assert.match(page, /\['mensagem','Mensagem do dia',geminiDrawerBody\(\)\]/);
  assert.match(page, /\['historico','Histórico',geminiHistoryBody\(\)\]/);
  for(const action of ['geminiPrepare','geminiAnother','geminiPublish','geminiAsk']) {
    assert.match(page, new RegExp(action+'\\(this\\)|'+action+'\\(\\)'));
  }
});

test('integration workbench keeps all original functional mounting points', () => {
  for (const id of ['inLive','inCred','inAttention','inCustom','inCustomSub','inServices','inCustomList','inHistory','inGroups','inSearch','inTabs','refreshBtn','customCheck','customNew']) {
    assert.match(page,new RegExp('id="'+id+'"'));
  }
  assert.match(page,/dc-int-workbench/);
  assert.match(page,/dc-int-page-heading/);
  assert.match(page,/dc-int-metrics/);
  assert.match(page,/data-tab="services"/);
  assert.match(page,/data-tab="custom"/);
  assert.match(page,/data-tab="history"/);
});
test('operational filters and layout switches are accessible and keep old provider actions', () => {
  assert.match(page, /function renderServices\(/);
  assert.match(page, /function setHealth\(/);
  assert.match(page, /function setLayout\(/);
  assert.match(page, /function resetIntegrationFilters\(/);
  assert.match(page, /data-health="attention"/);
  assert.match(page, /data-layout="list"/);
  for (const action of ["testProvider(","oauthRd(","openProvider(","customAct(","customEdit(","customDelete("]) {
    assert.ok(page.includes(action), "missing action " + action);
  }
});
test('page animations are local, progressive and respect reduced motion', () => {
  const motion=fs.readFileSync(path.join(root, 'assets/dev-console-integracoes-motion.js'),'utf8');
  assert.match(page, /dev-console-integracoes-motion\.js\?v=1/);
  assert.match(motion, /prefers-reduced-motion: reduce/);
  assert.match(motion, /Element\.prototype\.animate/);
  assert.match(motion, /window\.dcIntegrationsAnimate/);
  assert.ok(!page.includes('https://cdn.'), 'CSP must continue to block external scripts');
});

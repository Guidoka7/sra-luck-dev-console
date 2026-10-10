const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'api', 'infra-scan.js'), 'utf8');
const marker = 'INTERNAL_EXCEPTION_MARKER_NOT_FOR_BROWSER';

function handlerWith(overrides = {}) {
  const requestError = () => { throw new Error(marker); };
  const deps = {
    crypto: require('node:crypto'),
    './_lib/http': {
      json(res, status, payload) { res.statusCode = status; res.body = JSON.parse(JSON.stringify(payload)); },
      body: async (req) => req.payload || {},
      methodNotAllowed: () => { throw Error('Unexpected method'); },
      requestId: () => 'synthetic-request',
      sameOrigin: () => true,
    },
    './_lib/rbac': { requireSession: async () => ({ id: 'qa-admin' }), hasPermission: () => true },
    './_lib/supabase': { rest: async () => [], audit: async () => {} },
    './_lib/problems': {
      detect: async () => ({ resumo: { total: 0 }, fontes: [] }),
      applyAction: requestError, autoResolve: requestError,
      persistIncidents: async () => [], persistProbes: async () => [],
      testarFonte: requestError, historicoIncidente: requestError,
    },
    './_lib/custom-apis': {},
    './_lib/agents': { briefing: requestError, analisarComIA: requestError },
    './_lib/incidents': { listar: requestError, atualizar: requestError },
    './_lib/infra': {
      getInfraOverview: requestError,
      fetchCloudflareWorker: async () => ({}), fetchDevSupabaseMetrics: async () => ({}),
      fetchSupabaseMetrics: async () => ({}), fetchSupabaseLogs: async () => ({}),
      fetchVercel: async () => ({}), runtimeMetrics: () => ({}),
    },
    './_lib/secrets': {
      getSecret: async () => null, saveSecret: requestError,
      removeSecret: requestError, catalogStatus: async () => [],
    },
  };
  for (const [name, patch] of Object.entries(overrides)) deps[name] = { ...deps[name], ...patch };
  const module = { exports: {} };
  const context = {
    module, exports: module.exports, require: (name) => {
      if (!Object.hasOwn(deps, name)) throw Error('Unexpected dependency ' + name);
      return deps[name];
    },
    Buffer, process, URL, Date, console,
  };
  vm.runInNewContext(source, context, { filename: 'api/infra-scan.js' });
  return module.exports;
}

async function invoke(handler, method, mode, payload) {
  const res = { statusCode: null, body: null, setHeader() {} };
  await handler({ method, query: { mode }, headers: {}, payload }, res);
  return res;
}

function assertGeneric(res, status, code) {
  assert.equal(res.statusCode, status);
  assert.equal(res.body.codigo, code);
  assert.doesNotMatch(JSON.stringify(res.body), /INTERNAL_EXCEPTION_MARKER_NOT_FOR_BROWSER/);
}

test('infra-scan não retorna message bruto em falhas de dependências', () => {
  assert.doesNotMatch(source, /\be\?\.message\b/);
});

test('lista de incidentes mantém HTTP/código sem expor exceção', async () => {
  const res = await invoke(handlerWith(), 'GET', 'incidents');
  assertGeneric(res, 503, 'INCIDENTS_UNAVAILABLE');
  assert.equal(res.body.detalhe, null);
});

test('salvar segredo mantém status sem ecoar detalhes técnicos', async () => {
  const handler = handlerWith({
    './_lib/secrets': { saveSecret: async () => { throw Object.assign(new Error(marker), { status: 422 }); } },
  });
  const res = await invoke(handler, 'POST', 'connections-secrets', { key: 'example', action: 'save', value: 'synthetic' });
  assertGeneric(res, 422, 'DEV_VAULT_WRITE_FAILED');
  assert.equal(res.body.erro, 'Não foi possível salvar a credencial técnica.');
});

test('falha no Guardian não expõe a mensagem do provedor', async () => {
  const res = await invoke(handlerWith(), 'POST', 'scan');
  assertGeneric(res, 500, 'INFRA_SCAN_FAILED');
  assert.equal(res.body.detalhe, null);
});

test('falha parcial da Central de Problemas fica genérica sem interromper scan', async () => {
  const handler = handlerWith({
    './_lib/infra': {
      getInfraOverview: async () => ({
        generatedAt: new Date().toISOString(), signals: [],
        providers: {
          supabase: { configured: false }, devSupabase: { configured: false },
          cloudflare: { configured: false }, vercel: { configured: false },
          storage: { configured: false }, backups: { configured: false },
          runtime: { metrics: {} }, guardian: { status: 'healthy' },
        },
      }),
    },
    './_lib/problems': { detect: async () => { throw new Error(marker); } },
  });
  const res = await invoke(handler, 'POST', 'scan');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.problems.erro, 'Falha na Central de Problemas.');
  assert.doesNotMatch(JSON.stringify(res.body), /INTERNAL_EXCEPTION_MARKER_NOT_FOR_BROWSER/);
});

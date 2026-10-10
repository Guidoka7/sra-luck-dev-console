'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'api/_lib/infra.js'), 'utf8');

function loadInfra(fakeFetch) {
 const module = { exports: {} };
 const context = {
   module, exports: module.exports,
   require: name => {
     if (name === './supabase') return { rest: async () => [] };
     if (name === './secrets') return { getSecret: async () => 'synthetic-ref' };
     if (name === './sra-config') return { sraConnection: async () => ({ configured: false }), baseProblem: () => null };
     throw Error('Unexpected dependency');
   },
   fetch: fakeFetch, setTimeout, clearTimeout, AbortController, Date, URL, Buffer, process, console,
 };
 vm.runInNewContext(source, context, { filename: 'api/_lib/infra.js' });
 return module.exports;
}

test('Metrics HTTP failure is observability degraded, not PostgreSQL down', async () => {
 const infra = loadInfra(async () => ({ ok: false, status: 403, text: async () => '' }));
 const r = await infra.fetchSupabaseMetrics();
 assert.equal(r.status, 'degraded');
 assert.equal(r.ok, false);
 assert.equal(r.httpStatus, 403);
});

test('Metrics request error is generic and does not expose provider exception', async () => {
 const infra = loadInfra(async () => { throw Error('INTERNAL_PROVIDER_MARKER'); });
 const r = await infra.fetchSupabaseMetrics();
 assert.equal(r.status, 'degraded');
 assert.doesNotMatch(r.message, /INTERNAL_PROVIDER_MARKER/);
});

test('Telemetry failure is warning, not a false critical database outage', () => {
 const infra = loadInfra(async () => ({}));
 const signals = infra.buildSignals({
   supabase: { configured: true, ok: false, status: 'degraded' },
   devSupabase: { configured: false }, cloudflare: { configured: false }, storage: { configured: false },
 });
 const signal = signals.find(x => x.source === 'supabase' && x.key === 'telemetry_unavailable');
 assert.equal(signal.state, 'warning');
 assert.equal(signal.value, 1);
 assert.equal(signals.some(x => x.source === 'supabase' && x.key === 'provider_unavailable'), false);
});

test('Dev Supabase SQL probe failure remains a critical database outage', () => {
 const infra = loadInfra(async () => ({}));
 const signals = infra.buildSignals({
   supabase: { configured: false },
   devSupabase: { configured: true, status: 'down', ok: false, database: { ok: false } },
   cloudflare: { configured: false }, storage: { configured: false },
 });
 assert.equal(signals.find(x => x.source === 'dev_supabase' && x.key === 'provider_unavailable').state, 'critical');
});

test('Dev Supabase SQL healthy but metrics absent creates only a telemetry warning', () => {
 const infra = loadInfra(async () => ({}));
 const signals = infra.buildSignals({
   supabase: { configured: false },
   devSupabase: { configured: true, status: 'degraded', ok: false, metricsConfigured: true, database: { ok: true }, metrics: null },
   cloudflare: { configured: false }, storage: { configured: false },
 });
 assert.equal(signals.find(x => x.source === 'dev_supabase' && x.key === 'provider_unavailable').state, 'healthy');
 assert.equal(signals.find(x => x.source === 'dev_supabase' && x.key === 'telemetry_unavailable').state, 'warning');
});

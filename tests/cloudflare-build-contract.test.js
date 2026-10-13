'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const pkg=require('../package.json');
const read=p=>fs.readFileSync(p,'utf8');

test('Cloudflare executa build explicito para dist e nao muda o build da Vercel',()=>{
 assert.equal(pkg.scripts['build:cloudflare'],'node scripts/build-static.mjs');
 assert.equal(pkg.scripts['check:cloudflare'],'npm run build:cloudflare && node scripts/verify-static.mjs');
 assert.equal(pkg.scripts['deploy:cloudflare'],'npm run check:cloudflare && npx wrangler deploy');
 assert.equal(pkg.scripts.build,undefined,'npm run build generico mudaria a deteccao Vercel');
 const config=read('wrangler.jsonc');
 assert.match(config,/"directory"\s*:\s*"\.\/dist"/);
 const vercel=JSON.parse(read('vercel.json'));
 assert.ok(vercel.functions?.['api/infra-scan.js']);
 const isolatedQa=vercel.buildCommand?.includes('check:cloudflare')===true;
 assert.ok(vercel.outputDirectory===undefined ||
   (isolatedQa&&vercel.outputDirectory==='dist'),
  'Preview QA publica dist estatico; projeto Vercel normal preserva Functions.');
});
test('verificador impede incluir scripts, API, credenciais, testes ou migrations nos assets',()=>{
 const code=read('scripts/verify-static.mjs');
 for(const path of ['api','supabase','scripts','tests','docs','node_modules'])
  assert.ok(code.includes(path),'Faltou proibir '+path);
 assert.match(code,/Arquivo fora da lista estática/);
 assert.match(code,/Cloudflare static: OK/);
 assert.match(code,/wrangler\.jsonc/);
 assert.match(code,/publishedHtml\.length!==root\.length/);
});
test('Cloudflare não é homologacao E2E do Dev Console',()=>{
 const builder=read('scripts/build-static.mjs');
 assert.match(builder,/as Functions não existem neste Worker/i);
 assert.ok(!builder.includes('fs.cpSync(path.join(root, \'api\')'));
 assert.match(read('scripts/verify-static.mjs'),/Sem APIs Vercel neste Worker/);
});

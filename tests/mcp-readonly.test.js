'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {authentication,summarizeAudit,summarizeHistory,summarizeMonitoring,readonlyTool,handler}=require('../api/_lib/mcp-readonly');

test('fail-closed: absent MCP token cannot expose tools',()=>{
 const old=process.env.SRA_MCP_READ_TOKEN;
 delete process.env.SRA_MCP_READ_TOKEN;
 try{assert.deepEqual(authentication({headers:{}}),{status:503,code:'MCP_NOT_CONFIGURED'});}
 finally{if(old===undefined)delete process.env.SRA_MCP_READ_TOKEN;else process.env.SRA_MCP_READ_TOKEN=old;}
});
test('rejects wrong and missing credentials',()=>{
 const old=process.env.SRA_MCP_READ_TOKEN;
 process.env.SRA_MCP_READ_TOKEN='a'.repeat(64);
 try{
  assert.equal(authentication({headers:{}}).status,401);
  assert.equal(authentication({headers:{authorization:'Bearer '+'b'.repeat(64)}}).status,401);
  assert.equal(authentication({headers:{authorization:'Bearer '+'a'.repeat(64)}}),null);
 }finally{if(old===undefined)delete process.env.SRA_MCP_READ_TOKEN;else process.env.SRA_MCP_READ_TOKEN=old;}
});
test('sanitizes audit to aggregates and disallows unknown fields and PII',()=>{
 const a=summarizeAudit({
   status:'ok', problemas:['PASSADA_INCOMPLETA','email:secret@example.com'],
   leitura:{funis_selecionados:15,negocios_lidos:27,telefone:'11999999999',passada_concluida:true},
   paridade:{comprovada:true,ausentes:2,telefone:'11999999999'},cliente:{cpf:'12345678901'}
 });
 const data=JSON.stringify(a);
 assert.equal(a.paridade.comprovada,false);
 assert.equal(a.leitura.funis_selecionados,15);
 assert.equal(a.problemas.length,1);
 assert.ok(!data.includes('secret@example.com'));
 assert.ok(!data.includes('11999999999'));
 assert.ok(!data.includes('12345678901'));
});
test('history returns fixed fields without free-form backend details',()=>{
 const output=summarizeHistory({rows:[{id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',status:'ok',
   started_at:'2026-10-16T11:15:00Z',details:{problemas:['SEM_EXECUCOES'],
   leitura:{negocios_lidos:5},password:'SECRET',nome:'CLIENTE'}}]});
 assert.equal(output.execucoes.length,1);
 assert.ok(!JSON.stringify(output).includes('SECRET'));
 assert.ok(!JSON.stringify(output).includes('CLIENTE'));
 assert.equal(output.reconciliacao_por_id,'NAO_COMPROVADA');
});
test('monitoring does not return summaries, free text or unknown providers',()=>{
 const result=summarizeMonitoring([
  {source:'guardian',status:'warning',observed_at:'2026-10-16T12:00:00Z',summary:{token:'SUPER_SECRET'}},
  {source:'guardian',status:'healthy',observed_at:'2026-10-16T11:00:00Z'},
  {source:'rogue',status:'healthy',observed_at:'2026-10-16T11:00:00Z'}
 ]);
 assert.equal(result.fontes.length,1);
 assert.equal(result.fontes[0].estado,'warning');
 assert.ok(!JSON.stringify(result).includes('SUPER_SECRET'));
});
test('remote failure has no stack trace or data in MCP result',async()=>{
 const result=await readonlyTool(()=>{throw new Error('token=super_secret');})();
 assert.equal(result.isError,true);
 assert.ok(!JSON.stringify(result).includes('super_secret'));
});
test('MCP rejects requests without auth before initializing protocol',async()=>{
 const old=process.env.SRA_MCP_READ_TOKEN;
 process.env.SRA_MCP_READ_TOKEN='b'.repeat(64);
 try{
  const headers={};const out={statusCode:0,setHeader(k,v){headers[k.toLowerCase()]=v;},end(v){this.payload=JSON.parse(String(v));}};
  await handler({method:'POST',headers:{'content-type':'application/json'},body:{jsonrpc:'2.0',method:'tools/list',id:1}},out);
  assert.equal(out.statusCode,401);
  assert.equal(out.payload.codigo,'MCP_UNAUTHORIZED');
 }finally{if(old===undefined)delete process.env.SRA_MCP_READ_TOKEN;else process.env.SRA_MCP_READ_TOKEN=old;}
});

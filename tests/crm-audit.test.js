const test=require('node:test');
const assert=require('node:assert/strict');
const audit=require('../api/_lib/crm-audit');

const progress=()=>({
  configurados:2,ativo:true,passadaConcluida:true,importacaoIniciada:true,configuracaoAlterada:false,
  lidas:430,execucoes:4,funis:[{estado:'lido'},{estado:'lido'}]
});
const list=()=>({disponivel:true,importacoes:[{status:'concluida',iniciado_em:'2026-10-16T11:00:00.000Z'}],aguardandoRevisao:0});
test('data local e UUID diário não dependem da instância',()=>{
 assert.equal(audit.localDay(new Date('2026-10-16T01:30:00Z')),'2026-10-15');
 assert.equal(audit.localDay(new Date('2026-10-16T11:30:00Z')),'2026-10-16');
 assert.match(audit.dayId('2026-10-16'),/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
 assert.equal(audit.dayId('2026-10-16'),audit.dayId('2026-10-16'));
 assert.notEqual(audit.dayId('2026-10-16'),audit.dayId('2026-10-17'));
});
test('auditoria não confunde páginas lidas com clientes, e não declara paridade',()=>{
 const r=audit.evaluate(progress(),list(),new Date('2026-10-16T13:00:00.000Z'));
 assert.equal(r.status,'ok');
 assert.equal(r.leitura.negocios_lidos,430);
 assert.equal(r.paridade.comprovada,false);
 assert.equal(r.paridade.rd_elegiveis,null);
 assert.equal(r.paridade.duplicados,null);
 assert.equal(r.paridade.fechamento_e_modalidade_por_id,null);
});
test('cursor incompleto, revisão e erro recente geram atenção mesmo sem falha HTTP',()=>{
 const p={...progress(),passadaConcluida:false,funis:[{estado:'lido'},{estado:'em_andamento'}]};
 const l={...list(),aguardandoRevisao:3,importacoes:[{status:'erro',erro:'erro na origem',iniciado_em:'2026-10-16T11:00:00Z'}]};
 const r=audit.evaluate(p,l,new Date('2026-10-16T13:00:00Z'));
 assert.equal(r.status,'warning');
 assert.deepEqual(r.problemas.sort(),['FALHAS_RECENTES','ULTIMA_EXECUCAO_FALHOU','PASSADA_INCOMPLETA','REVISAO_PENDENTE'].sort());
});
test('sem evidência de execução é bloqueio explícito; campos incompletos não ficam verdes',()=>{
 assert.throws(()=>audit.evaluate(progress(),{disponivel:false,importacoes:[]}),/CRM_EVIDENCE_INCOMPLETE/);
 const r=audit.evaluate(progress(),{disponivel:true,importacoes:[]},new Date('2026-10-16T13:00:00Z'));
 assert.equal(r.status,'warning');assert.ok(r.problemas.includes('SEM_EXECUCOES'));
});
test('GET é restrito ao endpoint fixo e recusa redirecionamento e conteúdo inválido',async()=>{
 const conn={base:'https://sraluckapp.vercel.app',token:'fake-private'};
 const calls=[];
 await assert.rejects(()=>audit.readJson(conn,audit.ENDPOINTS[0],async(url,init)=>{
  calls.push({url,init});return new Response('',{status:302,headers:{Location:'https://example.com/evil'}})}),/CRM_REDIRECT_DENIED/);
 assert.deepEqual(calls[0].url,'https://sraluckapp.vercel.app/api/admin/integrations/rd-station/importacoes/progresso');
 assert.equal(calls[0].init.method,'GET');assert.equal(calls[0].init.redirect,'manual');
 await assert.rejects(()=>audit.readJson(conn,audit.ENDPOINTS[1],async()=>new Response('<html>erro</html>',{status:200,headers:{'content-type':'text/html'}})),/CRM_RESPONSE_INVALID/);
 const x=await audit.readJson(conn,audit.ENDPOINTS[0],async()=>Response.json(progress()));
 assert.equal(x.lidas,430);
});
test('o registro diário só roda após reservar a chave idempotente no banco',async()=>{
 const calls=[];let ran=0;
 const db=async(path,opts)=>{
  calls.push({path,opts});
  if(opts.method==='POST')return [];
  throw Error('não pode atualizar sem reserva');
 };
 const result=await audit.run({automatic:true,dependencies:{rest:db,capture:async()=>{ran++;return audit.evaluate(progress(),list());}}});
 assert.equal(result.ja_executada,true);assert.equal(ran,0);
 assert.equal(calls.length,1);
});
test('erro na coleta persiste failed sem vazamento de informações pessoais',async()=>{
 const calls=[];
 const db=async(path,opts)=>{calls.push({path,opts});return [{id:'x'}];};
 const result=await audit.run({dependencies:{rest:db,capture:async()=>{const e=new Error('CPF email não pode ser salvo');e.code='CRM_TEST_ERROR';throw e;}}});
 assert.equal(result.status,'failed');
 assert.equal(calls.length,2);
 const patch=JSON.parse(calls[1].opts.body);
 assert.equal(patch.details.error_code,'CRM_TEST_ERROR');
 assert.equal(JSON.stringify(patch).includes('CPF email'),false);
});

test('não trata progresso incompleto nem execução antiga como saudável',()=>{
 const p={...progress(),lidas:null};
 const r=audit.evaluate(p,list(),new Date('2026-10-19T13:00:00Z'));
 assert.equal(r.status,'warning');
 assert.ok(r.problemas.includes('PROGRESSO_INCOMPLETO'));
 assert.ok(r.problemas.includes('SEM_EXECUCAO_RECENTE'));
});

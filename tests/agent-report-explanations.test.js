const {test}=require('node:test');
const assert=require('node:assert/strict');
const {explicar}=require('../api/_lib/explain');
test('access errors are explained as a result to investigate, without asserting a permission defect',()=>{
 const result=explicar({id:'bug:access',ocorrencias:2,pacote:{status_http:403,rota:'/admin'}});
 assert.match(result.porQue,/não confirma um defeito/);
 assert.match(result.comoResolver.join(' '),/login expirou/);
});
test('server error explains possible impact without claiming every user saw a broken screen',()=>{
 const result=explicar({id:'bug:server',ocorrencias:3,pacote:{status_http:500,rota:'/api/test'}});
 assert.match(result.porQue,/não informa a causa nem quantas pessoas/);
 assert.match(result.comoResolver.join(' '),/teste a mesma ação/);
});

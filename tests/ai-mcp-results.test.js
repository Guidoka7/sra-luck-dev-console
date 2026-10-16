const {test}=require('node:test');
const assert=require('node:assert/strict');
const {render,decode,title}=require('../assets/dev-console-ai-results.js');

const wrapped=data=>JSON.stringify({content:[{type:'text',text:JSON.stringify(data)}]});
test('MCP decodifica o JSON aninhado e apresenta monitoramento em português',()=>{
  const source={
    fontes:[
      {fonte:'storage',estado:'healthy',observado_em:'2026-10-16T11:46:37.844Z'},
      {fonte:'vercel',estado:'degraded',observado_em:'2026-10-16T11:46:37.844Z'},
      {fonte:'guardian',estado:'healthy',observado_em:'2026-10-16T11:46:37.844Z'}],
    incompleto:false,observacao:'Últimos registros'
  };
  const report=render('system_monitoring_status',wrapped(source));
  assert.match(report.html,/Resumo do monitoramento/);
  assert.match(report.html,/2 fontes estão saudáveis e 1 precisa de atenção/);
  assert.match(report.html,/Vercel/);
  assert.match(report.html,/Atenção/);
  assert.match(report.html,/Armazenamento/);
  assert.match(report.html,/16\/10\/2026/);
  assert.match(report.html,/Brasília/);
  assert.match(report.html,/Detalhes técnicos \(JSON\)/);
  assert.doesNotMatch(report.html,/dc-ai-output/);
  assert.match(report.text,/Os registros são históricos/);
});
test('não marca falso sucesso no CRM: negócios lidos não equivalem a importados',()=>{
  const source={status:'ok',leitura:{funis_selecionados:15,funis_lidos:15,
    negocios_lidos:41,aguardando_revisao:5,passada_concluida:true},
    problemas:[],paridade:{comprovada:false},
    verificado_em:'2026-10-16T12:00:00Z'};
  const report=render('crm_sync_progress',wrapped(source));
  assert.match(report.html,/Conferência de cadastros pendente/);
  assert.match(report.html,/não provam que todas as negociações/);
  assert.match(report.text,/NÃO COMPROVADA/);
  assert.match(report.html,/41/);
  assert.match(report.html,/5/);
});
test('sem evidência não converte nulo em zero ou verde',()=>{
  const r=render('crm_sync_progress',wrapped({leitura:{passada_concluida:false},
    problemas:['SEM_EXECUCOES'],paridade:{comprovada:false}}));
  assert.match(r.html,/Não informado/);
  assert.match(r.html,/Nenhuma execução registrada/);
  assert.match(r.html,/não está comprovadamente concluída/);
});
test('histórico de auditorias apresenta situações sem dados pessoais',()=>{
  const data={execucoes:[{status:'warning',iniciada_em:'2026-10-16T12:00:00Z',
    leitura:{negocios_lidos:4},problemas:['FALHAS_RECENTES']}]};
  const r=render('crm_audit_history',wrapped(data));
  assert.match(r.html,/Auditorias recentes/);
  assert.match(r.html,/Falhas recentes/);
  assert.match(r.html,/não foi comprovada/);
});
test('capacidades são explicadas e ferramentas têm nomes claros',()=>{
  const r=render('mcp_capabilities',wrapped({acesso:'somente leitura',nao_disponivel:['cadastros individuais']}));
  assert.match(r.html,/O que o MCP pode fazer/);
  assert.match(r.html,/cadastros individuais/);
  assert.equal(title('system_monitoring_status'),'Monitoramento do sistema');
});
test('resultado malformado ou outro servidor usa fallback sem fingir interpretação',()=>{
  const r=render('consulta_qualquer','não é JSON');
  assert.match(r.html,/modelo de relatório visual/);
  assert.match(r.html,/não tem um modelo de relatório visual/);
  assert.doesNotMatch(r.html,/<script/);
});
test('payload hostil permanece inerte; texto de origem é escapado',()=>{
  const r=render('system_monitoring_status',wrapped({fontes:[
    {fonte:'<img src=x onerror=alert(1)>',estado:'healthy',observado_em:'invalida'}
  ]}));
  assert.doesNotMatch(r.html,/<img/);
  assert.match(r.html,/&lt;img/);
  assert.match(r.html,/Data não informada/);
  const c=render('mcp_capabilities',wrapped({acesso:'somente leitura',nao_disponivel:['<script>alert(1)</script>']}));
  assert.doesNotMatch(c.html,/<script/);
  assert.match(c.html,/&lt;script&gt;/);
});
test('resposta isError não é relatada como operação bem sucedida',()=>{
  const r=render('system_monitoring_status',JSON.stringify({isError:true,content:[{type:'text',text:'falha'}]}));
  assert.match(r.html,/retornou um erro/);
});
test('parse de envelope MCP idêntico ao enviado pelo backend',()=>{
 const msg=wrapped({fontes:[]});
 const decoded=decode(msg);
 assert.equal(Array.isArray(decoded.fontes),true);
});

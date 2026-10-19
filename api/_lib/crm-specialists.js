'use strict';
// Specialist agents share one MCP evidence snapshot. No LLM calls, CRM writes or personal data.
const CATALOG=[
 {id:'scope',name:'Escopo dos funis',keys:['funis_excluidos_importados','vendas_excluidas_em_conflito'],next:'Confira os registros sinalizados e mantenha os funis excluídos fora da importação. Se houver uma venda nesses funis, peça uma revisão antes de qualquer mudança.'},
 {id:'identity',name:'Identidade e duplicidades',keys:['identidades_ambiguas'],next:'Compare CPF e os dados de contato antes de unir cadastros. Nomes parecidos, sozinhos, não confirmam que é a mesma cliente.'},
 {id:'won',name:'Preferência pela venda',keys:['perdidos_preferidos_com_venda'],next:'Confirme que os registros são da mesma cliente e dê preferência ao vendido que atende às regras. Uma venda em funil excluído exige revisão e continua bloqueada para importação.'},
 {id:'required',name:'Fechamento e modalidade',keys:['sem_fechamento','sem_modalidade'],next:'Confira no RD Station a data de fechamento do contrato e se o atendimento é online ou presencial. Se faltar informação, solicite o preenchimento à equipe responsável. A data de criação não substitui o fechamento.'},
 {id:'links',name:'Reconciliação dos vínculos',keys:['divergencias_vinculo'],next:'Compare o cadastro da Sra. Luck com a negociação no RD Station antes de alterar o vínculo. Esta consulta usa a cópia local e não comprova que todo o CRM foi conferido.'}
];
const EXPLANATIONS={
 scope:['Há registros em funis excluídos ou vendas nesses funis que precisam de revisão.','Importar esses registros pode trazer clientes fora da seleção que você definiu.'],
 identity:['Há cadastros em que não foi possível confirmar com segurança quem é a cliente.','Unir cadastros sem essa confirmação pode misturar informações de pessoas diferentes.'],
 won:['Há registros marcados como perdidos com uma venda correspondente na base consultada.','O sistema pode estar usando a negociação perdida e deixando de considerar os dados da venda.'],
 required:['Há cadastros sem confirmação da data de fechamento ou do atendimento online/presencial.','Esses campos são necessários para a sincronização e para os filtros de vendas por mês e ano.'],
 links:['Há diferenças entre os vínculos dos cadastros e das negociações na base consultada.','Um vínculo incorreto pode associar a cliente à negociação errada.']
};
function explanation(c,status){
 if(status==='paused')return {oQue:'Este especialista está pausado neste relatório.',porQue:'As regras de importação continuam ativas, mas o resultado deste especialista não está sendo exibido.',comoResolver:['Se quiser acompanhar esta verificação, ative o especialista nas configurações do relatório.']};
 if(status==='insufficient')return {oQue:'Ainda faltam dados recentes ou completos para concluir esta verificação.',porQue:'Sem esses dados, não dá para confirmar se existe um problema ou se está tudo certo.',comoResolver:['Atualize os dados pelo MCP. Se continuar incompleto, peça à equipe técnica para conferir a conexão e as informações retornadas.']};
 if(status==='observed')return {oQue:'Nenhuma divergência foi encontrada nos dados conferidos por este especialista.',porQue:'O resultado vale para a base consultada. Ainda não confirma que todos os registros do RD Station foram lidos.',comoResolver:['Mantenha o acompanhamento nas próximas verificações. Não há correção indicada por este resultado.']};
 const [oQue,porQue]=EXPLANATIONS[c.id];return {oQue,porQue,comoResolver:[c.next]};
}
const KEYS=[...new Set(CATALOG.flatMap(x=>x.keys))];
function safeDate(x){return typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():null;}
function sanitize(input){
 const e=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
 const metrics=e.metricas&&typeof e.metricas==='object'?e.metricas:{};
 return {version:e.version===1?1:null,verificado_em:safeDate(e.verificado_em),evidencia_em:safeDate(e.evidencia_em),escopo:e.escopo==='espelho_local'?'espelho_local':null,completa:e.completa===true,
 metricas:Object.fromEntries(KEYS.map(k=>[k,Number.isSafeInteger(metrics[k])&&metrics[k]>=0?metrics[k]:null]))};
}
function configuration(input){
 if(input===undefined||input===null)return CATALOG.map(x=>x.id);
 if(!Array.isArray(input)||input.some(x=>!CATALOG.some(c=>c.id===x))||new Set(input).size!==input.length)throw Object.assign(new Error('SPECIALISTS_CONFIG_INVALID'),{code:'SPECIALISTS_CONFIG_INVALID'});
 return [...input];
}
function assess(input,{now=Date.now(),enabled,collectionFresh=true}={}){
 const e=sanitize(input),selected=configuration(enabled),at=Date.parse(e.verificado_em),sourceAt=Date.parse(e.evidencia_em);
 const fresh=collectionFresh&&Number.isFinite(at)&&at<=now+300000&&now-at<=26*3600000;
 const sourceFresh=Number.isFinite(sourceAt)&&sourceAt<=now+300000&&now-sourceAt<=26*3600000;
 const evidence=fresh&&sourceFresh&&e.version===1&&e.escopo==='espelho_local'&&e.completa;
 const agents=CATALOG.map(c=>{
  const active=selected.includes(c.id),counts=c.keys.map(k=>e.metricas[k]);
  const complete=evidence&&counts.every(x=>x!==null),issues=complete?counts.reduce((a,b)=>a+b,0):null;
  const status=!active?'paused':!complete?'insufficient':issues>0?'attention':'observed';
  return {id:c.id,name:c.name,enabled:active,status,explanation:explanation(c,status),issues:active?issues:null,metrics:active?Object.fromEntries(c.keys.map(k=>[k,complete?e.metricas[k]:null])):{},next:c.next};
 });
 return {mode:'rules_mcp',observed_at:e.evidencia_em,queried_at:e.verificado_em,scope:'espelho_local',agents,enabled:selected,summary:'Os cinco especialistas conferem os dados recebidos pelo MCP. Abra cada resultado para entender o que foi encontrado e o próximo passo.',limitations:['A verificação usa a cópia dos dados do CRM salva no sistema; não comprova que todos os negócios do RD foram lidos.','Venda em funil excluído não libera importação. Casos ambíguos exigem revisão.','Pausar a exibição de um especialista não altera as regras de importação.','Os especialistas não escrevem no CRM nem corrigem vínculos automaticamente.']};
}
module.exports={CATALOG,KEYS,sanitize,configuration,assess};

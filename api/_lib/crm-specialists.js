'use strict';
// Specialist agents share one MCP evidence snapshot. No LLM calls, CRM writes or personal data.
const CATALOG=[
 {id:'scope',name:'Escopo dos funis',keys:['funis_excluidos_importados','vendas_excluidas_em_conflito'],next:'Manter os funis excluídos bloqueados; encaminhar vendas fora do escopo para revisão.'},
 {id:'identity',name:'Identidade e duplicidades',keys:['identidades_ambiguas'],next:'Conferir identidade por identificadores confiáveis; nome semelhante não autoriza vincular clientes.'},
 {id:'won',name:'Preferência pela venda',keys:['perdidos_preferidos_com_venda'],next:'Priorizar a negociação vendida elegível da mesma identidade. Uma venda em funil excluído exige revisão.'},
 {id:'required',name:'Fechamento e modalidade',keys:['sem_fechamento','sem_modalidade'],next:'Conferir fechamento real e modalidade na origem; não substituir por data de criação.'},
 {id:'links',name:'Reconciliação dos vínculos',keys:['divergencias_vinculo'],next:'Investigar vínculos divergentes no espelho local. Esta auditoria não comprova cobertura integral do RD.'}
];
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
  return {id:c.id,name:c.name,enabled:active,status:!active?'paused':!complete?'insufficient':issues>0?'attention':'observed',issues:active?issues:null,metrics:active?Object.fromEntries(c.keys.map(k=>[k,complete?e.metricas[k]:null])):{},next:c.next};
 });
 return {mode:'rules_mcp',observed_at:e.evidencia_em,queried_at:e.verificado_em,scope:'espelho_local',agents,enabled:selected,summary:'Especialistas por regras, alimentados pelo MCP existente, sem chamadas a modelo de IA.',limitations:['Verificação do espelho local; não comprova que todos os negócios do RD foram lidos.','Venda em funil excluído não libera importação. Casos ambíguos exigem revisão.','Pausar a exibição de um especialista não altera as regras de importação.','Os especialistas não escrevem no CRM nem corrigem vínculos automaticamente.']};
}
module.exports={CATALOG,KEYS,sanitize,configuration,assess};

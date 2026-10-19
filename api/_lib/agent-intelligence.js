'use strict';
// Evidence-only assessment: no network, writes, generated code or personal records.
const DAY=86400000, FRESH=26*3600000, FUTURE=300000;
const SOURCES={supabase:'Banco Sra. Luck',dev_supabase:'Banco Dev Console',cloudflare:'Cloudflare',dev_runtime:'Dev Console',vercel:'Vercel',storage:'Armazenamento',backups:'Backups',guardian:'Guardian'};
const rank={high:0,warning:1,info:2};
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
function fresh(value,now){const t=time(value);return t!==null&&t<=now+FUTURE&&now-t<=FRESH;}
function object(x){return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}
function snapshot(report,now){
 const data=object(report?.data),crm=object(data.crm_sync_progress),read=object(crm.leitura),monitor=object(data.system_monitoring_status);
 const findings=[];
 const add=(id,severity,title,evidence,next,domain='crm')=>findings.push({id,severity,title,evidence,next,domain,automatic:false});
 const collectionFresh=fresh(report?.observed_at,now),crmFresh=collectionFresh&&fresh(crm.verificado_em,now);
 if(!collectionFresh)add('report:stale','high','Coleta ausente ou desatualizada','Não há uma coleta válida nas últimas 26 horas.','Atualizar os dados pelo MCP antes de decidir sobre correções.','coverage');
 if(!crmFresh)add('crm:stale','warning','Evidência CRM insuficiente ou antiga','O horário da consulta CRM está ausente, inválido ou fora da janela de 26 horas.','Conferir a fonte CRM; não interpretar ausência de dados como ausência de falhas.','coverage');
 if(crmFresh){
  const codes=Array.isArray(crm.problemas)?crm.problemas:[];
  if(codes.includes('SINCRONIZACAO_PAUSADA'))add('crm:paused','warning','Sincronização pausada','A auditoria de origem informa sincronização pausada.','Conferir se a pausa é intencional; não retomar automaticamente.');
  if(codes.includes('ULTIMA_EXECUCAO_FALHOU'))add('crm:last-failed','high','Última execução falhou','O último resultado registrado na origem é uma falha.','Consultar o diagnóstico da execução antes de qualquer nova tentativa.');
  if(read.configuracao_alterada===true)add('crm:selection','high','Seleção de sincronização mudou','A origem informa configuração alterada.','Revisar a seleção vigente e os campos obrigatórios; não reiniciar nem importar automaticamente.');
  const failed=count(read.importacoes_com_erro_ultimas_24h);
  if(failed>0)add('crm:failures','high','Falhas recentes na sincronização',`${failed} execução(ões) com erro na janela móvel de 24 horas.`,'Consultar as execuções e identificar a causa antes de qualquer reprocessamento.');
  const pending=count(read.aguardando_revisao);
  if(pending>0)add('crm:review','warning','Cadastros aguardam revisão',`${pending} registro(s) aguardando revisão; isso não equivale a clientes ausentes.`,'Conferir a elegibilidade por data de fechamento e modalidade, respeitando os funis excluídos.');
  const selected=count(read.funis_selecionados),scanned=count(read.funis_lidos);
  if(selected===0)add('crm:no-selection','high','Nenhum funil selecionado','A fonte retornou zero funis selecionados.','Revisar a configuração de leitura, mantendo as exclusões solicitadas.');
  else if(selected!==null&&scanned!==null&&(scanned>selected||(read.passada_concluida===true&&scanned!==selected)))add('crm:counts','warning','Contagens de funis inconsistentes',`${scanned} lidos para ${selected} selecionados.`,'Conferir o progresso e a seleção na origem; não presumir conclusão.');
  if(read.passada_concluida===false)add('crm:incomplete','warning','Passada de leitura ainda incompleta','A fonte informa que a passada não terminou.','Acompanhar o próximo ciclo sem reler registros já processados.');
  if(pending===null||failed===null||selected===null||scanned===null||typeof read.passada_concluida!=='boolean')add('crm:missing-metrics','warning','Métricas CRM incompletas','Há contagens ou estado de conclusão não informados.','Conferir o contrato de resposta da fonte; valores ausentes não são zero.','coverage');
 }
 // Aggregate progress never proves one-to-one reconciliation, even if an upstream flag says so.
 add('crm:parity','info','Reconciliação por ID não comprovada','Contagens de leitura não comprovam elegibilidade, ausência de duplicidade nem correspondência de todos os cadastros.','Concluir a conferência por ID em uma auditoria específica, sempre somente leitura.');
 const raw=Array.isArray(monitor.fontes)?monitor.fontes:[],sources=[];
 for(const [id,label] of Object.entries(SOURCES)){
  const matches=raw.filter(x=>x?.fonte===id),s=matches.length===1?matches[0]:null;
  const recent=collectionFresh&&fresh(s?.observado_em,now);
  const status=recent&&['healthy','ok','warning','degraded','error','failed','critical','unavailable'].includes(s?.estado)?s.estado:'unknown';
  sources.push({id,label,status,observed_at:time(s?.observado_em)!==null?s.observado_em:null,fresh:recent});
  if(!recent||status==='unknown')add('source:'+id+':unknown','warning',`${label}: verificação pendente`,'Registro ausente, duplicado, desatualizado ou com estado desconhecido.','Atualizar a verificação desta fonte antes de confirmar sua saúde.','infra');
  else if(!['healthy','ok'].includes(status))add('source:'+id+':unhealthy',['error','failed','critical','unavailable'].includes(status)?'high':'warning',`${label}: atenção necessária`,`Último estado conhecido: ${status}.`,'Consultar o diagnóstico da fonte e distinguir indisponibilidade de falha de acesso.','infra');
 }
 return {findings,sources,crmFresh,collectionFresh,read};
}
function assess(reports,{now=Date.now()}={}){
 // Never compare different connections, future observations, duplicate samples or unbounded history.
 const rows=(Array.isArray(reports)?reports:[]).filter(r=>time(r?.observed_at)!==null&&time(r.observed_at)<=now+FUTURE).sort((a,b)=>time(b.observed_at)-time(a.observed_at));
 const latest=rows[0]||null,seen=new Set();
 const history=rows.filter(r=>r.connection_id===latest?.connection_id&&now-time(r.observed_at)<=14*DAY&&!seen.has(r.observed_at)&&seen.add(r.observed_at)).slice(0,14);
 const current=snapshot(latest,now),previous=history.find(r=>time(r.observed_at)<time(latest?.observed_at));
 const prior=previous?snapshot(previous,time(previous.observed_at)):null;
 const comparable=current.crmFresh&&prior?.crmFresh&&current.read.configuracao_alterada===false&&prior.read.configuracao_alterada===false&&count(current.read.funis_selecionados)!==null&&current.read.funis_selecionados===prior.read.funis_selecionados;
 const trends={comparable:Boolean(comparable),previous_at:previous?.observed_at||null,pending_delta:null,read_delta:null,stalled:false};
 if(comparable){
  const a=current.read,b=prior.read;
  if(count(a.aguardando_revisao)!==null&&count(b.aguardando_revisao)!==null)trends.pending_delta=a.aguardando_revisao-b.aguardando_revisao;
  if(count(a.negocios_lidos)!==null&&count(b.negocios_lidos)!==null&&a.negocios_lidos>=b.negocios_lidos)trends.read_delta=a.negocios_lidos-b.negocios_lidos;
  const interval=time(latest.observed_at)-time(previous.observed_at);
  // A counter reset, changed selection or repeated collection of the same source is not a stall.
  trends.stalled=interval>=DAY&&a.passada_concluida===false&&b.passada_concluida===false&&trends.read_delta===0&&time(latest.data?.crm_sync_progress?.verificado_em)>time(previous.data?.crm_sync_progress?.verificado_em)&&time(a.ultima_execucao_em)!==null&&a.ultima_execucao_em===b.ultima_execucao_em;
  if(trends.stalled)current.findings.push({id:'crm:stalled',severity:'high',domain:'crm',title:'Possível estagnação da leitura',evidence:'Duas consultas distintas, separadas por pelo menos 24 horas, sem avanço e com a mesma última execução.',next:'Investigar o agendamento e as execuções; não reiniciar ou reimportar automaticamente.',automatic:false});
 }
 const sampled=history.map(r=>({report:r,assessment:snapshot(r,time(r.observed_at))}));
 const findings=current.findings.map(f=>{
  let repeated=0;
  for(const h of sampled){if(!h.assessment.findings.some(x=>x.id===f.id))break;repeated++;}
  // Recurrence measures stored reports, not independent incidents or unique failing executions.
  return {...f,consecutive_samples:repeated,score:({high:80,warning:50,info:10}[f.severity])+Math.min(Math.max(0,repeated-1),5)};
 }).sort((a,b)=>rank[a.severity]-rank[b.severity]||b.score-a.score||a.id.localeCompare(b.id));
 const high=findings.filter(f=>f.severity==='high').length,warning=findings.filter(f=>f.severity==='warning').length;
 const noLongerObserved=prior&&current.collectionFresh?prior.findings.filter(f=>f.severity!=='info'&&!findings.some(x=>x.id===f.id)&&(f.domain==='crm'?current.crmFresh:f.domain==='infra'?current.sources.some(s=>f.id.startsWith('source:'+s.id+':')&&s.fresh&&['healthy','ok'].includes(s.status)):false)).map(f=>({id:f.id,title:f.title,status:'not_observed',note:'Não observado nesta coleta; resolução ainda não comprovada.'})):[];
 const checked=new Set(current.sources.filter(x=>x.fresh&&x.status!=='unknown').map(x=>x.id));
 const agentCoverage=[
  {id:'saude',status:['supabase','vercel'].every(x=>checked.has(x))?'partial':'not_verified',scope:'Monitoramento de disponibilidade não prova fluxos funcionais'},
  {id:'bugs',status:'not_verified',scope:'Não há telemetria detalhada de telas via MCP'},
  {id:'app',status:'not_verified',scope:'Não há provas de login nativo por aparelho via MCP'},
  {id:'notificacoes',status:'not_verified',scope:'Não há recibos de entrega Web Push e FCM via MCP'},
  {id:'jornada',status:'not_verified',scope:'Não há conferência financeira por contrato via MCP'},
  {id:'integracoes',status:current.crmFresh?'partial':'not_verified',scope:'Progresso do CRM agregado sem reconciliação por ID'},
  {id:'infra',status:['supabase','dev_supabase','guardian'].every(x=>checked.has(x))?'partial':'not_verified',scope:'Estados das fontes sem teste de carga ou recuperação'},
  {id:'seguranca',status:'not_verified',scope:'Auditoria de permissões e acessos ainda não coberta pelo MCP'}
 ];
 return {agent_coverage:agentCoverage,version:1,mode:'rules',generated_at:new Date(now).toISOString(),observed_at:latest?.observed_at||null,status:!current.collectionFresh?'insufficient':high||warning?'attention':'observed',summary:!latest?'Sem relatório MCP válido para avaliar.':`${high} prioridade(s) alta(s) e ${warning} ponto(s) de atenção nas evidências disponíveis.`,coverage:{expected:8,fresh:current.sources.filter(s=>s.fresh&&s.status!=='unknown').length,history_samples:history.length},sources:current.sources,trends,findings,no_longer_observed:noLongerObserved,limits:['Análise por regras e comparação de até 14 coletas; não é inferência de um modelo de IA.','Prioridade orienta investigação; não autoriza escrita no CRM nem comprova resolução.','Funis com a mesma contagem podem ter seleções diferentes; tendências são indicativas.','Causa raiz e entrega real de notificações não são comprovadas por estes agregados.']};
}
module.exports={assess};

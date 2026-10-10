/* Read-only telemetry freshness. Never mutate collectors, credentials or providers.
 * Freshness is NOT service health. Missing/stale data is never classified healthy. */
const { rest }=require('./supabase');
const CATALOG=[
 {key:'infra',label:'Varreduras de infraestrutura',table:'dev_infra_scans',date:'observed_at',hours:1},
 {key:'metrics',label:'Métricas técnicas',table:'dev_metric_snapshots',date:'observed_at',hours:1},
 {key:'jobs',label:'Execuções de rotinas',table:'dev_job_runs',date:'started_at',hours:24},
 {key:'incidents',label:'Registros de incidentes',table:'dev_incidents',date:'updated_at',hours:24,eventDriven:true}
];
async function snapshot(entry,now){
 try{
  const rows=await rest(entry.table+'?select='+entry.date+'&order='+entry.date+'.desc&limit=1',{method:'GET'});
  const value=rows?.[0]?.[entry.date]||null,t=value?Date.parse(value):NaN;
  // Incident tables are event-driven, NOT a scheduled health collector.
  // Last incident 10 days ago can be normal; do not invent a stale alarm.
  if(entry.eventDriven)return {key:entry.key,label:entry.label,state:'historical',
   lastAt:Number.isFinite(t)?new Date(t).toISOString():null,ageMinutes:null,
   expectedWithinMinutes:null,explanation:'Registro por evento: ausência de incidentes novos não significa coletor parado nem sistema saudável.'};
  if(!Number.isFinite(t))return{key:entry.key,label:entry.label,state:'missing',lastAt:null,ageMinutes:null,expectedWithinMinutes:entry.hours*60,explanation:'Não há leitura persistida disponível.'};
  const age=Math.max(0,Math.round((now-t)/60000));
  return{key:entry.key,label:entry.label,state:age<=entry.hours*60?'recent':'stale',
   lastAt:new Date(t).toISOString(),ageMinutes:age,expectedWithinMinutes:entry.hours*60,
   explanation:age<=entry.hours*60?'Leitura persistida dentro da janela de referência. Não comprova disponibilidade do serviço.':'Última leitura fora da janela de referência; investigar scheduler e conexão com o banco.'};
 }catch(e){
  return{key:entry.key,label:entry.label,state:'unavailable',lastAt:null,ageMinutes:null,
   expectedWithinMinutes:entry.hours*60,explanation:'Não foi possível consultar o histórico da fonte.'};
 }
}
async function telemetryFreshness(){
 const now=Date.now();
 const sources=await Promise.all(CATALOG.map(c=>snapshot(c,now)));
 return{ok:sources.every(x=>x.state!=='unavailable'),asOf:new Date(now).toISOString(),sources,
  note:'Verifica apenas atualidade das evidências históricas, não saúde, cron executado ou integrações conectadas.'};
}
module.exports={telemetryFreshness};

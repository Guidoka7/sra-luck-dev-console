/* Operations control: read-only, permission gated in infra-scan.
 * No credentials or mutation actions returned. States require independent evidence.
 */
const {fetchSupabaseMetrics,fetchDevSupabaseMetrics,fetchVercel}=require('./infra');
const {getSecret}=require('./secrets');
const NOW=()=>new Date().toISOString();
function percent(value,label,warning=80,critical=92){
 const n=value==null?null:Number(value);
 if(n==null||!Number.isFinite(n)||n<0||n>100)
  return {label,value:null,state:'unknown',thresholds:{warning,critical},evidence:'Métrica indisponível ou inválida.'};
 return {label,value:Math.round(n*10)/10,state:n>=critical?'critical':n>=warning?'warning':'normal',
  thresholds:{warning,critical},evidence:'Valor retornado diretamente pelo provedor na consulta atual; os limiares são operacionais, não limites contratuais.'};
}
function memoryMetrics(p){
 const m=p?.metrics||{};
 return [
  percent(m.memory?.usagePercent,'RAM',85,92),
  percent(m.swap?.usagePercent,'Swap',70,90),
  percent(m.disk?.usagePercent,'Disco',80,90),
  percent(m.rates?.cpuUsagePercent,'CPU',80,92)
 ];
}
async function supabase(module){
 const p=module==='supabase-dev'?await fetchDevSupabaseMetrics():await fetchSupabaseMetrics();
 return {module,observedAt:NOW(),configured:p.configured===true,providerOk:p.ok===true,
  state:p.configured===false?'not_configured':p.ok===true?'observed':'unavailable',
  provenance:module==='supabase-dev'?'Supabase Dev Console · Postgres e Management API':'Supabase Sra. Luck · Management Metrics API',
  warning:p.message||null,
  gauges:memoryMetrics(p),
  services:{
   providerLatencyMs:p.latencyMs??null,
   databaseProbe:p.database?{ok:p.database.ok===true,status:p.database.httpStatus??null,latencyMs:p.database.latencyMs??null}:null,
   connectionSignals:p.metrics?.connectionSignals?.slice(0,16).map(x=>({name:x.name,value:x.value}))||[],
   oomKillsDelta:p.metrics?.events?.oomKillsDelta??null,
   postgresRestartsDelta:p.metrics?.events?.postgresRestartsDelta??null,
   metricSamples:p.catalog?.sampleCount??null,
  },
  note:'RAM da base Postgres, não memória das Functions Vercel. CPU em % só aparece se houver duas amostras válidas. Sem amostra o medidor fica neutro.'};
}
async function vercel(){
 const p=await fetchVercel();
 const sample=Array.isArray(p.deployments)?p.deployments:[];
 const dates=sample.map(d=>d.createdAt).filter(x=>Number.isFinite(Number(x))).map(x=>new Date(Number(x)).toISOString());
 return{module:'vercel',observedAt:NOW(),configured:p.configured===true,providerOk:p.ok===true,
  state:p.configured===false?'not_configured':p.ok===true?'observed':'unavailable',provenance:'Vercel Deployments API · projeto conectado ao cofre Dev',
  warning:p.message||null,projectId:p.projectId||null,
  recentDeployments:sample.map(d=>({id:d.uid||null,state:d.readyState||d.state||'UNKNOWN',target:d.target||null,
   ref:d.meta?.githubCommitRef||null,sha:d.meta?.githubCommitSha||null,url:d.url?('https://'+d.url):null,
   createdAt:Number.isFinite(Number(d.createdAt))?new Date(Number(d.createdAt)).toISOString():null})),
  returnedCount:sample.length,returnedLimit:8,
  gauges:[percent(null,'Memória Vercel Functions'),percent(null,'Cota de deployments'),percent(null,'Build memória')],
  autoDeployPolicy:'manual_from_repository',
  guardrail:'Amostra limitada aos últimos 8 deployments retornados. NÃO é contagem do período, quota restante ou total de builds. Sem export da Observability, RAM Vercel fica indeterminada.',
  note:'git.deploymentEnabled=false no vercel.json impede builds Git automáticos neste projeto. Publicações manuais requerem fluxo autorizado e quota disponível.'};
}
// CI is only approved for the actual main SHA, not because GitHub's HTTP API returned 200.
function assessCI(runs,headSha){
 const required=['Validate Dev Console','Repository security'];
 const sha=typeof headSha==='string'&&/^[0-9a-f]{40}$/.test(headSha)?headSha:null;
 if(!sha)return{state:'unverified',sha:null,checks:[],reason:'Não foi possível confirmar o SHA atual da main.'};
 const checks=required.map(name=>{
  const run=(Array.isArray(runs)?runs:[]).find(x=>x.name===name&&x.head_sha===sha&&x.head_branch==='main'&&x.event==='push');
  return{name,runId:run?.id||null,conclusion:run?.conclusion||null,status:run?.status||'missing',url:run?.html_url||null};
 });
 if(checks.some(x=>x.status==='missing'))return{state:'unverified',sha,checks,reason:'Nem todos os workflows obrigatórios têm execução para o SHA atual.'};
 if(checks.some(x=>x.status!=='completed'))return{state:'pending',sha,checks,reason:'Há workflow do SHA atual ainda em execução.'};
 if(checks.some(x=>x.conclusion!=='success'))return{state:'failed',sha,checks,reason:'Um ou mais workflows do SHA atual falharam ou foram cancelados.'};
 return{state:'passed',sha,checks,reason:'Os dois workflows obrigatórios passaram no SHA atual. Não confirma deployment nem jornada E2E.'};
}
async function github(){
 const token=await getSecret('GITHUB_TOKEN');
 const url='https://api.github.com/repos/Guidoka7/sra-luck-dev-console';
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),10000);
 const headers={Accept:'application/vnd.github+json','User-Agent':'Sra-Luck-Dev-Console',...(token?{Authorization:'Bearer '+token}:{})};
 try{
  const get=async path=>{
   const response=await fetch(url+path,{signal:ctrl.signal,headers,cache:'no-store'});
   if(!response.ok)return{ok:false,status:response.status,body:null};
   return{ok:true,status:response.status,body:await response.json()};
  };
  const [actions,main]=await Promise.all([get('/actions/runs?per_page=50'),get('/commits/main')]);
  if(!actions.ok)return{module:'github',observedAt:NOW(),state:'unavailable',configured:Boolean(token),providerOk:false,warning:'GitHub Actions HTTP '+actions.status,workflows:[]};
  const runs=Array.isArray(actions.body?.workflow_runs)?actions.body.workflow_runs:[];
  const ci=assessCI(runs,main.ok?main.body?.sha:null);
  const guardian=runs.find(x=>x.name==='Guardian scan (horário)'&&['schedule','workflow_dispatch'].includes(x.event));
  const guardianAge=guardian?Date.now()-Date.parse(guardian.created_at):Infinity;
  const guardianFresh=Number.isFinite(guardianAge)&&guardianAge>=0&&guardianAge<=130*60000&&guardian.status==='completed'&&guardian.conclusion==='success';
  const state=ci.state==='passed'?'observed':ci.state==='failed'?'ci_failed':'ci_unverified';
  return{module:'github',observedAt:NOW(),configured:Boolean(token),providerOk:true,state,
   provenance:'GitHub Actions API · Guidoka7/sra-luck-dev-console'+(token?' · token existente no cofre':' · endpoint público'),
   ci,guardian:{state:guardianFresh?'run_success':'unverified',lastRunAt:guardian?.created_at||null,
    conclusion:guardian?.conclusion||null,runUrl:guardian?.html_url||null,
    note:'Mesmo com job aprovado, confirmar novas métricas e varreduras persistidas no Supabase.'},
   warning:ci.state==='passed'?null:ci.reason,
   workflows:runs.map(x=>({id:x.id,name:x.name,status:x.status,conclusion:x.conclusion,branch:x.head_branch,
    sha:x.head_sha?.slice(0,12)||null,createdAt:x.created_at,url:x.html_url})),
   returnedCount:runs.length,returnedLimit:50,
   note:'GitHub API responder NÃO aprova CI. CI exige Validate e Repository security concluídos com sucesso no SHA atual da main; Guardian exige registro recente e persistência no banco.'};
 }catch{return{module:'github',observedAt:NOW(),configured:Boolean(token),providerOk:false,state:'unavailable',warning:'GitHub Actions não pôde ser consultado.',workflows:[]}}
 finally{clearTimeout(timeout)}
}
async function stores(){
 const {mobileStatus}=require('./mobile-providers');
 return mobileStatus();
}
async function getModuleOperations(module){
 if(module==='supabase'||module==='supabase-dev')return supabase(module);
 if(module==='vercel')return vercel();
 if(module==='github')return github();
 if(module==='stores')return stores();
 return null;
}
module.exports={getModuleOperations,percent,assessCI};

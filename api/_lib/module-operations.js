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
async function github(){
 const endpoint='https://api.github.com/repos/Guidoka7/sra-luck-dev-console/actions/runs?per_page=12';
 const token=await getSecret('GITHUB_TOKEN');
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),10000);
 try{
  const response=await fetch(endpoint,{signal:ctrl.signal,headers:{Accept:'application/vnd.github+json','User-Agent':'Sra-Luck-Dev-Console',...(token?{Authorization:'Bearer '+token}:{})}});
  if(!response.ok)return {module:'github',observedAt:NOW(),state:'unavailable',configured:Boolean(token),providerOk:false,warning:'GitHub Actions HTTP '+response.status,workflows:[]};
  const json=await response.json();
  const runs=Array.isArray(json.workflow_runs)?json.workflow_runs:[];
  return {module:'github',observedAt:NOW(),configured:Boolean(token),providerOk:true,state:'observed',
   provenance:'GitHub Actions API · Guidoka7/sra-luck-dev-console'+(token?' · token existente no cofre':' · endpoint público'),
   workflows:runs.map(x=>({id:x.id,name:x.name,status:x.status,conclusion:x.conclusion,branch:x.head_branch,
    sha:x.head_sha?.slice(0,12)||null,createdAt:x.created_at,url:x.html_url})),
   returnedCount:runs.length,returnedLimit:12,
   note:'GitHub Actions executa CI, mas não prova que Vercel implantou nem que a varredura gravou métricas. Confira conclusão e carimbo de data.'};
 }catch{return{module:'github',observedAt:NOW(),configured:Boolean(token),providerOk:false,state:'unavailable',warning:'GitHub Actions não pôde ser consultado.',workflows:[]}}
 finally{clearTimeout(timeout)}
}
function stores(){
 return {module:'stores',observedAt:NOW(),configured:false,providerOk:false,state:'not_configured',
  apps:[{store:'Google Play',state:'unverified',label:'Status não disponível',lastChecked:null},
        {store:'App Store',state:'unverified',label:'Status não disponível',lastChecked:null}],
  note:'Não há integração autenticada implementada com Google Play Developer API nem App Store Connect API. Sem credenciais autorizadas, não afirmar enviado, em revisão, aprovado ou publicado.',
  required:['Identificação do aplicativo Android/iOS','Permissão de leitura nos consoles das lojas','Consulta de versões e estados das submissões com logs e data/hora','Validação de acesso mínimo e rotação de credenciais']};
}
async function getModuleOperations(module){
 if(module==='supabase'||module==='supabase-dev')return supabase(module);
 if(module==='vercel')return vercel();
 if(module==='github')return github();
 if(module==='stores')return stores();
 return null;
}
module.exports={getModuleOperations,percent};

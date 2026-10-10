/* Cloud Build action guard: explicit trigger allowlist from encrypted vault, not arbitrary URLs.
 * Switch controls ONLY the configured Google Cloud Build trigger, never app-store publication. */
const {getSecret}=require('./secrets');
const {googleAccess,parseAccount}=require('./mobile-providers');
const PROJECT=/^[a-z][a-z0-9-]{4,60}$/;
const REGION=/^(?:global|[a-z]+(?:-[a-z0-9]+){1,4})$/;
const TRIGGER=/^[a-zA-Z0-9_-]{8,130}$/;
const BRANCH=/^(?!.*\.\.)(?!\/)[a-zA-Z0-9_.\/-]{1,100}$/;
async function config(){
 const keys=['MOBILE_GCLOUD_PROJECT_ID','MOBILE_GCLOUD_LOCATION','MOBILE_GCLOUD_SERVICE_ACCOUNT_JSON','MOBILE_GCLOUD_TRIGGER_ID','MOBILE_GCLOUD_BUILD_BRANCH'];
 const [project,region,raw,id,branch]=await Promise.all(keys.map(x=>getSecret(x)));
 if(!PROJECT.test(project||'')||!REGION.test(region||'')||!TRIGGER.test(id||'')||!BRANCH.test(branch||''))return null;
 const service=parseAccount(raw);
 if(!service)return null;
 return{project,region,id,branch,service};
}
const url=c=>'https://cloudbuild.googleapis.com/v1/projects/'+encodeURIComponent(c.project)+'/locations/'+encodeURIComponent(c.region)+'/triggers/'+encodeURIComponent(c.id);
async function request(c,method,endpoint,spec=null){
 const token=await googleAccess(c.service,'https://www.googleapis.com/auth/cloud-platform');
 const response=await fetch(endpoint,{method,redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{Authorization:'Bearer '+token,Accept:'application/json',...(spec?{'Content-Type':'application/json'}:{})},
  ...(spec?{body:JSON.stringify(spec)}:{})});
 const data=await response.json().catch(()=>({}));
 return{ok:response.ok,httpStatus:response.status,data};
}
const summary=t=>({id:t.id||null,name:t.name||null,disabled:t.disabled===true,autoEvent:Boolean(t.github?.push||t.github?.pullRequest||
 t.repositoryEventConfig?.push||t.repositoryEventConfig?.pullRequest||t.pubsubConfig||t.webhookConfig),
 approvalRequired:t.approvalConfig?.approvalRequired===true,gitSource:t.triggerTemplate?.branchName||t.github?.push?.branch||null});
async function inspect(){
 const c=await config();if(!c)return{configured:false,state:'not_configured',reason:'Informe projeto, região, conta de serviço, trigger ID e branch no cofre.'};
 try{
  const r=await request(c,'GET',url(c));
  if(!r.ok)return{configured:true,state:'unavailable',httpStatus:r.httpStatus,reason:'GET do trigger Cloud Build não autorizado ou indisponível.'};
  return{configured:true,state:'observed',projectId:c.project,region:c.region,branch:c.branch,trigger:summary(r.data),checkedAt:new Date().toISOString()};
 }catch{return{configured:true,state:'unavailable',reason:'Falha ao inspecionar trigger homologado.'}}
}
const CONFIRM={run:'EXECUTAR BUILD',enable:'ATIVAR AUTOMATICO',disable:'PAUSAR AUTOMATICO'};
async function control(action,confirmation){
 if(!Object.prototype.hasOwnProperty.call(CONFIRM,action)||confirmation!==CONFIRM[action])return{ok:false,status:400,reason:'Confirmação explícita incorreta.'};
 const c=await config();if(!c)return{ok:false,status:423,reason:'Trigger não configurado no cofre do Dev.'};
 try{
  // Prevent blind action on stale or replaced trigger.
  const pre=await request(c,'GET',url(c));
  if(!pre.ok||pre.data.id!==c.id)return{ok:false,status:503,reason:'Não foi possível confirmar a identidade do trigger na Google Cloud.'};
  const s=summary(pre.data);
  if(['enable','disable'].includes(action)&&!s.autoEvent)return{ok:false,status:409,reason:'Esse trigger não tem evento automático reconhecido. O controle automático não está disponível.'};
  if(action==='enable'&&!s.disabled)return{ok:true,status:200,reason:'Trigger já estava habilitado; nenhuma alteração executada.',trigger:s,changed:false};
  if(action==='disable'&&s.disabled)return{ok:true,status:200,reason:'Trigger já estava pausado; nenhuma alteração executada.',trigger:s,changed:false};
  const endpoint=action==='run'?url(c)+':run':url(c)+'?updateMask=disabled';
  const payload=action==='run'?{projectId:c.project,triggerId:c.id,source:{branchName:c.branch}}:{disabled:action==='disable'};
  const r=await request(c,action==='run'?'POST':'PATCH',endpoint,payload);
  if(!r.ok)return{ok:false,status:502,httpStatus:r.httpStatus,reason:'Google Cloud recusou a operação. Verifique IAM, região, branch e configuração do trigger.'};
  return{ok:true,status:200,changed:true,action,
   operationId:action==='run'?(r.data.name||null):null,
   trigger:action==='run'?s:summary(r.data),
   reason:action==='run'?'Cloud Build aceitou a execução. Isso NÃO significa build concluído ou publicação na loja.':action==='enable'?'Evento automático habilitado no trigger Cloud Build, não na loja.':'Evento automático pausado no trigger Cloud Build.'};
 }catch{return{ok:false,status:503,reason:'Falha de rede/assinatura na Google Cloud; nenhuma alteração confirmada.'}}
}
module.exports={inspect,control,CONFIRM};

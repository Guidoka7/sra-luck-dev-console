const crypto = require('crypto');
const { rest } = require('./supabase');

const CATALOG = {
  posthog: {
    name: 'PostHog · analytics da Sra. Luck',
    fields: [
      { key:'POSTHOG_PERSONAL_API_KEY', label:'Chave pessoal de leitura (phx_)', secret:true, format:'posthog-api-key' },
      { key:'POSTHOG_PROJECT_ID', label:'ID do projeto', secret:false, format:'project-id', placeholder:'604507' },
      { key:'POSTHOG_API_HOST', label:'Região da API', secret:false, format:'posthog-api-host', placeholder:'https://us.posthog.com' },
    ],
  },
  bi: {
    name: 'BI interno · RD Station, Conta Azul e n8n',
    setupOnly: true,
    description: 'Conexão exclusiva do BI. OAuth e coleta paginada disponíveis após configurar e autorizar. Indicadores ainda não ativados. Não reutiliza os tokens da importação de clientes. Não é uma conexão com o Microsoft Power BI.',
    fields: [
      { key:'BI_CONSOLE_BASE_URL', label:'BI · URL oficial deste Console (sem caminho)', secret:false, format:'https-url', placeholder:'https://sra-luck-dev-console-ten.vercel.app' },
      { key:'BI_AUTOMATION_TOKEN', label:'BI · Token exclusivo da automação (mínimo 32 caracteres)', secret:true, minLength:32 },
      { key:'BI_RD_CLIENT_ID', label:'RD Station · Client ID do BI', secret:false },
      { key:'BI_RD_CLIENT_SECRET', label:'RD Station · Client Secret do BI', secret:true },
      { key:'BI_CONTA_AZUL_CLIENT_ID', label:'Conta Azul · Client ID do BI', secret:false },
      { key:'BI_CONTA_AZUL_CLIENT_SECRET', label:'Conta Azul · Client Secret do BI', secret:true },
      { key:'BI_N8N_BASE_URL', label:'n8n · URL da instância', secret:false, format:'https-url', placeholder:'https://automacoes.sua-empresa.com' },
    ],
  },
  sra_luck: {
    name: 'Sra Luck',
    fields: [
      { key:'SRA_LUCK_BASE_URL', label:'URL do sistema', secret:false, placeholder:'https://sraluckapp.vercel.app' },
      { key:'SRA_LUCK_SERVICE_TOKEN', label:'Service Token M2M', secret:true },
    ],
  },
  github: {
    name: 'GitHub',
    fields: [
      { key:'GITHUB_TOKEN', label:'Token GitHub', secret:true },
      { key:'GITHUB_REPOSITORY', label:'Repositório principal', secret:false, placeholder:'Guidoka7/sra-luck-react' },
      { key:'GITHUB_CONSOLE_REPOSITORY', label:'Repositório Dev Console', secret:false, placeholder:'Guidoka7/sra-luck-dev-console' },
    ],
  },
  supabase_sra: {
    name: 'Supabase Sra Luck',
    fields: [
      { key:'SRA_SUPABASE_PROJECT_REF', label:'Project Ref', secret:false },
      { key:'SRA_SUPABASE_ACCESS_TOKEN', label:'Management API Token', secret:true },
    ],
  },
  supabase_dev_metrics: {
    name: 'Supabase Dev · métricas',
    fields: [
      { key:'DEV_SUPABASE_PROJECT_REF', label:'Project Ref', secret:false },
      { key:'DEV_SUPABASE_ACCESS_TOKEN', label:'Management API Token', secret:true },
    ],
  },
  cloudflare: {
    name: 'Cloudflare',
    fields: [
      { key:'CLOUDFLARE_ACCOUNT_ID', label:'Account ID', secret:false },
      { key:'CLOUDFLARE_API_TOKEN', label:'API Token', secret:true },
      { key:'CLOUDFLARE_WORKER_SCRIPT', label:'Worker Script', secret:false },
    ],
  },
  vercel: {
    name: 'Vercel',
    fields: [
      { key:'DEV_VERCEL_ACCESS_TOKEN', label:'Access Token', secret:true },
      { key:'DEV_VERCEL_PROJECT_ID', label:'Project ID · Dev Console', secret:false },
      { key:'DEV_VERCEL_TEAM_ID', label:'Team ID · Dev Console', secret:false },
      { key:'SRA_VERCEL_PROJECT_ID', label:'Project ID · Sra Luck', secret:false },
      { key:'SRA_VERCEL_TEAM_ID', label:'Team ID · Sra Luck', secret:false },
    ],
  },
  dev_ai: {
    name: 'IA do Dev',
    fields: [
      { key:'GEMINI_API_KEY', label:'Gemini API Key', secret:true },
      { key:'GEMINI_MODEL', label:'Modelo', secret:false, placeholder:'gemini-2.5-flash' },
    ],
  },
  mobile_firebase: {
    name:'Firebase · Android FCM (credencial técnica do Console)',
    description:'O React já contém Firebase Android. Esta credencial opcional permite diagnóstico independente no Dev; não copia nem modifica a conta de serviço do React.',
    fields:[
      {key:'MOBILE_FIREBASE_PROJECT_ID',label:'Firebase Project ID',secret:false},
      {key:'MOBILE_FIREBASE_SERVICE_ACCOUNT_JSON',label:'Conta de serviço FCM · JSON (somente Dev)',secret:true,format:'service-account-json'},
    ]
  },
  mobile_fcm_qa: {
    name:'Firebase · Dispositivo de homologação autorizado',
    description:'Autorização QA gerenciada exclusivamente pelo painel Firebase. Token criptografado, jamais retornado nas consultas.',
    fields:[
      {key:'MOBILE_FIREBASE_QA_DEVICE_SHA256',label:'Fingerprint legado, não utilizado para novos envios',secret:true,format:'sha256'},
      {key:'MOBILE_FIREBASE_QA_DEVICE_TOKEN',label:'Token FCM do aparelho QA autorizado',secret:true,minLength:32},
      {key:'MOBILE_FIREBASE_QA_DEVICES_JSON',label:'Registro de aparelhos QA',secret:true,minLength:32}
    ]
  },
  mobile_google_play: {
    name:'Google Play Developer API',
    fields:[
      {key:'MOBILE_PLAY_PACKAGE',label:'Android package ID',secret:false},
      {key:'MOBILE_PLAY_SERVICE_ACCOUNT_JSON',label:'Conta de serviço Play · JSON',secret:true,format:'service-account-json'},
    ]
  },
  mobile_app_store: {
    name:'App Store Connect API',
    fields:[
      {key:'MOBILE_APPLE_BUNDLE_ID',label:'iOS Bundle ID',secret:false},
      {key:'MOBILE_APPLE_ISSUER_ID',label:'Issuer ID (chave da equipe)',secret:false},
      {key:'MOBILE_APPLE_KEY_ID',label:'Key ID',secret:false},
      {key:'MOBILE_APPLE_PRIVATE_KEY',label:'Chave privada App Store Connect .p8',secret:true,format:'p8-private-key'},
    ]
  },
  mobile_google_cloud: {
    name:'Google Cloud Build · acompanhamento',
    fields:[
      {key:'MOBILE_GCLOUD_PROJECT_ID',label:'Google Cloud Project ID',secret:false},
      {key:'MOBILE_GCLOUD_LOCATION',label:'Cloud Build Location (ex.: southamerica-east1)',secret:false},
      {key:'MOBILE_GCLOUD_SERVICE_ACCOUNT_JSON',label:'Conta de serviço Cloud Build · JSON',secret:true,format:'service-account-json'},
      {key:'MOBILE_GCLOUD_TRIGGER_ID',label:'Trigger ID homologado (Cloud Build)',secret:false},
      {key:'MOBILE_GCLOUD_BUILD_BRANCH',label:'Branch de compilação manual (ex.: main)',secret:false},
    ]
  },
  scheduler: {
    name: 'Rotinas do Dev',
    fields: [
      { key:'CRON_SECRET', label:'Cron Secret', secret:true },
    ],
  },
};

const ALLOWED = new Map(Object.values(CATALOG).flatMap(g => g.fields.map(f => [f.key, f])));
let cache = new Map();
let cacheAt = 0;
const CACHE_MS = 30_000;

function keyBytes(){
  const source=String(process.env.DEV_SESSION_SECRET||'');
  if(source.length<32) throw new Error('DEV_SESSION_SECRET_REQUIRED_FOR_VAULT');
  return crypto.createHash('sha256').update('sra-luck-dev-connector-v1:').update(source).digest();
}
function encrypt(value){
  const iv=crypto.randomBytes(12);
  const cipher=crypto.createCipheriv('aes-256-gcm',keyBytes(),iv);
  const encrypted=Buffer.concat([cipher.update(String(value),'utf8'),cipher.final()]);
  return {value_cipher:encrypted.toString('base64'),iv:iv.toString('base64'),auth_tag:cipher.getAuthTag().toString('base64')};
}
function decrypt(row){
  const decipher=crypto.createDecipheriv('aes-256-gcm',keyBytes(),Buffer.from(row.iv,'base64'));
  decipher.setAuthTag(Buffer.from(row.auth_tag,'base64'));
  return Buffer.concat([decipher.update(Buffer.from(row.value_cipher,'base64')),decipher.final()]).toString('utf8');
}
function clearCache(){cache=new Map();cacheAt=0}
async function rows(){
  if(Date.now()-cacheAt<CACHE_MS&&cache.size)return cache;
  const list=await rest('dev_connector_secrets?select=name,value_cipher,iv,auth_tag,updated_by,updated_at',{method:'GET'});
  cache=new Map((list||[]).map(r=>[r.name,r])); cacheAt=Date.now(); return cache;
}
async function getSecret(name,{fallback=true}={}){
  if(!ALLOWED.has(name)) return fallback?String(process.env[name]||'').trim()||null:null;
  try{
    const row=(await rows()).get(name);
    if(row){const value=decrypt(row).trim();if(value)return value}
  }catch(_){}
  return fallback?String(process.env[name]||'').trim()||null:null;
}
async function saveSecret(name,value,actor){
  if(!ALLOWED.has(name)) throw Object.assign(new Error('Credencial técnica desconhecida.'),{status:400});
  const clean=String(value||'').trim();
  if(ALLOWED.get(name).minLength&&clean.length<ALLOWED.get(name).minLength)throw Object.assign(new Error('Use ao menos 32 caracteres aleatórios.'),{status:400});
  if(!clean) throw Object.assign(new Error('Informe o valor.'),{status:400});
  if(ALLOWED.get(name).format==='posthog-api-key'&&!/^phx_[A-Za-z0-9_-]+$/.test(clean))
    throw Object.assign(new Error('Use uma chave pessoal phx_ de leitura, nunca a chave pública phc_.'),{status:400});
  if(ALLOWED.get(name).format==='project-id'&&!/^\d{1,12}$/.test(clean))
    throw Object.assign(new Error('ID de projeto inválido.'),{status:400});
  if(ALLOWED.get(name).format==='posthog-api-host'&&!['https://us.posthog.com','https://eu.posthog.com'].includes(clean))
    throw Object.assign(new Error('Selecione a região US ou EU do PostHog.'),{status:400});
  if(ALLOWED.get(name).format==='sha256'&&!/^[a-f0-9]{64}$/.test(clean))
    throw Object.assign(new Error('Fingerprint SHA-256 inválido.'),{status:400});
  if(ALLOWED.get(name).format==='service-account-json'){
    let obj;try{obj=JSON.parse(clean)}catch{}
    if(!obj||obj.type!=='service_account'||!/^[a-z][a-z0-9-]{4,60}$/.test(String(obj.project_id||''))||
      !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(String(obj.client_email||''))||
      typeof obj.private_key!=='string'||!obj.private_key.includes((['-----BEGIN','PRIVATE','KEY-----'].join(' '))))
       throw Object.assign(new Error('Conta de serviço JSON inválida.'),{status:400});
  }
  if(ALLOWED.get(name).format==='p8-private-key'&&!(clean.startsWith(['-----BEGIN','PRIVATE','KEY-----'].join(' ')) && clean.includes(['-----END','PRIVATE','KEY-----'].join(' '))))
    throw Object.assign(new Error('Chave Apple .p8 inválida.'),{status:400});
  if(ALLOWED.get(name).format==='https-url'){
    let url;try{url=new URL(clean)}catch{}
    if(!url||url.protocol!=='https:'||url.username||url.password||url.search||url.hash)
      throw Object.assign(new Error('Informe uma URL HTTPS sem credenciais, parâmetros ou fragmento.'),{status:400});
  }
  const payload={name,...encrypt(clean),updated_by:String(actor||'dev'),updated_at:new Date().toISOString()};
  await rest('dev_connector_secrets?on_conflict=name',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(payload)});
  clearCache();
}
async function removeSecret(name){
  if(!ALLOWED.has(name)) throw Object.assign(new Error('Credencial técnica desconhecida.'),{status:400});
  await rest(`dev_connector_secrets?name=eq.${encodeURIComponent(name)}`,{method:'DELETE'});
  clearCache();
}
function mask(value){
  const s=String(value||'');if(!s)return'';if(s.length<=8)return '••••';return `•••• ${s.slice(-4)}`;
}
async function catalogStatus(){
  const stored=await rows().catch(()=>new Map());
  const groups=[];
  for(const [id,g] of Object.entries(CATALOG)){
    // QA token can only be enrolled/used through the audited Firebase route.
    if(id==='mobile_fcm_qa')continue;
    const fields=[];
    for(const f of g.fields){
      const row=stored.get(f.key);
      const env=String(process.env[f.key]||'').trim();
      let visible=null,masked='';
      if(row){
        try{const v=decrypt(row);masked=f.secret?mask(v):'';visible=f.secret?null:v}catch{masked='inválido'}
      }else if(env){
        masked=f.secret?mask(env):'';visible=f.secret?null:env;
      }
      fields.push({...f,configured:Boolean(row||env),source:row?'cofre_dev':env?'variavel_ambiente':'nao_configurado',masked,visible,updatedAt:row?.updated_at||null});
    }
    groups.push({id,name:g.name,fields,...(g.setupOnly?{setupOnly:true,description:g.description}: {})});
  }
  return groups;
}

module.exports={CATALOG,ALLOWED,getSecret,saveSecret,removeSecret,catalogStatus,clearCache};

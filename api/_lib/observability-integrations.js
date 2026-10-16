const { json, body, sameOrigin, methodNotAllowed } = require('./http');
const { requireSession, hasPermission } = require('./rbac');
const { getSecret } = require('./secrets');
const { rest, audit } = require('./supabase');

const HOSTS = new Set(['https://us.posthog.com', 'https://eu.posthog.com']);
const EVENTS = ['sra_luck_tela_aberta', 'sra_luck_login_resultado', 'sra_luck_falha_tecnica'];
// Consulta fixa e agregada: nenhum identificador de pessoa, URL ou conteúdo de evento.
const QUERY = "SELECT event, properties.ambiente AS ambiente, countIf(timestamp >= now() - INTERVAL 24 HOUR) AS total24h, max(timestamp) AS ultimo FROM events WHERE timestamp >= now() - INTERVAL 7 DAY AND properties.sistema = 'sra_luck' AND properties.ambiente IN ('producao', 'homologacao') AND event IN ('sra_luck_tela_aberta','sra_luck_login_resultado','sra_luck_falha_tecnica') GROUP BY event, ambiente LIMIT 20";
const labels = {
  nao_configurada: 'Não configurada', erro_configuracao: 'Configuração inválida',
  erro_autenticacao: 'Sem acesso à API', indisponivel: 'Consulta indisponível',
  sem_eventos: 'API conectada · sem eventos', homologacao: 'Somente homologação',
  desatualizada: 'Telemetria desatualizada', conectada: 'Operacional · verificada',
  sem_coletas: 'Sem coletas persistidas', proibida: 'Sem permissão',
};
function provider(id, nome, state, detalhes, extra = {}) {
  return { id, nome, grupo:'observabilidade', ativo:true, estado:state, estadoValidacao:state,
    statusLabel:labels[state] || state, conexaoLiveVerificada:state === 'conectada',
    credenciaisConfiguradas:false, ultimaVerificacao:null, latenciaMs:null, detalhes, ...extra };
}
function validDate(value, now = Date.now()) {
  if (typeof value !== 'string') return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && ms > 0 && ms <= now + 300000 ? new Date(ms).toISOString() : null;
}
function aggregateResults(rows, now = Date.now()) {
  if (!Array.isArray(rows)) throw new Error('INVALID_QUERY_RESULT');
  const metrics = [];
  for (const row of rows) {
    if (!Array.isArray(row) || !EVENTS.includes(row[0]) || !['producao','homologacao'].includes(row[1])) throw new Error('INVALID_QUERY_RESULT');
    const count = Number(row[2]), last = validDate(row[3], now);
    if (!Number.isSafeInteger(count) || count < 0 || !last) throw new Error('INVALID_QUERY_RESULT');
    metrics.push({evento:row[0],ambiente:row[1],total24h:count,ultimo:last});
  }
  const latest = (env) => metrics.filter(x=>x.ambiente === env).map(x=>x.ultimo).sort().at(-1) || null;
  const lastProd = latest('producao'), lastPreview = latest('homologacao');
  const state = !lastProd ? (lastPreview ? 'homologacao' : 'sem_eventos') :
    (now - Date.parse(lastProd) > 86400000 ? 'desatualizada' : 'conectada');
  return {metrics, lastProd, lastPreview, state};
}
async function posthogReport() {
  const start = Date.now();
  const [key, rawId, rawHost] = await Promise.all([
    getSecret('POSTHOG_PERSONAL_API_KEY'), getSecret('POSTHOG_PROJECT_ID'), getSecret('POSTHOG_API_HOST'),
  ]);
  const projectId = String(rawId || '604507').trim(), host = String(rawHost || 'https://us.posthog.com').replace(/\/$/,'');
  const base = provider('posthog','PostHog','nao_configurada',
    'Configure uma chave pessoal de leitura no cofre do Console. A chave pública phc_ do aplicativo não permite consultar eventos.',
    {projectId, apiConnected:false, metrics:null, lastProd:null, lastPreview:null, checkedAt:new Date().toISOString()});
  if (!/^\d{1,12}$/.test(projectId) || !HOSTS.has(host)) return {...base,estado:'erro_configuracao',estadoValidacao:'erro_configuracao',statusLabel:labels.erro_configuracao,detalhes:'Use o ID numérico do projeto e a região US ou EU do PostHog.'};
  base.projectUrl = host + '/project/' + projectId;
  if (!key) return base;
  base.credenciaisConfiguradas = true;
  const fail = (state, message, httpStatus) => ({...base,estado:state,estadoValidacao:state,statusLabel:labels[state],detalhes:message,httpStatus,latenciaMs:Date.now()-start});
  if (!/^phx_[A-Za-z0-9_-]+$/.test(key)) return fail('erro_configuracao','A leitura exige uma chave pessoal phx_ com acesso restrito ao projeto.');
  const request = async (path, options={}) => {
    const r = await fetch(host + path, {...options,redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer ' + key}});
    if (!r.ok) throw Object.assign(new Error('POSTHOG_HTTP_ERROR'),{httpStatus:r.status});
    return r.json();
  };
  try {
    const project = await request('/api/projects/' + projectId + '/');
    if (String(project.id) !== projectId) return fail('erro_configuracao','A API respondeu com um projeto diferente do configurado.');
    // Não reutilizar o resultado vazio anterior à primeira ingestão.
    const result = await request('/api/projects/' + projectId + '/query/',{method:'POST',body:JSON.stringify({query:{kind:'HogQLQuery',query:QUERY},refresh:'force_blocking',name:'Sra. Luck Dev Console - verificação PostHog'})});
    if (result.error || result.query_status?.error || result.query_status?.complete === false) return fail('indisponivel','A consulta do PostHog não foi concluída. Nenhum resultado anterior foi considerado atual.');
    const values = aggregateResults(result.results);
    const messages = {
      conectada:'API consultada e eventos de produção da Sra. Luck recebidos nas últimas 24 horas.',
      desatualizada:'A API responde, mas o último evento de produção tem mais de 24 horas. Isso pode indicar falta de uso ou interrupção da coleta.',
      homologacao:'A API responde, mas só há eventos de homologação nos últimos 7 dias. Produção ainda não comprovada.',
      sem_eventos:'A API responde, mas não retornou eventos da Sra. Luck nos últimos 7 dias. A instalação ainda não está comprovada.',
    };
    return {...base,...values,estado:values.state,estadoValidacao:values.state,statusLabel:labels[values.state],
      conexaoLiveVerificada:values.state==='conectada',apiConnected:true,
      ultimaVerificacao:new Date().toISOString(),latenciaMs:Date.now()-start,detalhes:messages[values.state]};
  } catch(e) {
    const auth = [401,403].includes(e.httpStatus);
    return fail(auth?'erro_autenticacao':'indisponivel',
      auth?'A chave não tem acesso ao projeto ou permissão de consulta. Revise os escopos de leitura.':'Não foi possível consultar o PostHog agora. Nenhuma métrica foi substituída por zero.',e.httpStatus || null);
  }
}
async function guardianReport() {
  const start = Date.now(), checkedAt = new Date().toISOString();
  const base = provider('guardian','Guardian','sem_coletas','Nenhuma coleta do Guardian foi comprovada.',
    {checkedAt,history:null,incidents:null,sources:null,lastRunAt:null});
  try {
    const [rows, incidents, sources, cron] = await Promise.all([
      rest('dev_infra_scans?source=eq.guardian&select=source,status,observed_at&order=observed_at.desc&limit=12',{method:'GET'}),
      rest('dev_incidents?source=eq.infrastructure&status=in.(open,investigating,reopened)&select=id,title,severity,status,last_seen_at&order=last_seen_at.desc&limit=50',{method:'GET'}),
      rest('dev_infra_scans?select=source,status,observed_at&order=observed_at.desc&limit=60',{method:'GET'}),
      getSecret('CRON_SECRET'),
    ]);
    if (!Array.isArray(rows) || !Array.isArray(incidents) || !Array.isArray(sources)) throw new Error('INVALID_GUARDIAN_RESULT');
    const history = rows.filter(x=>x.source==='guardian' && validDate(x.observed_at)).map(x=>({status:x.status,observedAt:validDate(x.observed_at)}));
    const lastRunAt = history[0]?.observedAt || null;
    const ageHours = lastRunAt ? Math.max(0,(Date.now()-Date.parse(lastRunAt))/3600000) : null;
    const state = ageHours == null ? 'sem_coletas' : ageHours >= 27 ? 'desatualizada' : 'conectada';
    const latest = [];
    for (const row of sources) if (typeof row.source==='string' && !latest.some(x=>x.source===row.source)) latest.push({source:row.source,status:row.status,observedAt:validDate(row.observed_at)});
    return {...base,credenciaisConfiguradas:true,estado:state,estadoValidacao:state,statusLabel:labels[state],
      conexaoLiveVerificada:state==='conectada',ultimaVerificacao:checkedAt,latenciaMs:Date.now()-start,
      lastRunAt,ageHours,history,incidents:incidents.map(x=>({id:x.id,title:x.title,severity:x.severity,status:x.status,lastSeenAt:validDate(x.last_seen_at)})),
      incidentsLimited:incidents.length===50,sources:latest,
      schedulerCredentialConfigured:Boolean(cron),schedule:'Diária · 11:00 UTC (08:00 Brasília)',
      detalhes:state==='sem_coletas'?'Nenhuma coleta persistida do Guardian foi encontrada. Outras fontes não comprovam execução do Guardian.':
        state==='desatualizada'?'A última coleta persistida tem mais de 27 horas. Verifique o agendador ou execute uma varredura.':
        'Coleta persistida do Guardian encontrada nas últimas 27 horas. O estado dos recursos monitorados é mostrado separadamente.'};
  } catch {
    return {...base,estado:'indisponivel',estadoValidacao:'indisponivel',statusLabel:labels.indisponivel,
      detalhes:'Não foi possível consultar as evidências do Guardian. Histórico e incidentes permanecem desconhecidos.',latenciaMs:Date.now()-start};
  }
}
async function report(actor) {
  const [posthog, guardian, history] = await Promise.all([posthogReport(),
    hasPermission(actor,'infrastructure.view')?guardianReport():provider('guardian','Guardian','proibida','Seu perfil não permite consultar infraestrutura.'),
    hasPermission(actor,'audit.view')?rest('dev_audit_logs?action=in.(observability.verify,infra.guardian.scan,connector_secret.save,connector_secret.remove)&select=action,resource_id,created_at&order=created_at.desc&limit=60',{method:'GET'}).catch(()=>null):Promise.resolve(null)]);
  return {ok:true,generatedAt:new Date().toISOString(),integracoes:[posthog,guardian],
    history:Array.isArray(history)?history.filter(x=>['observability.verify','infra.guardian.scan'].includes(x.action)||String(x.resource_id||'').startsWith('POSTHOG_')).map(x=>({action:x.action,resourceId:x.resource_id,createdAt:validDate(x.created_at)})):null,
    podeConfigurar:hasPermission(actor,'connectors.manage'),podeExecutarGuardian:hasPermission(actor,'agents.run')};
}
async function handler(req,res) {
  if (!['GET','POST'].includes(req.method)) return methodNotAllowed(res,['GET','POST']);
  if (req.method==='POST' && !sameOrigin(req)) return json(res,403,{erro:'Origem não autorizada.',codigo:'ORIGIN_DENIED'});
  const actor = await requireSession(req,res,'integrations.view'); if (!actor) return;
  try {
    if (req.method==='POST') {
      const input = await body(req);
      if (input.action!=='verify') return json(res,400,{erro:'Ação desconhecida.'});
    }
    const data = await report(actor);
    if (req.method==='POST') await audit({actor_user_id:actor.id,action:'observability.verify',resource:'integrations',
      details:{states:data.integracoes.map(x=>({id:x.id,state:x.estado}))}});
    return json(res,200,data);
  } catch {
    return json(res,503,{ok:false,erro:'Consulta de observabilidade indisponível.',codigo:'OBSERVABILITY_UNAVAILABLE'});
  }
}
module.exports = { handler, posthogReport, guardianReport, aggregateResults, validDate, QUERY };

'use strict';
// Per-node operational contracts. A shared endpoint may feed different checks;
// an HTTP 200 or configured credential alone never certifies a business flow.
const read=(id,label,path,shape,focus)=>({id,label,path,shape,focus});
const R={
 ready:read('ready','Prontidão do aplicativo','/api/ready','ready'),
 authBoundary:{...read('authBoundary','Sessão anônima sem autenticação','/api/cliente/session','unauthorized'),expectedStatus:200},
 app:read('app','Acessos, bloqueios e dispositivos','/api/admin/monitoramento-app','object'),
 rules:read('rules','Regras operacionais em vigor','/api/admin/regras-operacionais','rules'),
 clients:read('clients','Cadastro e situação dos contratos','/api/admin/clientes','array:clientes'),
 central:read('central','Filas da jornada cirúrgica','/api/admin/central/visao-geral','object'),
 agenda:read('agenda','Datas e vagas da agenda','/api/admin/datas','array:datas'),
 appointments:read('appointments','Vínculos entre clientes e agendamentos','/api/admin/clientes-agendamentos','array:agendamentos'),
 forecast:read('forecast','Previsões de elegibilidade financeira','/api/admin/previsao-liberacoes','object'),
 staff:read('staff','Equipe e responsáveis','/api/admin/staff','object'),
 storage:read('storage','Armazenamento de documentos','/api/admin/monitoramento-storage','object'),
 overview:read('overview','Indicadores administrativos','/api/admin/visao-geral','object'),
 summary:read('summary','Valores e evolução financeira','/api/admin/financeiro/resumo','object:kpis'),
 receivables:read('receivables','Parcelas, vencimentos e recebíveis','/api/admin/financeiro/recebiveis?pagina=1&limite=100','array:itens'),
 received:read('received','Recebimentos confirmados','/api/admin/financeiro/recebidos','array:itens'),
 reconciliation:read('reconciliation','Conciliação bancária','/api/admin/financeiro/conciliacao','availability'),
 validations:read('validations','Comprovantes aguardando conferência','/api/admin/financeiro/validacoes','array:itens'),
 debtors:read('debtors','Funis financeiros e campanhas','/api/admin/financeiro/clientes','array:itens'),
 notifications:read('notifications','Automação e canais de notificação','/api/admin/notificacoes/automacao','object'),
 batches:read('batches','Segmentação, lotes e limites de envio','/api/admin/notificacoes/lotes/config','object:config'),
 catalog:read('catalog','Funções configuráveis dos provedores','/api/admin/integrations/catalogo','array:integracoes'),
 providers:read('providers','Estado individual das integrações','/api/admin/integrations/status','array:integracoes'),
 rdOptions:read('rdOptions','Funis, etapas, origens e responsáveis do RD','/api/admin/integrations/rd-station/opcoes','object'),
 rdImports:read('rdImports','Histórico e cobertura das importações RD','/api/admin/integrations/rd-station/importacoes','object'),
 config:read('config','Identidade e orçamento do aplicativo','/api/admin/configuracoes','object:configuracoes'),
 marketingGate:read('marketingGate','Proteção do Marketing','/api/admin/marketing-acesso/config','marketingGate'),
 marketingMap:read('marketingMap','Contratos com localização e canal','/api/admin/marketing/vendas-mapa?ano={year}','array:pontos'),
 marketingSales:read('marketingSales','Fonte, campanha e fechamento das vendas','/api/admin/marketing/vendas-relatorio?ano={year}','array:registros'),
 marketingAnnual:read('marketingAnnual','Calendário anual, entradas e liberações','/api/admin/marketing/anual?ano={year}','array:meses'),
 bi:read('bi','Recepção e estado do dataset de BI','/api/admin/bi/overview','object'),
 errors:read('errors','Erros do app e Admin','/api/admin/monitoramento-erros?limite=100','object'),
 diagnostic:read('diagnostic','Estrutura e dependências do banco','/api/admin/diagnostico','object')
};
const ruleFields={
 appExigeParcela:{label:'Exigir cadastro financeiro para acesso',type:'boolean'},
 appExigeProcedimento:{label:'Exigir procedimento definido para acesso',type:'boolean'},
 prazoLiberacaoDiasUteis:{label:'Prazo da liberação após termos e quitação (dias úteis)',type:'number',min:1,max:30,step:1},
 tetoMensalOperacional:{label:'Teto mensal de liberações (R$)',type:'number',min:1,max:100000000,step:.01},
 percentual12a24x:{label:'Parcelas pagas mínimas — 12x, 18x e 24x (%)',type:'number',min:1,max:100,step:.01},
 percentual36x:{label:'Parcelas pagas mínimas — 36x (%)',type:'number',min:1,max:100,step:.01},
 percentual48a72x:{label:'Parcelas pagas mínimas — 48x, 60x e 72x (%)',type:'number',min:1,max:100,step:.01}
};
const settings={
 access:{title:'Requisitos de acesso ao app',read:R.rules.path,path:R.rules.path,method:'POST',container:'regras',permission:'sra.admin.write',keys:['appExigeParcela','appExigeProcedimento']},
 eligibility:{title:'Elegibilidade por plano',read:R.rules.path,path:R.rules.path,method:'POST',container:'regras',permission:'sra.admin.write',keys:['percentual12a24x','percentual36x','percentual48a72x']},
 release:{title:'Prazo e limite financeiro',read:R.rules.path,path:R.rules.path,method:'POST',container:'regras',permission:'sra.admin.write',keys:['prazoLiberacaoDiasUteis','tetoMensalOperacional']},
 notifications:{title:'Automação financeira de notificações',
   read:R.notifications.path,path:R.notifications.path,method:'PATCH',
   container:'config',permission:'notifications.manage',
   warning:'A ativação pode gerar envios pela rotina programada. Revise os destinatários e a estratégia de cobrança antes de salvar.',
   fields:[
    {key:'atraso_habilitado',column:'atraso_habilitado',label:'Habilitar avisos automáticos de atraso',type:'boolean'},
    {key:'frequencia_atraso_horas',column:'frequencia_atraso_horas',label:'Intervalo mínimo entre avisos (horas)',type:'number',min:1,max:720,step:1},
    {key:'max_tentativas',column:'max_tentativas',label:'Tentativas máximas por processamento',type:'number',min:1,max:10,step:1},
    {key:'atraso_recorrente_intervalo_dias',column:'atraso_recorrente_intervalo_dias',label:'Recorrência de atraso (dias)',type:'number',min:1,max:30,step:1}
   ]},
 budget:{title:'Orçamento mensal do painel',read:R.config.path,path:R.config.path,method:'PATCH',container:'configuracoes',permission:'agents.configure',fields:[{key:'metaOrcamentoMensal',column:'meta_orcamento_mensal',label:'Orçamento mensal (R$)',type:'number',min:0,max:1000000000,step:.01}]},
 theme:{title:'Identidade visual do aplicativo',read:R.config.path,path:R.config.path,method:'PATCH',container:'configuracoes',permission:'agents.configure',fields:[{key:'temaCorPrimaria',column:'tema_cor_primaria',label:'Cor principal',type:'color'},{key:'temaCorSecundaria',column:'tema_cor_secundaria',label:'Cor secundária',type:'color'},{key:'temaCorDestaque',column:'tema_cor_destaque',label:'Cor de destaque',type:'color'}]}
};
for(const v of Object.values(settings))if(v.keys)v.fields=v.keys.map(key=>({key,column:key,...ruleFields[key]}));
const SPEC={};
function node(id,title,probes,functions,options={}){SPEC[id]={title,feature:title,reads:probes.map(k=>R[k]),functions,scope:'technical',...options}}
node('cliente','Experiência da cliente',['ready','app','rules'],['Consultar acesso e bloqueios','Conferir requisitos de entrada'],{settings:'access'});
node('cliente-login','Login e perfil',['app','rules','authBoundary'],['Configurar requisitos de acesso','Identificar bloqueios de sessão'],{settings:'access',kind:'feature',acceptance:'Login, expiração e isolamento entre duas contas de teste.'});
node('cliente-contrato','Contratos e parcelas',['clients','receivables'],['Conferir cadastro financeiro','Consultar parcelas e vencimentos'],{page:'financeiro.html'});
node('cliente-jornada','Jornada e agenda',['central','appointments'],['Consultar filas de termos e cirurgia','Conferir agendamento e vínculo com cliente'],{page:'jornada-v46.html'});
node('cliente-liberacao','Elegibilidade para cirurgia',['rules','forecast'],['Conferir percentual por plano','Consultar previsão de elegibilidade'],{settings:'eligibility'});
node('cliente-notificacoes','Mensagens da cliente',['notifications','batches'],['Consultar canais e elegibilidade','Configurar segmentação e limites'],{page:'notificacoes.html',settings:'notifications'});
node('admin','Operação administrativa',['overview','clients','staff'],['Consultar cadastros e responsáveis','Acompanhar pendências operacionais']);
node('admin-clientes','Clientes e pré-cadastro',['clients','rdImports'],['Conferir cadastros sem financeiro','Revisar importações e duplicidades']);
node('admin-comercial','Comercial e SDR',['rdOptions','staff'],['Consultar funis, etapas e responsáveis','Configurar origem e campos por funil'],{editor:'rd_station'});
node('admin-agenda','Agenda e liberações',['agenda','central','rules'],['Consultar disponibilidade e filas','Configurar prazo e teto de liberação'],{settings:'release',page:'jornada-v46.html'});
node('admin-atendimento','Atendimento e documentos',['storage','config'],['Verificar armazenamento de comprovantes','Consultar configuração do atendimento'],{page:'configuracoes-sra.html'});
node('admin-metricas','Indicadores administrativos',['overview','summary'],['Consultar KPIs da operação','Conferir período e origem dos valores']);
node('financeiro','Financeiro e cobrança',['summary','validations','rules'],['Consultar recebimentos e vencidos','Revisar comprovantes','Configurar limite operacional'],{settings:'release'});
node('fin-contas','Contas a receber',['receivables','summary'],['Consultar parcelas pendentes','Verificar vencimento e saldo'],{page:'financeiro.html'});
node('fin-ca','Conta Azul — leitura',['providers','catalog'],['Testar OAuth da Conta Azul','Configurar sincronização de recebimentos'],{provider:'conta_azul',editor:'conta_azul'});
node('fin-conciliacao','Conciliação e divergências',['reconciliation','validations'],['Consultar disponibilidade da conciliação','Revisar comprovantes pendentes'],{page:'financeiro.html'});
node('fin-liberacao','Regras de liberação',['rules','central'],['Configurar elegibilidade por plano','Conferir termos, quitação e prazo'],{settings:'eligibility'});
node('fin-campanhas','Campanhas de cobrança',['debtors','batches'],['Consultar funis de inadimplência','Configurar segmentos e teto de envio'],{page:'notificacoes.html',settings:'notifications'});
node('console','Dev Console',[],['Consultar banco técnico e sessão','Verificar conectores autorizados']);
node('dev-overview','Visão geral técnica',[],['Consultar banco técnico','Acompanhar saúde dos coletores']);
node('dev-drawers','Configuração das integrações',['catalog'],['Abrir editor específico do provedor','Conferir funções realmente implementadas'],{page:'integracoes.html'});
node('dev-health','Logs e observabilidade',['errors'],['Consultar erros por rota','Conferir atualização das métricas']);
node('dev-secrets','Credenciais e conexões',[],['Conferir metadados do cofre','Configurar conexão no gerenciador protegido'],{page:'conexoes.html'});
node('dev-deploy','Ambientes e deploy',[],['Consultar versão e deployments','Comparar SHA e ambiente do projeto']);
node('infra','Infraestrutura e dados',[],['Conferir frescor dos scans','Consultar recursos e dependências']);
node('infra-git','GitHub e branches',[],['Consultar workflows por SHA','Abrir logs de CI e branches']);
node('infra-vercel','Vercel e deploy',[],['Consultar deployments do projeto','Conferir status, branch e SHA implantado']);
node('infra-supabase','Supabase e políticas',['diagnostic'],['Consultar RAM, disco e conexões','Conferir resposta do banco e métricas']);
node('infra-backup','Backup e restauração',['diagnostic'],['Consultar estrutura do banco','Abrir roteiro de restauração isolada'],{acceptance:'Restaurar um backup em banco isolado e conferir integridade, contagens e arquivos.'});
node('infra-jobs','Agendadores e filas',[],['Conferir última execução persistida','Identificar coletores atrasados']);
node('integracoes','Integrações externas',['providers','catalog'],['Conferir cada provedor','Abrir funções configuráveis do catálogo']);
node('int-rd','RD Station CRM',['rdOptions','rdImports'],['Configurar funis, etapas e campos','Revisar paginação e importações'],{provider:'rd_station',editor:'rd_station'});
node('int-ca','Conta Azul',['catalog'],['Testar conexão OAuth','Configurar sincronização e conciliação'],{provider:'conta_azul',editor:'conta_azul'});
node('int-meta','Meta Ads',['providers'],['Conferir existência do conector Meta','Configurar credencial apenas se houver contrato do provedor'],{provider:'meta_ads'});
node('int-google','Agenda Google',['providers'],['Conferir existência do conector de agenda','Validar leitura e sincronização de eventos'],{provider:'google_calendar'});
node('int-gemini','IA Gemini e automações',['catalog'],['Testar conexão da Gemini','Configurar modelo e instruções por função'],{provider:'gemini',editor:'gemini',kind:'feature'});
node('marketing','Marketing evolutivo',['marketingGate','marketingAnnual','marketingMap','rdOptions','forecast'],['Conferir acesso protegido','Consultar previsão e cobertura territorial'],{settings:'theme'});
node('mkt-mapa','Mapa territorial',['marketingMap'],['Consultar pontos com localização comprovada','Conferir cobertura de UF, cidade e canal']);
node('mkt-atribuicao','Fonte e campanha',['marketingSales','rdOptions','rdImports'],['Conferir origem real das vendas','Configurar campos de atribuição do RD'],{editor:'rd_station'});
node('mkt-roi','Investimento por região',['marketingSales','providers'],['Conferir integração de campanhas','Configurar orçamento mensal'],{provider:'meta_ads',settings:'budget'});
node('mkt-forecast','Previsão anual',['marketingAnnual','rules','forecast','summary'],['Consultar os 12 meses do ano','Conferir entradas e liberações previstas'],{settings:'release'});
node('mkt-funil','Funil e oportunidades',['rdOptions','rdImports'],['Configurar funil e etapas elegíveis','Revisar cobertura da importação'],{editor:'rd_station'});
node('bi','BI e auditoria',['bi'],['Conferir recepção do dataset','Abrir conexão exclusiva do BI']);
node('bi-pipeline','Pipeline e ingestão BI',['bi'],['Consultar recepção da fonte','Configurar OAuth e coleta no BI'],{kind:'bi'});
node('bi-modelagem','Modelo e medidas',['bi'],['Consultar disponibilidade de modelagem','Abrir mapeamento de dados do BI'],{acceptance:'Comparar medidas com dataset oficial e reconciliar campos e filtros.'});
node('bi-reunioes','Reuniões comprovadas',['bi','rdOptions'],['Consultar fonte de reuniões','Configurar campos e etapas da coleta BI']);
node('bi-financeiro','Recebidos em atraso',['received','bi'],['Conferir recebimentos confirmados','Reconciliar dataset financeiro com fonte oficial']);
node('bi-qualidade','Qualidade dos dados',['bi','diagnostic'],['Conferir disponibilidade do dataset','Consultar diagnóstico estrutural']);
node('mobile','Android, iOS e push',[],['Consultar provedores mobile','Configurar Firebase e lojas no cofre']);
node('mob-android','Android APK',[],['Consultar versão e tracks da Play Store','Configurar package e conta de serviço'],{acceptance:'Instalar APK real, autenticar, atualizar e conferir fluxo completo no dispositivo.'});
node('mob-update','Atualização no aplicativo',[],['Consultar builds e trigger configurado','Conferir nova versão e atualização no aparelho']);
node('mob-ios','iPhone e TestFlight',[],['Consultar versões App Store Connect','Configurar bundle ID e credencial da equipe'],{acceptance:'Instalar pelo TestFlight e conferir login, navegação, versão e push em iPhone real.'});
node('mob-push','Push nativo e Web Push',['providers'],['Conferir Firebase e Web Push','Validar token de aparelho sem envio em massa'],{provider:'web_push',acceptance:'Receber uma notificação no aparelho QA e comprovar destinatário e deduplicação.'});
node('mob-biometria','Biometria e sessão',['rules','app'],['Conferir requisitos do login','Verificar contrato de passkey no app'],{kind:'auth',acceptance:'Cadastrar e usar passkey em aparelho real; indisponível sem contrato no React.'});
node('seguranca','Segurança e acesso',['diagnostic','staff'],['Consultar estrutura e responsáveis','Conferir papéis técnicos e auditoria']);
node('sec-sessoes','Sessões e papéis',[],['Consultar papéis e permissões efetivas','Conferir isolamento entre perfis'],{kind:'rbac'});
node('sec-rls','RLS, proxy e rotas',['diagnostic'],['Consultar diagnóstico estrutural','Conferir evidências de políticas de acesso'],{acceptance:'Executar testes negativos com tokens anon/authenticated de QA; service role não comprova RLS.'});
node('sec-segredos','Tokens e credenciais',[],['Conferir presença e origem das chaves','Abrir cofre com credenciais mascaradas']);
node('sec-auditoria','Logs e rastreabilidade',[],['Consultar persistência dos eventos','Conferir ator, rota e carimbo de tempo']);
node('sec-privacidade','Privacidade e documentos',['storage','config'],['Conferir armazenamento e canais','Revisar retenção e acesso aos documentos'],{acceptance:'Revisar consentimento, retenção e acesso mínimo com o responsável.'});
node('roadmap','Estabilização e entregas',[],['Conferir cobertura dos 66 módulos','Consultar falhas e testes pendentes']);
node('roadmap-checklist','Checklist operacional',[],['Conferir módulos com contrato verificado','Abrir pendências com evidência por fonte']);
node('roadmap-qa','Testes ponta a ponta',[],['Executar verificação dos contratos','Identificar cenários funcionais ainda pendentes']);
node('roadmap-hml','Homologação controlada',[],['Executar relatório autenticado','Conferir ambiente e horário das fontes']);
node('roadmap-riscos','Riscos prioritários',['errors'],['Consultar falhas por rota','Priorizar bloqueios de acesso e integração']);
node('roadmap-aceite','Critério de conclusão',[],['Conferir evidências por módulo','Distinguir contrato de QA funcional']);
for(const spec of Object.values(SPEC)){
 spec.next=spec.acceptance||'Conferir '+spec.title.toLowerCase()+' no ambiente de QA, registrar o resultado após recarregar e validar os cenários de erro.';
 if(spec.settings)spec.configuration=settings[spec.settings];
}
function shapeMatches(data,shape){
 if(!data||typeof data!=='object'||Array.isArray(data))return false;
 if(shape==='unauthorized')return data.autenticado===false||typeof data.erro==='string';
 if(shape==='ready')return data.ok===true&&data.checks?.database===true;
 if(shape==='rules')return data.regras&&Object.keys(ruleFields).every(key=>typeof data.regras[key]===(ruleFields[key].type==='boolean'?'boolean':'number'));
 if(shape==='marketingGate')return typeof data.configurada==='boolean';
 if(shape==='availability')return typeof data.disponivel==='boolean';
 const [type,key]=shape.split(':');const value=key?data[key]:data;
 return type==='array'?Array.isArray(value):value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length>0;
}
module.exports={SPEC,R,settings,shapeMatches};

/* Resumos explicativos sem IA: baseados apenas em evidências recebidas do backend. */
(function(root){
'use strict';
const ST={
  conectada:['Conexão validada','A última consulta confirmou a conexão, mas não garante todas as operações.','ok'],
  nao_configurada:['Configuração pendente','Faltam credenciais ou parâmetros para realizar a verificação.','warn'],
  credenciais_salvas:['Credenciais cadastradas','Credenciais presentes; ainda não existe comprovação de conexão funcionando.','warn'],
  credenciais_presentes:['Credenciais cadastradas','A presença da chave não comprova conectividade.','warn'],
  aguardando_validacao:['Validação pendente','É necessário executar um teste autenticado para confirmar a integração.','warn'],
  planejada:['Ainda não disponível','Esta integração não teve funcionamento comprovado.','neutral'],
  planejado:['Ainda não disponível','Ainda não foi implementada ou homologada.','neutral'],
  indisponivel:['Consulta indisponível','Não foi possível confirmar a situação do provedor nesta consulta.','warn'],
  erro_autenticacao:['Autenticação recusada','Verifique a credencial e as permissões do provedor.','bad'],
  erro_configuracao:['Configuração com problema','Revise os parâmetros exigidos pelo provedor.','bad'],
  sem_coletas:['Sem dados recentes','A coleta não foi comprovada. Não é possível afirmar que o serviço esteja saudável.','warn'],
  desatualizada:['Dados desatualizados','O último dado não permite concluir o estado atual.','warn'],
  sem_eventos:['Sem eventos recebidos','A conexão de API não comprova envio nem recebimento de eventos.','warn'],
  homologacao:['Em homologação','Há recursos que ainda exigem testes antes da utilização real.','warn'],
  base_incompleta:['Informações incompletas','A conexão ainda não possui dados suficientes para funcionar com segurança.','bad'],
  firebase_autenticado:['Autenticação FCM validada','Credencial Google autenticada. O envio e a entrega no celular ainda não foram comprovados.','warn'],
  firebase_pendente:['Firebase sem autenticação confirmada','A configuração existe, mas ainda faltam credenciais válidas ou testes de autenticação.','warn'],
  firebase_erro:['Firebase não autenticado','A verificação OAuth falhou. Confira conta de serviço, IAM e projeto.','bad'],
  firebase_indisponivel:['Firebase sem dados atuais','Não foi possível verificar o serviço nesta consulta. Nenhum estado foi presumido.','warn'],
  firebase_nao_configurado:['Firebase não configurado','Cadastre Project ID e conta de serviço FCM no cofre técnico para validar a conexão.','warn']
};
const text=x=>typeof x==='string'?x.slice(0,350):'';
function summary(x){
 const state=ST[x?.estadoValidacao]||ST[x?.estado]||null;
 const title=state?.[0]||'Situação ainda não interpretada';
 const description=state?.[1]||'Consulte o histórico e execute uma verificação para obter mais informações.';
 const tone=state?.[2]||'neutral';
 const last=typeof x?.ultimaVerificacao==='string'&&Number.isFinite(Date.parse(x.ultimaVerificacao))?x.ultimaVerificacao:null;
 return {title,description,tone,last,detail:text(x?.detalhes)};
}
function normalizeFirebase(result){
 const p=result?.providers?.firebase;
 if(!p || typeof p!=='object' || Array.isArray(p))return {
  id:'firebase',nome:'Firebase Cloud Messaging',grupo:'comunicacao',estado:'firebase_indisponivel',
  ativo:false,conexaoLiveVerificada:false,credenciaisConfiguradas:false,ultimaVerificacao:null,
  detalhes:'A consulta autenticada ao Firebase não retornou uma situação verificável.',
  mobileState:null
 };
 const state=p.state==='authenticated'&&p.auth==='verified'?'firebase_autenticado':
  p.state==='error'?'firebase_erro':p.state==='not_configured'?'firebase_nao_configurado':'firebase_pendente';
 return {
  id:'firebase',nome:'Firebase Cloud Messaging',grupo:'comunicacao',estado:state,ativo:false,
  conexaoLiveVerificada:false,credenciaisConfiguradas:p.configured===true,
  ultimaVerificacao:typeof p.checkedAt==='string'&&Number.isFinite(Date.parse(p.checkedAt))?p.checkedAt:null,
  detalhes:text(p.reason)||'Diagnóstico de autenticação do Firebase; não demonstra entrega de push.',
  mobileState:p.state||null,projectId:typeof p.projectId==='string'?p.projectId.slice(0,70):null,
  notificationDelivery:'unverified'
 };
}
function testMessage(r){
 if(!r?.ok){
  const code=text(r?.data?.codigo||r?.data?.code);
  const detail=text(r?.data?.erro||r?.error);
  return {good:false,text:'Não foi possível confirmar o serviço nesta tentativa.'+
   (detail?' '+detail:'')+(code?' ('+code+')':'')};
 }
 const d=r.data||{},actual=d.resultado||d;
 if(actual.conectado===true||actual.auth==='verified'){
  return {good:true,text:'Autenticação confirmada pelo provedor. Isso não comprova todas as funcionalidades nem a entrega de notificações.'};
 }
 if(actual.conectado===false||actual.ok===false)return {
  good:false,text:'O provedor respondeu, mas a conexão não foi aprovada. Confira credenciais, permissões e informações do teste.'
 };
 return {good:false,text:'A consulta foi recebida, mas não apresentou confirmação explícita de conectividade. Consulte o histórico para conferir.'};
}
const api={summary,normalizeFirebase,testMessage};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.DCIntegrationReports=api;
})(typeof window!=='undefined'?window:undefined);

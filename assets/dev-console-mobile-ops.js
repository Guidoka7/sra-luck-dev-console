/* Android/iOS control center: provider responses + encrypted vault editor.
 * All fields are generated from the backend catalog. Existing secrets are never read/filled.
 */
(()=>{
'use strict';
const labels={firebase:'Firebase · Notificações FCM',play:'Google Play · Revisão e versões',apple:'App Store Connect · Revisão e versões',cloud:'Google Cloud Build · Compilações'};
const guides={
 firebase:{url:'https://console.firebase.google.com/',title:'Configurar diagnóstico FCM',steps:[
 'No Firebase da Sra. Luck, abra Configurações do projeto e confirme o project ID sra-luck.',
 'No Google Cloud do mesmo projeto, habilite Firebase Cloud Messaging API (V1).',
 'Crie uma identidade técnica com permissão de envio FCM restrita ao projeto; salve o JSON somente no cofre do Dev.',
 'Abra o teste validate_only com token de um aparelho QA. Esse teste NÃO confirma entrega; depois faça QA em aparelho real.']},
 play:{url:'https://play.google.com/console/',title:'Autorizar Google Play',steps:[
 'No Play Console, confirme o package ID definitivo antes de publicar.',
 'Vincule uma conta de serviço Google Cloud na seção de acesso à API da Play e dê as permissões mínimas para consultar faixas.',
 'Cadastre o JSON da conta de serviço no cofre Dev; a consulta usa uma edição temporária não publicada.',
 'Revise a trilha interna e produção, com estado oficial da API. Sem app publicado, não há versões reais para exibir.']},
 apple:{url:'https://appstoreconnect.apple.com/access/api',title:'Autorizar App Store Connect',steps:[
 'Confirme o Bundle ID no Apple Developer / App Store Connect.',
 'Crie uma chave App Store Connect API com acesso mínimo de leitura às versões.',
 'Cadastre Issuer ID, Key ID e chave privada .p8 no cofre Dev. Nunca cole o .p8 em logs.',
 'Depois de autenticada, a aba mostra estados oficiais como WAITING_FOR_REVIEW ou IN_REVIEW.']},
 cloud:{url:'https://console.cloud.google.com/cloud-build/triggers',title:'Configurar builds e disparos',steps:[
 'Selecione o projeto Google Cloud e a região do Cloud Build.',
 'Configure conta de serviço e permissões mínimas para listar builds e consultar o trigger.',
 'Cadastre o Trigger ID e a branch de compilação; privilégios adicionais são necessários para executá-lo/pausá-lo.',
 'Modo automático refere-se SOMENTE ao trigger Cloud Build. Publicação na loja requer pipeline, assinatura e revisão separados.']}
};
const vault={firebase:'mobile_firebase',play:'mobile_google_play',apple:'mobile_app_store',cloud:'mobile_google_cloud'};
const esc=s=>window.DC.esc(s);
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
function state(x){return {authenticated:'OAuth validado (envio não testado)',observed:'Dados oficiais recebidos',not_configured:'Não conectado ao Dev',no_app:'Aplicativo não localizado',error:'Consulta ou autenticação falhou',unverified:'Sem evidência'}[x]||'Sem evidência'}
function row(container,k,v){const d=el('div','ops-mobile-row');d.append(el('span','',k),el('strong','',v==null?'—':String(v)));container.append(d)}
function provider(name,p,root){
 const section=el('section','ops-mobile-provider');
 const header=el('div','ops-mobile-provider-head');
 if(name==='firebase'){const mark=el('img','ops-mobile-firebase-mark');mark.src='assets/logos/firebase.svg';mark.alt='Logo Firebase';mark.loading='lazy';header.append(mark)}
 header.append(el('strong','',labels[name]),el('span','ops-mobile-pill '+(p?.state==='observed'||p?.state==='authenticated'?'ok':p?.configured?'warn':'unknown'),state(p?.state)));
 section.append(header);
 const help=guides[name];if(help){
   const details=el('details','ops-mobile-config');
   details.append(el('summary','','Guia de homologação · '+help.title));
   const wrap=el('div','ops-mobile-config-form');
   const steps=document.createElement('ol');steps.className='ops-mobile-steps';
   for(const s of help.steps){const li=document.createElement('li');li.textContent=s;steps.append(li)}
   wrap.append(steps);
   const a=el('a','dc-btn','Abrir console oficial ↗');a.href=help.url;a.target='_blank';a.rel='noopener noreferrer';wrap.append(a);
   details.append(wrap);section.append(details);
 }
 if(p?.reason)section.append(el('p','ops-mobile-explainer',p.reason));
 if(name==='firebase'){
  row(section,'Projeto Firebase',p?.projectId||p?.reactSource?.projectId||'Sem confirmação');
  row(section,'Cliente Android',p?.reactSource?.androidPackage||'br.com.sraluck.app · ID do código React');
  row(section,'FCM OAuth',p?.auth==='verified'?'Autenticado (sem entrega)':p?.auth==='failed'?'Falha':p?.configured?'Não comprovado':'Não conectado');
  row(section,'Entrega no aparelho','Não comprovada até teste real no Android');
 } else if(name==='play'){
  row(section,'Package ID',p?.packageName||'Não informado');
  const arr=(p?.tracks||[]);
  if(arr.length)for(const tr of arr){
   row(section,'Canal '+tr.track,(tr.releases||[]).length+' release(s) oficial(is)');
   for(const rel of tr.releases||[])row(section,
     'Versão '+(rel.name||rel.versionCodes?.join(',')||'—'),
     rel.state+(rel.rolloutPercent!=null?' · '+rel.rolloutPercent+'% rollout':''));
  }
  if(p?.configured){
   row(section,'Consulta API',p.httpStatus?'HTTP '+p.httpStatus:'Sem resposta confirmada');
   row(section,'Sessão temporária Play',p.cleanupConfirmed===true?'Encerrada sem publicar':p.cleanupConfirmed===false?'Limpeza não confirmada':'Não iniciada');
  }
 } else if(name==='apple'){
  row(section,'Bundle ID',p?.bundleId||'Não informado');
  if(p?.httpStatus&&!p?.versions)row(section,'Apple API','HTTP '+p.httpStatus);
  for(const rel of p?.versions||[])row(section,'Versão '+rel.version+' · '+rel.platform,rel.state);
 } else if(name==='cloud'){
  row(section,'Projeto/região',p?.projectId?(p.projectId+' / '+p.location):'Não informado');
  for(const build of p?.builds||[]){
   row(section,'Build '+(build.id||'').slice(0,10),build.status||'SEM ESTADO');
  }
  const t=p?.trigger;
  if(t?.configured && t?.state==='observed'&&t.trigger){
   row(section,'Trigger',t.trigger.name||t.trigger.id||'Sem nome');
   row(section,'Execução automática',t.trigger.autoEvent?(t.trigger.disabled?'Pausada':'Habilitada'):'Sem evento automático');
   row(section,'Aprovação do Cloud Build',t.trigger.approvalRequired?'Exigida pelo trigger':'Não exigida pelo trigger');
   row(section,'Branch de build manual',t.branch||'Não informada');
   const controls=el('div','ops-mobile-cloud-controls');
   controls.append(el('p','ops-subtle','Esses controles alteram SOMENTE o trigger configurado no Google Cloud Build. A atualização das lojas exige pipelines e aprovações independentes.'));
   const actions=[['run','Executar build manual','EXECUTAR BUILD']];
   if(t.trigger.autoEvent)actions.push(t.trigger.disabled?['enable','Ativar build automático','ATIVAR AUTOMATICO']:['disable','Pausar build automático','PAUSAR AUTOMATICO']);
   const feedback=el('p','ops-mobile-secret-feedback','');feedback.setAttribute('role','status');
   for(const [action,title,confirmText] of actions){
    const button=el('button','dc-btn',title);button.type='button';
    button.addEventListener('click',async()=>{
      const typed=window.prompt('Confirme a ação digitando '+confirmText+' (projeto '+t.projectId+', trigger '+t.trigger.id+').');
      if(typed!==confirmText){feedback.textContent='Ação não autorizada: confirmação não corresponde.';return}
      button.disabled=true;feedback.textContent='Aguardando confirmação da Google Cloud…';
      try{
       const response=await DC.api('/api/infra-scan?mode=mobile-cloud-control',{method:'POST',body:{action,confirmation:typed},timeout:27000});
       feedback.textContent=response.data?.reason||response.error||'Google Cloud não confirmou a operação.';
       if(response.ok){const data=await DC.api('/api/infra-scan?mode=module-ops&module=stores',{timeout:29000});
        if(data.ok&&root.isConnected)window.renderMobileOps(data.data,root,root.dataset.platformContext,root.dataset.ecoEmbedded==='1');}
      }finally{button.disabled=false}
    });controls.append(button);
   }
   controls.append(feedback);section.append(controls);
  }else{
   row(section,'Trigger controlável',t?.reason||'Sem trigger configurado/homologado');
  }
 }
 if(name==='firebase'&&root.dataset.platformContext==='integration-firebase'){
  root.append(section);return;
 }
 const detail=document.createElement('details');detail.className='ops-mobile-config';
 const summary=el('summary','','Configurações técnicas do provedor');detail.append(summary);
 const form=el('div','ops-mobile-config-form');form.dataset.mobileGroup=vault[name];form.textContent='Carregando campos autorizados…';
 detail.append(form);section.append(detail);
 detail.addEventListener('toggle',()=>{if(detail.open&&form.dataset.loaded!=='1')loadFields(form)});
 root.append(section);
}
async function loadFields(form){
 const group=form.dataset.mobileGroup;
 if(!group)return;
 const r=await DC.api('/api/connections-secrets',{timeout:16000});
 form.replaceChildren();
 const entry=r.data?.groups?.find(x=>x.id===group);
 if(!r.ok||!entry){form.append(el('p','ops-warning','Não foi possível conferir o cofre com sua sessão atual.'));return}
 form.dataset.loaded='1';
 const canManage=r.data?.podeGerenciar===true;
 form.append(el('p','ops-subtle','Os segredos atuais não são exibidos. Campos vazios não modificam conexões existentes.'));
 for(const field of entry.fields){
  const block=el('div','ops-mobile-secret-row');
  const label=el('label','',field.label+(field.configured?' · já cadastrada':' · precisa configurar'));const id='ops-'+field.key;
  label.htmlFor=id;block.append(label);
  const controls=el('div','ops-mobile-secret-controls');
  const input=document.createElement('input');input.id=id;input.name=field.key;input.type=field.secret?'password':'text';
  input.placeholder=field.configured?'Configurado via '+(field.source==='cofre_dev'?'cofre':'ambiente')+' · deixe vazio para manter':'Ainda não cadastrado';
  input.autocomplete='off';input.disabled=!canManage;input.maxLength=field.secret?30000:240;
  controls.append(input);
  const button=el('button','dc-btn','Salvar');button.type='button';button.disabled=!canManage;
  button.addEventListener('click',async()=>{
   const value=input.value.trim();
   if(!value)return;
   if(!window.confirm('Salvar somente este campo técnico: '+field.label+'? O valor existente será substituído apenas para esta chave.'))return;
   button.disabled=true;
   try{
    const reply=await DC.api('/api/connections-secrets',{method:'POST',body:{action:'save',key:field.key,value},timeout:19000});
    if(reply.ok){input.value='';input.placeholder='Configurado · deixe vazio para manter';feedback.textContent='Campo confirmado pelo servidor. Refaça a consulta ao provedor.';}
    else feedback.textContent='Não foi possível salvar: '+(reply.error||'HTTP '+reply.status);
   }finally{button.disabled=false}
  });controls.append(button);block.append(controls);form.append(block);
 }
 const feedback=el('p','ops-mobile-secret-feedback',canManage?'A edição substitui apenas uma chave de cada vez.':'Somente owner/developer pode alterar chaves.');feedback.setAttribute('role','status');
 form.append(feedback);
}
function fcmPanel(root){
 const details=document.createElement('details');details.className='ops-mobile-config';
 details.append(el('summary','','Teste FCM sem envio · validate_only'));
 const inner=el('div','ops-mobile-test');
 inner.append(el('p','ops-subtle','Cole um token FCM de um aparelho de homologação. A API receberá validate_only=true: nenhuma notificação será enviada. O token não será salvo. Um HTTP 200 não comprova recebimento no telefone.'));
 const input=document.createElement('input');input.type='password';input.autocomplete='off';input.placeholder='Token FCM do dispositivo QA';input.maxLength=4096;input.setAttribute('aria-label','Token FCM do dispositivo de homologação');
 inner.append(input);
 const btn=el('button','dc-btn','Validar credencial e token (sem envio)');btn.type='button';
 const feedback=el('p','ops-mobile-secret-feedback','');feedback.setAttribute('role','status');
 btn.addEventListener('click',async()=>{
  if(!input.value.trim()){feedback.textContent='Informe um token do dispositivo QA.';return}
  btn.disabled=true;feedback.textContent='Validando com FCM HTTP v1…';
  const token=input.value.trim();input.value='';
  const r=await DC.api('/api/infra-scan?mode=mobile-fcm-validate',{method:'POST',body:{deviceToken:token},timeout:26000});
  feedback.textContent=r.data?.reason||r.error||'Teste não confirmou autenticação.';
  btn.disabled=false;
 });inner.append(btn,feedback);details.append(inner);root.append(details);
}
function render(data,root,context,embedded=false){
 context=context||root.dataset.platformContext||'mobile';
 root.dataset.platformContext=context;
 root.dataset.ecoEmbedded=embedded?'1':'0';
 root.replaceChildren();
 const providers=data?.providers||{};
 const titles={'mob-android':'Android · Play Store, assinatura e FCM',
  'mob-ios':'iOS · App Store Connect, TestFlight e APNs',
  'mob-update':'Atualização e compilação',
  'mob-push':'Firebase · Push nativo',
  'integration-firebase':'Firebase · Diagnóstico de notificações'};
 root.append(el('p','ops-mobile-heading',titles[context]||'Monitoramento de aplicativos e notificações'));
 root.append(el('p','ops-subtle','Fontes autenticadas e consultas explícitas. O Firebase do React é existente no código, mas somente uma autenticação ativa comprova a conexão de diagnóstico.'));
 const allow={
  'mob-android':['play','firebase','cloud'],
  'mob-ios':['apple','firebase'],
  'mob-update':['cloud','play'],
  'mob-push':['firebase'],
  'integration-firebase':['firebase']
 }[context]||['firebase','play','apple','cloud'];
 for(const name of allow)provider(name,providers[name]||{configured:false},root);
 if(allow.includes('firebase'))fcmPanel(root);
 if(context==='integration-firebase'){
  if(window.DCFcmQA?.mount)window.DCFcmQA.mount(root);
  root.append(el('p','ops-warning','O validate_only não envia nada. O teste real só funciona após autorização manual de um único aparelho QA e confirmação do envio. O Firebase aceitar não comprova recebimento.'));
  return;
 }
 root.append(el('h4','ops-subhead','Publicações e política de atualização'));
 const policy=el('div','ops-mobile-policy');
 row(policy,'Android QA',data?.releasePolicy?.android==='manual_qa'?'Manual · GitHub Actions':'Sem pipeline confirmado');
 row(policy,'Release Android produção','Bloqueado até AAB assinado + aprovação');
 row(policy,'iOS release',data?.releasePolicy?.ios==='not_implemented'?'Sem pipeline homologado':'Revisar');
 row(policy,'Atualizações automáticas',data?.releasePolicy?.automaticPublishing?'Ativas':'Não disponíveis para produção');
 root.append(policy);
 root.append(el('p','ops-warning',data?.releasePolicy?.explanation||'Não existe publicação automática homologada.'));
 root.append(el('p','ops-subtle','Google Cloud Build não instala apps nas lojas; o envio real requer pipeline assinado e revisão Play/App Store. Nenhum botão deste drawer publica versões.'));
 const links=el('div','ops-mobile-links');
 const a=(href,title)=>{const e=el('a','dc-btn',title+' ↗');e.href=href;e.target='_blank';e.rel='noopener noreferrer';links.append(e)};
 a('https://github.com/Guidoka7/sra-luck-react/actions/workflows/android-capacitor-qa.yml','Executar Android QA manual no GitHub');
 a('https://console.firebase.google.com/','Firebase');
 a('https://play.google.com/console/','Google Play');
 a('https://appstoreconnect.apple.com/','App Store Connect');
 a('https://console.cloud.google.com/cloud-build/builds','Cloud Build');
 if(!embedded)root.append(links);
}
window.renderMobileOps=render;
})();

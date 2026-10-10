/* Android/iOS control center: provider responses + encrypted vault editor.
 * All fields are generated from the backend catalog. Existing secrets are never read/filled.
 */
(()=>{
'use strict';
const labels={firebase:'Firebase · Notificações FCM',play:'Google Play · Revisão e versões',apple:'App Store Connect · Revisão e versões',cloud:'Google Cloud Build · Compilações'};
const vault={firebase:'mobile_firebase',play:'mobile_google_play',apple:'mobile_app_store',cloud:'mobile_google_cloud'};
const esc=s=>window.DC.esc(s);
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n};
function state(x){return {authenticated:'OAuth validado (envio não testado)',observed:'Dados oficiais recebidos',not_configured:'Não conectado ao Dev',no_app:'Aplicativo não localizado',error:'Consulta ou autenticação falhou',unverified:'Sem evidência'}[x]||'Sem evidência'}
function row(container,k,v){const d=el('div','ops-mobile-row');d.append(el('span','',k),el('strong','',v==null?'—':String(v)));container.append(d)}
function provider(name,p,root){
 const section=el('section','ops-mobile-provider');
 const header=el('div','ops-mobile-provider-head');
 header.append(el('strong','',labels[name]),el('span','ops-mobile-pill '+(p?.state==='observed'||p?.state==='authenticated'?'ok':p?.configured?'warn':'unknown'),state(p?.state)));
 section.append(header);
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
        if(data.ok&&root.isConnected)window.renderMobileOps(data.data,root);}
      }finally{button.disabled=false}
    });controls.append(button);
   }
   controls.append(feedback);section.append(controls);
  }else{
   row(section,'Trigger controlável',t?.reason||'Sem trigger configurado/homologado');
  }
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
  const label=el('label','',field.label);const id='ops-'+field.key;
  label.htmlFor=id;block.append(label);
  const controls=el('div','ops-mobile-secret-controls');
  const input=document.createElement('input');input.id=id;input.name=field.key;input.type=field.secret?'password':'text';
  input.placeholder=field.configured?'Configurado · deixe vazio para manter':'Não configurado';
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
function render(data,root){
 root.replaceChildren();
 const providers=data?.providers||{};
 root.append(el('p','ops-mobile-heading','Monitoramento de aplicativos e notificações'));
 root.append(el('p','ops-subtle','Fontes autenticadas e consultas explícitas. O Firebase do React é existente no código, mas somente uma autenticação ativa comprova a conexão de diagnóstico.'));
 for(const name of ['firebase','play','apple','cloud'])provider(name,providers[name]||{configured:false},root);
 fcmPanel(root);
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
 root.append(links);
}
window.renderMobileOps=render;
})();

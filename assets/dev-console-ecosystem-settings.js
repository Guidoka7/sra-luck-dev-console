/* Real settings, backed by the existing React contracts. No local-only saves. */
(()=>{'use strict';
 const el=(tag,cls,value)=>{const e=document.createElement(tag);e.className=cls||'';if(value!=null)e.textContent=value;return e};
 const allowed=permission=>{const u=DC.currentUser;return u?.role==='owner'||u?.permissions?.includes('*')||u?.permissions?.includes(permission)};
 async function openProvider(provider){
  if(window.EcoProviderCenter?.open){await window.EcoProviderCenter.open(provider);return}
  const [status,credentials]=await Promise.all([DC.api('/api/admin/integrations/status'),DC.api('/api/admin/integrations/credenciais')]);
  // The existing RD drawer consumes these safe status/masked-credential catalogs.
  window.I={status:status.ok?status.data:null,creds:credentials.ok?credentials.data:null};
  if(!window.DCIntegrationEditor)window.DCIntegrationEditor={oauthProvider:async(id,button)=>{
   if(!['rd_station','conta_azul'].includes(id))return;
   const path=id==='conta_azul'?'/api/admin/integrations/conta-azul/authorize-url':'/api/admin/integrations/rd-station/authorize-url';
   const response=await DC.action(button,()=>DC.api(path,{timeout:30000}));
   const url=response?.data?.url||response?.data?.authorizeUrl||response?.data?.authorizationUrl;
   if(!response?.ok||!url)return;
   window.open(url,'_blank','noopener');DC.toast('Autorização aberta. Conclua no provedor e reteste a conexão.');
  }};
  await window.DCIntegracoes.carregar();
  const spec=window.DCIntegracoes.integracao(provider);
  if(!spec){DC.toast('Este provedor não está no catálogo publicado. Nenhuma configuração foi criada.',true);return}
  window.DCIntegracoes.abrir(provider,{topo:'<p class="eco-module-intro">Configuração real do provedor · validação e versão controladas pelo servidor.</p>',credenciais:'<a class="dc-btn" href="integracoes.html">Abrir gerenciador protegido de credenciais</a>',eventos:'<p>O histórico de configuração é mantido pelo backend do aplicativo.</p>',rodape:'<button type="button" class="dc-btn primary" id="ecoProviderTest">Testar conexão real</button>'});
  const button=document.querySelector('#ecoProviderTest');
  if(button){button.disabled=!allowed('integrations.manage');button.addEventListener('click',async()=>{
   button.disabled=true;
   try{
    const rd=provider==='rd_station';
    const response=await DC.api(rd?'/api/admin/integrations/rd-station/test':'/api/admin/integrations/testar-conexao',
     {method:'POST',body:rd?{}:{provedor:provider},timeout:35000});
    DC.toast(response.data?.detalhe||response.error||'Teste sem resultado detalhado.',!response.ok);
    // Query the module again; the receipt of the POST alone never paints it green.
    const id={rd_station:'int-rd',conta_azul:'int-ca',gemini:'int-gemini'}[provider];
    const report=await DC.api('/api/infra-scan?mode=ecosystem-node&node='+id,{timeout:30000});
    if(report.ok)window.ecoReportNodeEvidence?.(id,report.data);
   }finally{button.disabled=!allowed('integrations.manage')}
  })}
 }
 function render(root,report){
  if(report.editor){
   const b=el('button','dc-btn primary','Configurar '+({rd_station:'funis, etapas e campos do RD',conta_azul:'Conta Azul',gemini:'funções e instruções da Gemini'}[report.editor]||report.editor));
   b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await openProvider(report.editor)}catch{DC.toast('Não foi possível consultar o editor do provedor.',true)}finally{b.disabled=false}});root.append(b);
  }
  const spec=report.configuration;if(!spec)return;
  const section=el('section','eco-settings');section.append(el('h3','eco-module-section',spec.title));
  const notice=el('p','eco-module-intro','Consultando configuração publicada…');notice.setAttribute('role','status');section.append(notice);
  if(spec.warning)section.append(el('p','eco-module-alert',spec.warning));
  const form=el('form','eco-settings-form'),inputs=new Map();
  for(const field of spec.fields||[]){
   const label=el('label','eco-settings-field'),input=el('input');input.type=field.type==='boolean'?'checkbox':field.type;
   input.disabled=true;input.name=field.key;input.setAttribute('aria-label',field.label);
   for(const attr of ['min','max','step'])if(field[attr]!=null)input.setAttribute(attr,field[attr]);
   label.append(el('span','',field.label),input);inputs.set(field.key,{input,field});form.append(label);
  }
  const save=el('button','dc-btn primary','Salvar no aplicativo');save.type='submit';save.disabled=true;form.append(save);section.append(form);root.append(section);
  let original=null,busy=false,editable=false;
  const current=()=>Object.fromEntries([...inputs].map(([key,{input,field}])=>[key,field.type==='boolean'?input.checked:field.type==='number'?Number(input.value):input.value.toUpperCase()]));
  function changes(){const values=current();return Object.fromEntries(Object.entries(values).filter(([key,value])=>!Object.is(value,original?.[key])))}
  function changed(){save.disabled=!editable||busy||!original||!Object.keys(changes()).length}
  form.addEventListener('input',changed);form.addEventListener('change',changed);
  async function load(){
   const r=await DC.api(spec.read,{timeout:20000});if(!section.isConnected)return;
   const row=r.data?.[spec.container];
   const valid=r.ok&&row&&[...inputs.values()].every(({field})=>{const v=row[field.column];return field.type==='boolean'?typeof v==='boolean':field.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)});
   if(!valid){notice.textContent='O ambiente não confirmou os campos desta configuração. Alteração bloqueada.';editable=false;changed();return false}
   original=Object.fromEntries([...inputs].map(([key,{input,field}])=>{const value=row[field.column];if(field.type==='boolean')input.checked=value;else input.value=value;return[key,field.type==='color'?value.toUpperCase():value]}));
   editable=allowed(spec.permission)&&(spec.container!=='regras'||r.data.editavelPorVoce===true);
   for(const {input} of inputs.values())input.disabled=!editable;
   notice.textContent=editable?'Valores atuais confirmados no servidor. Salvar exige confirmação e releitura.':'Valores atuais confirmados · seu perfil permite somente leitura.';
   changed();return true;
  }
  form.addEventListener('submit',async event=>{
   event.preventDefault();if(!editable||busy)return;
   if(!form.reportValidity())return;const patch=changes();if(!Object.keys(patch).length)return;
   const baseline={...original};
   const list=Object.keys(patch).map(key=>inputs.get(key).field.label).join(', ');
   if(!confirm('Aplicar no aplicativo: '+list+'? Os valores passam a valer após a gravação.'))return;
   // This specific switch can lead to financial reminders on the next cron run.
   if(spec.title==='Automação financeira de notificações'&&patch.atraso_habilitado===true){
    if(window.prompt('Esta configuração pode disparar cobranças automáticas. Digite ATIVAR AVISOS para confirmar:')!=='ATIVAR AVISOS')return;
   }
   busy=true;changed();
   try{
    // Compare the same fields immediately before writing; never overwrite a concurrent edit silently.
    const before=await DC.api(spec.read,{timeout:20000}),row=before.data?.[spec.container];
    if(!before.ok||!row||Object.keys(patch).some(key=>{const f=inputs.get(key).field;const v=row[f.column];return !Object.is(f.type==='color'?String(v).toUpperCase():v,baseline[key])})){
     notice.textContent='A configuração mudou ou não pôde ser relida. Reabra o módulo antes de salvar.';editable=false;return;
    }
    const r=await DC.api('/api/infra-scan?mode=ecosystem-qa-save',{method:'POST',body:{node:report.node,patch,baseline:Object.fromEntries(Object.keys(patch).map(key=>[key,baseline[key]]))},timeout:55000});
    if(!r.ok){notice.textContent='Não foi possível salvar: '+(r.error||'HTTP '+r.status);return}
    if(!await load())return;
    const equal=Object.entries(patch).every(([key,value])=>Object.is(original[key],value));
    const proof=r.data?.evidenceSaved&&r.data?.report?.passed;
    notice.textContent=equal?'Configuração gravada e confirmada por nova leitura do aplicativo. '+(proof?'QA de gravação persistido: '+r.data.evidence.id+'.':'Evidência de QA não confirmada.')+' Teste o fluxo afetado.':'O servidor respondeu, mas a releitura não confirmou todos os valores. Homologação pendente.';
   }catch{notice.textContent='Falha na operação. Nenhuma confirmação de gravação disponível.'}
   finally{busy=false;changed()}
  });
  load().catch(()=>{notice.textContent='Configuração indisponível. Alteração bloqueada.'});
 }
 window.EcoModuleSettings={render,openProvider};
})();

/* Provider-specific operational drawers for ecosystem map.
 * All configuration, credential editing, audit, mapping and sync tools remain
 * inside the Dev Console drawer. Only the provider's OAuth consent is external.
 * Credentials are never prefilled; only masked server metadata is displayed.
 */
(()=>{
 'use strict';
 const IDS=['rd_station','conta_azul','gemini','web_push','meta_ads','google_calendar'];
 const VALID=new Set(IDS);
 const CONFIGURED=new Set(['rd_station','conta_azul','gemini']);
 const esc=s=>DC.esc(s==null?'':String(s));
 const writes=()=>{const u=DC.currentUser;return u?.role==='owner'||u?.role==='developer'||u?.permissions?.includes('*')||u?.permissions?.includes('integrations.manage')};
 const nameOf=id=>({rd_station:'RD Station CRM',conta_azul:'Conta Azul',gemini:'Gemini',web_push:'Web Push / VAPID',meta_ads:'Meta Ads',google_calendar:'Google Calendar'})[id]||id;
 let current=null,loadSequence=0;
 const seenFields=new Map();
 function notice(message){DC.toast(message,true)}
 function historyHtml(rows,id){
  const list=(rows||[]).filter(x=>x.entidade_id===id||x.detalhes?.provedor===id).slice(0,25);
  if(!list.length)return '<p class="dc-muted">Sem auditoria desse provedor confirmada.</p>';
  return list.map(x=>'<div class="eco-provider-history"><time>'+esc(x.created_at||'Sem data')+'</time><span>'+esc(x.acao||'Evento')+'</span><span>'+esc(x.detalhes?.conectado===true?'Validado':x.detalhes?.conectado===false?'Falhou':'Registrado')+'</span></div>').join('');
 }
 function credentialHtml(entry,id){
  if(!entry)return '<p class="dc-warn-box">O backend não retornou catálogo de credenciais. Edição bloqueada.</p>';
  const fields=entry.campos||[];
  seenFields.set(id,new Set(fields.map(f=>f.chave)));
  if(!fields.length)return '<p class="dc-muted">Nenhum campo técnico autorizado para este provedor.</p>';
  return '<div class="eco-provider-fields">'+fields.map(f=>{
   if(!/^[a-z0-9_]{1,64}$/i.test(f.chave))return '';
   const exists=f.origem&&f.origem!=='nao_configurado';
   return '<div class="eco-provider-field"><div><strong>'+esc(f.label||f.chave)+'</strong><span>'+
    (exists?'Configurado · '+esc(f.origem):'Não configurado')+
    (f.mascara?' · '+esc(f.mascara):'')+(f.obrigatorio?' · obrigatório':' · opcional')+'</span></div>'+
    '<div class="eco-provider-input"><input type="password" autocomplete="off" spellcheck="false" data-eco-secret="'+esc(f.chave)+'" placeholder="'+(exists?'Novo valor (deixe vazio para manter)':'Cadastrar novo valor')+'" aria-label="Nova credencial '+esc(f.label||f.chave)+'" '+(writes()?'':'disabled')+'/>'+
    '<button class="dc-btn" type="button" data-eco-provider-action="save" data-eco-provider="'+esc(id)+'" data-eco-key="'+esc(f.chave)+'" '+(writes()?'':'disabled')+'>Salvar</button></div></div>';
  }).join('')+'</div><p class="eco-provider-safe">As chaves atuais nunca são exibidas. Salvar substitui um único campo no cofre e exige novo teste do provedor.</p>';
 }
 const actionButton=(id,action,label,enabled=true)=>'<button type="button" class="dc-btn" data-eco-provider="'+esc(id)+'" data-eco-provider-action="'+esc(action)+'" '+(enabled?'':'disabled')+'>'+esc(label)+'</button>';
 function mappingNotice(provider){
  if(provider?.id!=='rd_station')return '';
  const config=provider.funcoes?.find(f=>f.id==='importacao')?.config;
  if(!config||!Array.isArray(config.funis)){
   return '<p class="eco-axis-warning">O catálogo não confirmou os mapeamentos de modalidade por funil. Nenhuma venda será considerada homologada por esta consulta.</p>';
  }
  const ignored=config.funis.filter(f=>f.mapeamento?.tipo_venda==='ignorar').length;
  const configured=config.funis.length;
  const linked=config.funis.filter(f=>String(f.mapeamento?.tipo_venda||'').includes('tipo-de-agendamento-presencial-ou-online')).length;
  return '<section class="eco-provider-section" aria-label="Cobertura da modalidade no RD"><h4>Online ou presencial · mapeamento real</h4>'+
   '<p>'+ignored+' de '+configured+' funis configurados para ignorar tipo de agendamento. '+
   linked+' vinculados explicitamente ao campo Tipo de Agendamento do RD.</p>'+
   (ignored?'<p class="eco-axis-warning">Para alimentar Clientes e Marketing, revise cada funil em Funções → Importar vendas do CRM → Tipo de venda. Não há alteração automática de regras nem de dados históricos.</p>':
    '<p class="eco-provider-safe">Todos os funis conhecidos permitem leitura da modalidade; a sincronização e o cadastro ainda exigem QA ponta a ponta.</p>')+
   '</section>';
 }
 function headHtml(id,provider,status){
  const st=(status?.integracoes||[]).find(x=>x.id===id)||{};
  const active=st.ativo===true||provider?.ativo===true;
  return '<section class="eco-provider-head"><div class="eco-provider-kicker">INTEGRAÇÃO · CONTROLE ISOLADO</div>'+
   '<h3>'+esc(nameOf(id))+'</h3><p>'+esc(st.detalhes||provider?.descricao||'Estado consultado no catálogo protegido do React.')+'</p>'+
   '<div class="eco-provider-status"><span>'+(active?'Ativa no cadastro':'Sem ativação confirmada')+'</span>'+
   '<span>Contrato: '+(provider?'publicado':'não confirmado')+'</span></div></section>';
 }
 function actionsHtml(id,catalogado){
  const can=writes();
  const operational=CONFIGURED.has(id);
  let items=[
   actionButton(id,'refresh','↻ Atualizar informações'),
   actionButton(id,'test','Testar conexão real',can&&catalogado&&operational),
  ];
  if(id==='rd_station'||id==='conta_azul')items.push(actionButton(id,'oauth','Autorizar no provedor (OAuth)',can&&catalogado));
  if(id==='rd_station'){
   items.push(actionButton(id,'rd-options','Atualizar funis/etapas do RD',can&&catalogado));
   items.push(actionButton(id,'rd-import','Importar RD para Sra. Luck',can&&catalogado));
  }
  if(id==='conta_azul')items.push(actionButton(id,'ca-sync','Sincronizar recebimentos',can&&catalogado));
  if(catalogado&&operational)items.push(actionButton(id,'enable','Validar e ativar',can),actionButton(id,'disable','Desativar',can));
  return '<div class="eco-provider-actions">'+items.join('')+'</div><p class="eco-provider-result" data-eco-provider-result role="status">Nenhuma operação de alteração foi executada.</p>';
 }
 async function fallbackHtml(id,st,entry,events){
  const ov=DC.openDrawer(nameOf(id),'',{});
  ov.querySelector('.dc-drawer')?.classList.add('wide','eco-provider-drawer');
  const target=ov.querySelector('.dc-drawer-body');
  target.innerHTML='<div class="eco-provider-inline">'+headHtml(id,null,st)+
   '<p class="dc-warn-box">O React não publicou um editor de funções para este provedor. Nenhuma configuração funcional será inventada.</p>'+
   '<section class="eco-provider-section"><h4>Credenciais autorizadas</h4>'+credentialHtml(entry,id)+'</section>'+
   '<section class="eco-provider-section"><h4>Auditoria real</h4>'+historyHtml(events,id)+'</section>'+
   actionsHtml(id,false)+'</div>';
  if(id==='web_push')await mountVapid(target);
  return true;
 }
 async function mountVapid(target){
  if(!target?.isConnected)return false;
   const area=document.createElement('section');area.className='eco-provider-section';
   area.innerHTML='<h4>Configuração VAPID · Web Push</h4><p role="status" data-eco-vapid-status>Consultando chaves e assinaturas…</p>';
   const local=target.querySelector('.eco-provider-inline')||target;
   const anchor=local.querySelector('.eco-provider-actions');
   if(anchor)local.insertBefore(area,anchor);else local.append(area);
   const r=await DC.api('/api/admin/integrations/web-push/vapid',{timeout:20000});
   if(!area.isConnected)return true;
   const v=r.ok?r.data:null;
   if(!v){area.querySelector('[data-eco-vapid-status]').textContent='Configuração VAPID indisponível.';return true}
   area.querySelector('[data-eco-vapid-status]').textContent=
    'Chaves '+(v.configurado?'presentes':'ausentes')+' · Validação '+(v.validado?'OK':'pendente')+' · '+Number(v.assinaturas||0)+' assinaturas';
   const form=document.createElement('div');form.className='eco-provider-vapid';
   for(const [key,label,value] of [['subject','Subject VAPID',v.subject||''],['public','Chave pública para importação',''],['private','Chave privada para importação','']]){
    const wrap=document.createElement('label');wrap.textContent=label;
    const input=document.createElement('input');input.type=key==='private'?'password':'text';input.autocomplete='off';
    input.value=value;input.dataset.ecoVapid=key;input.disabled=!writes();wrap.append(input);form.append(wrap);
   }
   const actions=document.createElement('div');actions.className='eco-provider-actions';
   for(const [key,label] of [['vapid-test','Testar VAPID'],['vapid-generate','Gerar par'],['vapid-import','Importar par']]){
    const btn=document.createElement('button');btn.type='button';btn.className='dc-btn';btn.textContent=label;
    btn.dataset.ecoProvider='web_push';btn.dataset.ecoProviderAction=key;btn.disabled=!writes();actions.append(btn);
   }
   form.append(actions);area.append(form);
  return true;
 }
 async function open(id){
  if(!VALID.has(id))return false;
  current=id;const seq=++loadSequence;
  const overlay=DC.openDrawer(nameOf(id),'<div class="eco-provider-loading">Consultando contrato, credenciais mascaradas e histórico real…</div>',{});
  overlay.querySelector('.dc-drawer')?.classList.add('wide','eco-provider-drawer');
  try{
   const [st,creds,hist,cat]=await Promise.all([
    DC.api('/api/admin/integrations/status',{timeout:26000}),
    DC.api('/api/admin/integrations/credenciais',{timeout:26000}),
    DC.api('/api/admin/integrations/historico',{timeout:26000}),
    window.DCIntegracoes?.carregar()
   ]);
   if(seq!==loadSequence||!overlay.isConnected)return true;
   const provider=window.DCIntegracoes?.integracao(id)||null;
   const entry=creds.ok?(creds.data?.provedores||[]).find(x=>x.id===id):null;
   const events=hist.ok?hist.data?.eventos||[]:[];
   const top=headHtml(id,provider,st.ok?st.data:null);
   const credentials='<section class="eco-provider-section"><h4>Credenciais específicas · cofre protegido</h4>'+credentialHtml(entry,id)+'</section>';
   const history=historyHtml(events,id);
   if(!provider){
    await fallbackHtml(id,st.ok?st.data:null,entry,events);
    return true;
   }
   const parts={topo:top,credenciais:credentials,extras:mappingNotice(provider)+'<div class="eco-provider-note">As funcionalidades a seguir são geradas exclusivamente pelo catálogo de funções publicado pelo backend.</div>',
    eventos:history,rodape:actionsHtml(id,true)};
   const mounted=window.DCIntegracoes.abrir(id,parts,()=>open(id));
   if(!mounted)await fallbackHtml(id,st.ok?st.data:null,entry,events);
   else if(id==='web_push')await mountVapid(document.querySelector('.dc-overlay .dc-drawer-body'));
  }catch{
   if(seq===loadSequence&&overlay.isConnected)overlay.querySelector('.dc-drawer-body').textContent='Não foi possível confirmar a conexão. Nenhuma alteração está disponível.';
  }
  return true;
 }
 function lookupError(r){return r?.data?.erro||r?.data?.detalhe||r?.error||('HTTP '+(r?.status||'indisponível'))}
 async function doAction(btn){
  const id=btn.dataset.ecoProvider,action=btn.dataset.ecoProviderAction;
  if(!VALID.has(id)||!action||btn.disabled)return;
  const resultEl=btn.closest('.dc-overlay')?.querySelector('[data-eco-provider-result]');
  const feedback=t=>{if(resultEl)resultEl.textContent=t};
  if(action==='refresh'){await open(id);return}
  if(!writes()){notice('Você não tem permissão para alterar esta integração.');return}
  const key=btn.dataset.ecoKey;
  const input=action==='save'?btn.closest('.eco-provider-field')?.querySelector('[data-eco-secret]'):null;
  const value=String(input?.value||'').trim();
  if(action==='save'&&(!key||!seenFields.get(id)?.has(key)||!value))return feedback('Campo vazio ou não autorizado; nenhuma credencial alterada.');
  const sensitive={
    'vapid-generate':['GERAR VAPID','A troca do par pode exigir novas inscrições em todos os dispositivos.'],
    'vapid-import':['IMPORTAR VAPID','Chaves novas podem invalidar as assinaturas atuais.'],
    'enable':['ATIVAR','A ativação executará os fluxos já agendados dessa integração.'],
    'disable':['DESATIVAR','A desativação pode interromper sincronizações.'],
    'rd-import':['IMPORTAR','A importação cria ou atualiza dados operacionais no Sra. Luck.'],
    'ca-sync':['SINCRONIZAR','A sincronização pode identificar pagamentos e alterar situações financeiras.'],
    'rd-options':['ATUALIZAR','O catálogo de funis/etapas será relido no RD.']
  }[action];
  if(sensitive){
   const [phrase,note]=sensitive;
   if(window.prompt(note+' Digite '+phrase+' para continuar:')!==phrase)return feedback('Ação cancelada; nenhuma alteração executada.');
  }
  if(action==='save'&&!window.confirm('Salvar apenas a nova credencial '+key+' para '+nameOf(id)+'?'))return;
  // OAuth consent is the only unavoidable external browser step. Open it
  // synchronously with the click so popup blockers do not discard the flow.
  const popup=action==='oauth'?window.open('about:blank','_blank'):null;
  btn.disabled=true;feedback('Executando a operação autenticada…');
  try{
   let endpoint=null,options={timeout:35000},reply=null;
   switch(action){
    case 'vapid-test':
    case 'vapid-generate':
    case 'vapid-import':{
     if(id!=='web_push')return;
     const form=btn.closest('.eco-provider-section');
     const vals={};for(const input of form?.querySelectorAll('[data-eco-vapid]')||[])vals[input.dataset.ecoVapid]=input.value.trim();
     const subject=vals.subject||'';
     if(action!=='vapid-test'&&!subject)return feedback('Informe um Subject VAPID válido.');
     if(action==='vapid-import'&&(!vals.public||!vals.private))return feedback('Informe as duas chaves para importar.');
     const payload=action==='vapid-test'?{acao:'testar'}:action==='vapid-generate'?{acao:'gerar',subject}:
      {acao:'salvar',subject,publicKey:vals.public,privateKey:vals.private};
     const call=body=>DC.api('/api/admin/integrations/web-push/vapid',{method:'POST',body,timeout:30000});
     reply=await call(payload);
     const privateInput=form?.querySelector('[data-eco-vapid="private"]');if(privateInput)privateInput.value='';
     if(reply.status===409&&reply.data?.codigo==='ROTACAO_VAPID_COM_ASSINATURAS'){
      if(window.prompt('Há assinaturas ativas. Digite ROTACIONAR VAPID para substituí-las:')==='ROTACIONAR VAPID')
       reply=await call({...payload,confirmarRotacao:true});
     }
     feedback(reply.ok?'Fonte VAPID respondeu. '+(reply.data?.validado?'Par validado.':'Validação não comprovada.')+
      ' A entrega no dispositivo ainda exige QA.':'Falha de VAPID: '+lookupError(reply));
     return;
    }
    case 'save':endpoint='/api/admin/integrations/credenciais';options={method:'POST',body:{provedor:id,chave:key,valor:value},timeout:30000};break;
    case 'test':endpoint=id==='rd_station'?'/api/admin/integrations/rd-station/test':'/api/admin/integrations/testar-conexao';options={method:'POST',body:id==='rd_station'?{}:{provedor:id},timeout:30000};break;
    case 'oauth':endpoint=id==='rd_station'?'/api/admin/integrations/rd-station/authorize-url':'/api/admin/integrations/conta-azul/authorize-url';break;
    case 'rd-import':endpoint='/api/admin/integrations/rd-station/importar';options={method:'POST',body:{},timeout:60000};break;
    case 'rd-options':endpoint='/api/admin/integrations/rd-station/opcoes/atualizar';options={method:'POST',body:{},timeout:60000};break;
    case 'ca-sync':endpoint='/api/admin/integrations/conta-azul/sincronizar';options={method:'POST',body:{},timeout:60000};break;
    case 'enable':case 'disable':endpoint='/api/admin/integrations/estado';options={method:'POST',body:{provedor:id,ativo:action==='enable'},timeout:35000};break;
    default:return;
   }
   reply=await DC.api(endpoint,options);
   if(!reply.ok){popup?.close();feedback('Servidor recusou a operação: '+lookupError(reply));return}
   if(action==='save'){
    if(input)input.value='';
    const verify=await DC.api('/api/admin/integrations/credenciais',{timeout:20000});
    const source=(verify.data?.provedores||[]).find(x=>x.id===id)?.campos?.find(x=>x.chave===key);
    feedback(source&&source.origem!=='nao_configurado'?'Credencial gravada no cofre (origem relida). Conexão ainda exige novo teste.':'Servidor respondeu, mas releitura não confirmou a credencial.');
    return;
   }
   if(action==='oauth'){
    const url=reply.data?.url||reply.data?.authorizeUrl||reply.data?.authorizationUrl;
    let valid=null;try{valid=new URL(url)}catch{}
    if(!valid||valid.protocol!=='https:'){popup?.close();return feedback('URL OAuth não confirmada. Não será aberta.')}
    if(popup){popup.opener=null;popup.location.replace(valid.href)}
    else window.open(valid.href,'_blank','noopener,noreferrer');
    feedback('Consentimento OAuth aberto no provedor. Retorne ao drawer para validar a conexão.');return;
   }
   feedback('Resposta real: '+(reply.data?.mensagem||reply.data?.detalhe||reply.data?.status||'Operação aceita; execução completa não comprovada.')+
     '. Consulte o histórico e reteste antes de homologar.');
   const canonical={rd_station:'int-rd',conta_azul:'int-ca',gemini:'int-gemini',
    web_push:'cliente-notificacoes',meta_ads:'int-meta',google_calendar:'int-google'}[id];
   if(canonical){
    const proof=await DC.api('/api/infra-scan?mode=ecosystem-node&node='+canonical,{timeout:29000});
    if(proof.ok&&proof.data?.node===canonical)window.ecoReportNodeEvidence?.(canonical,proof.data);
   }
  }catch{popup?.close();feedback('A execução não pôde ser confirmada. Confira o histórico antes de repetir.')}
  finally{btn.disabled=false}
 }
 document.addEventListener('click',e=>{
  const btn=e.target.closest?.('[data-eco-provider-action]');
  if(btn)void doAction(btn);
 });
 // Conta Azul's existing central uses the old editor's OAuth hook. Supply
 // the same real authorization action, without importing page-specific globals.
 if(!window.DCIntegrationEditor)window.DCIntegrationEditor={
  oauthProvider:async(id,button)=>{
   if(!['rd_station','conta_azul'].includes(id))return;
   const shadow={dataset:{ecoProvider:id,ecoProviderAction:'oauth'},disabled:false,
    closest:selector=>button?.closest?.(selector)||document.querySelector('.dc-overlay')};
   await doAction(shadow);
  }
 };
 window.EcoProviderCenter={open,IDS,VALID,CONFIGURED};
})();

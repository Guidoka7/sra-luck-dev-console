/* Sra. Luck — mapa do ecossistema, baseado no HTML de planejamento fornecido.
   Diferencia status de implementação de saúde observada. Sem evidência => neutro.
   Ações de alteração são disponibilizadas SOMENTE mediante contrato backend
   identificado e permissão confirmada, nunca por switches cosméticos. */
(() => {
 'use strict';
 const status = {
  ok:{label:'Normal · testado',tone:'#65e3bf',key:'ok'},
  warn:{label:'Atenção',tone:'#edbd6b',key:'warn'},
  bad:{label:'Falha observada',tone:'#fc7081',key:'bad'},
  unknown:{label:'Sem evidência',tone:'#7993a7',key:'unknown'}
 };
 const observed = {};
 window.ecoHealth = observed;
 let selectedHealth = 'cliente-login';
 let currentData = {problems:null,infra:null,ready:null,at:null};
 const $ = id=>document.getElementById(id);
 const esc = v=>DC.esc(v);
 function setObserved(id,state,note,proof){
  if(!(id in byId) || !status[state]) return;
  observed[id]={...status[state],note:String(note||''),proof:proof||null};
 }
 const getHealth=id=>observed[id]||{...status.unknown,note:'Nenhum teste específico e autenticado desta função foi encontrado.'};
 function toneFromProbe(test){
  if(!test || test.naoConfigurado) return null;
  return test.ok===true?'ok':test.ok===false?'bad':null;
 }
 function updateView(){
  document.querySelectorAll('#world .node').forEach(g=>{
   const a=g.getAttribute('aria-label');
   const entry=Object.values(byId).find(n=>n.title===a);
   const h=getHealth(entry?.id||'');
   if(!entry)return;
   g.dataset.health=h.key;
   g.setAttribute('aria-label',a+' — '+h.label);
   const marker=g.querySelector('circle:not([stroke])');
   if(marker)marker.setAttribute('fill',h.tone);
  });
  const label=$('live-state');
  const monitored=Object.keys(observed).length;
  if(label)label.textContent=monitored?monitored+' verificações correlacionadas':'Sem leitura comprovada';
  const id=selectedHealth==='root'?'cliente':selectedHealth;
  const h=getHealth(id);
  const badge=$('detail-status');
  if(badge){badge.textContent=h.label;badge.style.color=h.tone;badge.style.borderColor=h.tone+'66'}
  const evidence=$('health-evidence');
  if(evidence)evidence.textContent=h.note+(h.proof?' · Fonte: '+h.proof:'');
 }
 const oldSelect=select;
 select=function(id){selectedHealth=id;oldSelect(id);updateView()};
 const oldDraw=draw;
 draw=function(){oldDraw();updateView()};
 async function verify(){
  const label=$('live-state');if(label)label.textContent='Verificando…';
  const btn=$('refreshHealth');if(btn){btn.disabled=true;btn.textContent='↻ Verificando…'}
  try{
   if(!await DC.guard()){if(label)label.textContent='Autenticação necessária';return}
   const [p,i,r]=await Promise.all([
    DC.api('/api/problemas',{timeout:25000}),
    DC.api('/api/infra-overview',{timeout:25000}),
    DC.api('/api/ready',{timeout:12000})
   ]);
   currentData={problems:p,infra:i,ready:r};
   Object.keys(observed).forEach(k=>delete observed[k]);
   // Só colore verde um nó se o probe específico foi executado e retornou OK.
   if(r?.ok===true)setObserved('console','ok','API de prontidão respondeu com sucesso. Não é prova de todos os recursos.','/api/ready');
   else if(r?.status>=500)setObserved('console','bad','A API de prontidão retornou falha HTTP '+r.status+'.','/api/ready');
   const fontes=p?.ok?p.data?.fontes:[];
   if(Array.isArray(fontes)){
    const exact=(ids)=>fontes.find(f=>ids.includes(String(f.id||'').toLowerCase()))||null;
    const app=exact(['app']);
    if(app)setObserved('cliente',toneFromProbe(app)||'unknown',app.ok?'Endpoint do aplicativo respondeu ao teste. Demais funcionalidades precisam ser testadas individualmente.':'Teste do App não respondeu; inspecione a Central de Problemas.','/api/problemas · app');
    const login=exact(['cliente-login','login-cliente','client-login','login']);
    if(login)setObserved('cliente-login',toneFromProbe(login)||'unknown',login.ok?'Teste de login executado com sucesso. Não confirma segurança de todas as sessões.':'Teste de login reportou falha.','/api/problemas · login');
    const agenda=exact(['agenda','agendamento']);
    if(agenda)setObserved('cliente-jornada',toneFromProbe(agenda)||'unknown',agenda.ok?'Fluxo de agenda respondeu ao teste.':'Fluxo de agenda não respondeu.','/api/problemas · agenda');
   }
   const inf=i?.ok?i.data:null;
   if(inf){
    const providers=inf.providers||{};
    for(const [id,key] of [['infra-supabase','supabase'],['infra-vercel','vercel'],['infra-backup','backups']]){
     const x=providers[key];
     if(x && x.configured!==false && typeof x.ok==='boolean')setObserved(id,x.ok?'ok':'bad',x.ok?'Provedor respondeu ao teste de infraestrutura.':'Provedor acusou erro; abra Infraestrutura.','/api/infra-overview · '+key);
    }
    const signals=Array.isArray(inf.signals)?inf.signals:[];
    if(signals.length){
     const s=signals.filter(x=>x.source==='supabase');
     if(s.some(x=>x.state==='critical'))setObserved('infra-supabase','bad','Há pelo menos uma métrica crítica do banco.','/api/infra-overview');
     else if(s.some(x=>x.state==='warning'))setObserved('infra-supabase','warn','Há métrica do banco acima do alerta.','/api/infra-overview');
    }
   }
   // Problemas conhecidos podem degradar um nó, mas NÃO levam irmãos a verde.
   if(p?.ok && Array.isArray(p.data?.problemas)){
    const problems=p.data.problemas;
    const byDomain=[
     ['cliente',['app','cliente']],['admin',['admin']],['financeiro',['financeiro']],
     ['integracoes',['integracoes']],['infra',['infraestrutura']]
    ];
    for(const [id,domains] of byDomain){
     const matches=problems.filter(x=>domains.includes(String(x.dominio||'').toLowerCase()));
     if(matches.some(x=>['critical','high'].includes(x.severidade)))
      setObserved(id,'bad',matches.length+' problema(s) reportado(s) no módulo, incluindo severidade alta/crítica.','/api/problemas');
     else if(matches.length)setObserved(id,'warn',matches.length+' problema(s) ou aviso(s) reportado(s) pelo monitoramento.','/api/problemas');
    }
   }
   // Pais só recebem verde por prova direta; nenhuma agregação otimista.
   if(!p?.ok || !i?.ok){$('live-state').textContent='Monitoramento parcial';}
   draw();updateView();
  }catch(e){
   if(label)label.textContent='Sem leitura atual';
   DC.toast('Não foi possível consultar os testes do mapa; o sistema não será marcado como saudável.',true);
  }finally{if(btn){btn.disabled=false;btn.textContent='↻ Verificar'}}
 }
 const moduleLinks={
  cliente:'app-cliente.html', 'cliente-login':'app-cliente.html', 'cliente-contrato':'app-cliente.html','cliente-jornada':'app-cliente.html',
  admin:'sistema.html',financeiro:'financeiro.html',console:'visao-geral.html','dev-overview':'visao-geral.html',
  infra:'infraestrutura.html','infra-supabase':'infraestrutura.html','infra-vercel':'infraestrutura.html',
  integracoes:'integracoes.html','int-rd':'integracoes.html','int-ca':'integracoes.html',
  marketing:'sistema.html',bi:'bi.html',mobile:'app-cliente.html',seguranca:'dev-acessos.html',roadmap:'problemas.html'
 };
 function destination(id){let s=id;while(s && !moduleLinks[s])s=parents[s];return moduleLinks[s]||'visao-geral.html'}
 const ESTADOS=[['AC','Acre'],['AL','Alagoas'],['AP','Amapá'],['AM','Amazonas'],['BA','Bahia'],['CE','Ceará'],['DF','Distrito Federal'],['ES','Espírito Santo'],['GO','Goiás'],['MA','Maranhão'],['MT','Mato Grosso'],['MS','Mato Grosso do Sul'],['MG','Minas Gerais'],['PA','Pará'],['PB','Paraíba'],['PR','Paraná'],['PE','Pernambuco'],['PI','Piauí'],['RJ','Rio de Janeiro'],['RN','Rio Grande do Norte'],['RS','Rio Grande do Sul'],['RO','Rondônia'],['RR','Roraima'],['SC','Santa Catarina'],['SP','São Paulo'],['SE','Sergipe'],['TO','Tocantins']];
 async function cityOptions(uf){
  const response=await fetch('/api/ecosystem-cities?uf='+encodeURIComponent(uf),{credentials:'same-origin',cache:'no-store'});
  const data=await response.json();
  if(!response.ok || !Array.isArray(data.cidades))throw Error(data.erro||'Consulta de cidades indisponível');
  return data.cidades;
 }
 function loginDrawer(){
  const html=`<div class="eco-drawer">
  <div class="eco-drawer-kicker">APP / ACESSO / CADASTRO INICIAL</div>
  <div class="eco-drawer-hero"><strong>Autenticação e primeira entrada</strong><p>CPF e nascimento continuam obrigatórios. Os controles abaixo só entram no app após backend, migração, deploy e testes de segurança concluídos.</p></div>
  <div id="ecoRemoteNotice" class="eco-note">Carregando opções disponíveis no backend…</div>
  <div class="eco-option"><div><strong>PIN de acesso</strong><span>Após configurar um PIN, o backend deve exigir a credencial nas próximas autenticações.</span></div><input id="ecoPin" type="checkbox" disabled aria-label="Habilitar PIN"/></div>
  <div class="eco-option"><div><strong>UF e cidade no cadastro inicial</strong><span>Coleta manual da localização declarada pela cliente; nunca localização por GPS.</span></div><input id="ecoLocation" type="checkbox" disabled aria-label="Habilitar UF e cidade"/></div>
  <div class="eco-option"><div><strong>Tornar cidade obrigatória</strong><span>Disponível somente quando a coleta de localização estiver habilitada.</span></div><input id="ecoRequired" type="checkbox" disabled aria-label="Tornar localização obrigatória"/></div>
  <div class="eco-drawer-subheading">Prévia dos campos para a cliente</div>
  <div class="eco-preview"><label>CPF<input value="" placeholder="000.000.000-00" inputmode="numeric" disabled></label><label>Data de nascimento<input type="date" disabled></label>
  <label id="ecoPinPreview" hidden>Cadastrar PIN<input type="password" placeholder="4 a 6 dígitos" inputmode="numeric" maxlength="6" disabled></label>
  <div id="ecoLocationPreview" hidden><label>Estado<select id="ecoUF"><option value="">Selecione a UF</option>${ESTADOS.map(([v,l])=>'<option value="'+v+'">'+esc(l)+'</option>').join('')}</select></label>
  <label>Cidade<select id="ecoCity" disabled><option>Selecione primeiro o estado</option></select></label></div></div>
  <div class="eco-note">A prévia não cadastra clientes nem grava PIN. O PIN nunca deve ser armazenado em texto claro.</div>
 </div>`;
  const footer='<button class="dc-btn" type="button" id="ecoRefreshFeature">Reconsultar backend</button><button class="dc-btn primary" type="button" id="ecoSaveFeature" disabled>Salvar no aplicativo</button>';
  const ov=DC.openDrawer('App da cliente · Login',html,{footer});
  ov.querySelector('.dc-drawer')?.classList.add('wide','eco-feature-drawer');
  const q=id=>ov.querySelector('#'+id);
  let ready=false,original={};
  const features=()=>({appPinHabilitado:q('ecoPin').checked,appLocalizacaoHabilitada:q('ecoLocation').checked,appLocalizacaoObrigatoria:q('ecoRequired').checked});
  function updatePreview(){
   q('ecoPinPreview').hidden=!q('ecoPin').checked;
   q('ecoLocationPreview').hidden=!q('ecoLocation').checked;
   q('ecoRequired').disabled=!ready||!q('ecoLocation').checked;
   if(!q('ecoLocation').checked)q('ecoRequired').checked=false;
   q('ecoSaveFeature').disabled=!ready || JSON.stringify(features())===JSON.stringify(original);
  }
  async function loadFeature(){
   ready=false;q('ecoSaveFeature').disabled=true;
   const msg=q('ecoRemoteNotice');msg.textContent='Conferindo configuração protegida…';
   const r=await DC.api('/api/admin/regras-operacionais');
   const a=r?.data?.regras;
   if(!r?.ok || !a || !['appPinHabilitado','appLocalizacaoHabilitada','appLocalizacaoObrigatoria'].every(k=>typeof a[k]==='boolean')){
    msg.textContent='Ainda não existe um contrato validado entre esta interface e o app. Configuração indisponível até a migração e a homologação; nenhuma alteração foi aplicada.';
    for(const key of ['ecoPin','ecoLocation','ecoRequired'])q(key).disabled=true;
    updatePreview();return;
   }
   q('ecoPin').checked=a.appPinHabilitado;q('ecoLocation').checked=a.appLocalizacaoHabilitada;q('ecoRequired').checked=a.appLocalizacaoObrigatoria;
   ready=r.data.editavelPorVoce===true;
   original=features();
   q('ecoPin').disabled=!ready;q('ecoLocation').disabled=!ready;q('ecoRequired').disabled=!ready||!a.appLocalizacaoHabilitada;
   msg.textContent=ready?'Configuração disponível para Dev autorizado. Alterações exigem confirmação do servidor.':'Somente o Dev autorizado pode editar estas opções.';
   updatePreview();
  }
  for(const key of ['ecoPin','ecoLocation','ecoRequired'])q(key).addEventListener('change',updatePreview);
  q('ecoUF').addEventListener('change',async e=>{
   const city=q('ecoCity');city.disabled=true;city.replaceChildren(new Option('Carregando municípios…',''));
   try{const cities=await cityOptions(e.target.value);city.replaceChildren(new Option('Selecione sua cidade',''),...cities.map(c=>new Option(c.nome,String(c.codigo))));city.disabled=false}
   catch(err){city.replaceChildren(new Option('Não foi possível consultar os municípios',''))}
  });
  q('ecoRefreshFeature').addEventListener('click',loadFeature);
  q('ecoSaveFeature').addEventListener('click',async()=>{
   if(!ready)return;
   const next=features();
   if(next.appLocalizacaoObrigatoria&&!next.appLocalizacaoHabilitada)return;
   if(!confirm('Confirmar alteração dos requisitos de cadastro no app da cliente? Use somente após homologação da migração e dos testes de segurança.'))return;
   const r=await DC.api('/api/admin/regras-operacionais',{method:'POST',body:JSON.stringify(next)});
   if(!r.ok){DC.toast(r.error||'Não foi possível aplicar as opções.',true);return}
   DC.toast('Configuração gravada no backend. Verifique o aplicativo e os testes reais.');await loadFeature();
  });
  loadFeature();
 }
 function ordinaryDrawer(id){
  const n=byId[id];if(!n)return;
  const h=getHealth(id),link=destination(id);
  const html='<div class="eco-drawer"><div class="eco-drawer-kicker">INSPECTOR / '+esc(id.toUpperCase())+'</div><div class="eco-drawer-hero"><strong>'+esc(n.title)+'</strong><p>'+esc(n.summary||'Sem descrição disponível')+'</p></div>'+
   '<div class="eco-note"><b style="color:'+h.tone+'">'+esc(h.label)+'</b> · '+esc(h.note)+'</div>'+
   '<div class="eco-drawer-subheading">O que verificar</div><div class="eco-drawer-tasks">'+(n.actions||[]).map((task,i)=>'<div><b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(task)+'</span></div>').join('')+'</div>'+
   '<div class="eco-note">Sem evidência específica, este módulo permanece neutro. Abrir a área não confirma funcionamento ou correção.</div></div>';
  DC.openDrawer(n.title,html,{footer:'<a class="dc-btn primary" href="'+esc(link)+'">Abrir módulo ↗</a><button class="dc-btn" id="ecoVerifyInDrawer" type="button">Atualizar testes</button>'});
  document.querySelector('#ecoVerifyInDrawer')?.addEventListener('click',verify);
 }
 window.openEcosystemNode=id=>{
  selectedHealth=id;
  if(id==='cliente-login')loginDrawer();else ordinaryDrawer(id);
 };
 $('inspectNode').onclick=()=>window.openEcosystemNode(selectedHealth);
 $('refreshHealth').onclick=verify;
 selectedHealth=typeof selected==='string'?selected:'cliente';
 updateView();
 verify();
})();
.eco-feature-drawer{--eco-line:#284b56;width:min(880px,97vw);background:#081623;border-left:1px solid #315966}
.eco-feature-drawer .dc-drawer-head{background:#0d2b36;border-bottom:1px solid #2d5b5a}
.eco-feature-drawer .dc-drawer-body{background:#081724;padding:0}
.eco-drawer{padding:16px 18px 26px;display:grid;gap:13px;color:#d5e9f1}
.eco-drawer-kicker{color:#74d9bb;font:750 9px/1.3 ui-monospace,Consolas,monospace;letter-spacing:.1em}
.eco-drawer-hero{padding:15px;border:1px solid #2e555d;border-radius:12px;background:linear-gradient(130deg,#123643,#0b2433)}
.eco-drawer-hero strong{font-size:17px;color:#f2fffd}
.eco-drawer-hero p{font-size:10.5px;color:#a1bac7;line-height:1.6;margin:7px 0 0}
.eco-option{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 13px;border-radius:9px;border:1px solid #294754;background:#0e2230}
.eco-option>div{display:grid;gap:4px}.eco-option strong{font-size:11px}.eco-option span{font-size:9.5px;color:#8ca9b8;line-height:1.4}
.eco-option input{accent-color:#62dcbc;width:17px;height:17px;cursor:pointer;flex:none}
.eco-option input:disabled{opacity:.4;cursor:not-allowed}
.eco-drawer-subheading{font:750 10px/1.4 ui-monospace,Consolas,monospace;color:#91d7ca;letter-spacing:.05em;margin-top:5px}
.eco-note{background:#102d31;border:1px solid #2b615a;border-radius:9px;color:#a2cecb;font-size:10px;line-height:1.55;padding:11px 12px}
.eco-preview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;border:1px solid #274654;background:#0c2030;padding:12px;border-radius:10px}
.eco-preview label{display:grid;gap:6px;font-size:10px;color:#accbdb}.eco-preview input,.eco-preview select{min-width:0;width:100%;padding:9px;border:1px solid #315567;border-radius:7px;background:#0a1a29;color:#d5e9f1}
.eco-preview input:disabled{opacity:.6}.eco-preview>div{display:grid;gap:9px}
.eco-drawer-tasks{display:grid;gap:8px}.eco-drawer-tasks>div{display:flex;gap:12px;align-items:start;border:1px solid #244654;border-radius:8px;padding:12px}.eco-drawer-tasks b{color:#76e5c4;font-size:10px}.eco-drawer-tasks span{font-size:10.5px;line-height:1.5}
@media(max-width:620px){.eco-preview{grid-template-columns:1fr}.eco-drawer{padding:12px}.eco-option{gap:8px}}

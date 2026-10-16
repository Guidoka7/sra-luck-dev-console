/* Firebase shares the Web Push settings drawer and notification functions. */
(()=>{'use strict';
 const API='/api/infra-scan?mode=push-firebase';
 async function mount(root){
  root.innerHTML='<p class="dc-note">Conferindo Firebase no envio do Admin…</p>';
  const r=await DC.api(API,{timeout:30000});if(!root.isConnected)return;
  if(!r.ok||!r.data?.adminDisponivel){root.innerHTML='<div class="dc-warn-box">Não foi possível confirmar o Firebase no Admin. Os templates continuam na área de Notificações.</div>';return;}
  const d=r.data,f=d.firebase;
  root.innerHTML=`<div class="dc-note"><strong>Firebase · Android</strong><p>${f?.validado?'Conta autenticada no envio do Admin':f?.configurado?'Conta cadastrada; validação pendente':'Ainda não integrado ao envio do Admin'}</p><p>Projeto: ${DC.esc(f?.projeto||'Não informado')} · Dispositivos: ${f?.dispositivos??'—'}</p><p>Uma única régua, os mesmos templates, variáveis, avisos da jornada, envios manuais e lotes para Web e Android. A autenticação não comprova recebimento no aparelho.</p>${d.canConfigure?`<button class="dc-btn primary" type="button" data-push-firebase-link ${d.credencialSalva&&d.compartilhado?'':'disabled'}>Usar Firebase já cadastrado</button>`:''}${!d.compartilhado?'<p>O Admin publicado ainda precisa receber a integração unificada.</p>':''}<p>${d.credencialSalva?'A credencial salva no Console será usada no backend, sem copiar o JSON para o navegador.':'Cadastre a conta Firebase no cofre técnico para reaproveitá-la.'}</p></div>`;
  root.querySelector('[data-push-firebase-link]')?.addEventListener('click',async e=>{
   const result=await DC.action(e.currentTarget,()=>DC.api(API,{method:'POST',body:{action:'integrate'},timeout:60000}));
   if(result?.ok){DC.toast(result.data.mensagem);await mount(root);}
  });
 }
 document.addEventListener('DOMContentLoaded',()=>{document.addEventListener('click',e=>{if(e.target.closest('[data-open-shared-push]'))window.openProvider?.('web_push');});});
 window.DCPushFirebase={mount};
})();

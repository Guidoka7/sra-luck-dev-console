(() => {
"use strict";
const $=id=>document.getElementById(id);
const path="/api/sra-proxy?path="+encodeURIComponent("/api/admin/marketing-acesso/config");
const state={canManage:false,configured:false};
function alertText(text,ok=false){const el=$("cfgAlert");el.textContent=text;el.hidden=false;el.classList.toggle("success",ok)}
function rules(){
 const a=$("password").value,b=$("confirmPassword").value;
 const tests={Length:a.length>=12&&a.length<=128,Letter:/[A-Za-zÀ-ÿ]/.test(a),Number:/[0-9]/.test(a),Symbol:/[^\p{L}\p{N}\s]/u.test(a),Match:a.length>0&&a===b};
 for(const [k,v] of Object.entries(tests)){
   const el=$("rule"+k);el.classList.toggle("pass",v);el.textContent=(v?"✓ ":"○ ")+
    ({Length:"12 caracteres ou mais",Letter:"Letras",Number:"Números",Symbol:"Símbolo especial",Match:"Senhas correspondentes"})[k];
 }
 $("cfgSave").disabled=!state.canManage||!Object.values(tests).every(Boolean);
}
async function refresh(){
 const r=await DC.api(path);
 if(!r.ok){
   state.canManage=false;
   $("cfgBadge").textContent="Verificação indisponível";
   $("cfgBadge").className="mk-settings-state warn";
   $("cfgUpdated").textContent="—";
   alertText(r.error||"Conexão ao backend não comprovada. Não é possível salvar.");
   rules();return;
 }
 state.canManage=true;state.configured=r.data.configurada===true;
 $("cfgBadge").textContent=state.configured?"Proteção configurada":"Senha ainda não definida";
 $("cfgBadge").className="mk-settings-state "+(state.configured?"success":"warn");
 $("cfgSave").querySelector("span").textContent=state.configured?"Trocar senha e revogar acessos":"Salvar e proteger Marketing";
 $("cfgUpdated").textContent=r.data.atualizadaEm?new Date(r.data.atualizadaEm).toLocaleString("pt-BR"):"Não configurada";
 $("cfgAlert").hidden=true;
 rules();
}
$("cfgForm").addEventListener("submit",async e=>{
 e.preventDefault();if($("cfgSave").disabled)return;
 if(!confirm(state.configured?"Confirmar troca? Liberações anteriores da aba Marketing serão revogadas.":"Definir senha para proteger a aba Marketing do painel administrativo?"))return;
 const senha=$("password").value;
 $("cfgSave").disabled=true;
 const r=await DC.api(path,{method:"PUT",body:{senha},timeout:22000});
 $("password").value="";$("confirmPassword").value="";
 if(!r.ok){alertText(r.error||"Falha ao salvar. Nenhuma alteração confirmada.");await refresh();return}
 await refresh();
 alertText("Senha salva no servidor. As liberações anteriores foram revogadas. Confirme o funcionamento no ambiente de homologação.",true);
 DC.toast("Senha de Marketing atualizada.");
});
for(const id of ["password","confirmPassword"])$(id).addEventListener("input",rules);
for(const [button,input] of [["revealPassword","password"],["revealConfirm","confirmPassword"]]){
 $(button).addEventListener("click",()=>{
   const field=$(input);const show=field.type==="password";field.type=show?"text":"password";
   $(button).setAttribute("aria-label",show?"Ocultar senha":"Mostrar senha");
   $(button).innerHTML=show?'<i data-lucide="eye-off"></i>':'<i data-lucide="eye"></i>';
   window.lucide?.createIcons();
 });
}
$("cfgReload").onclick=refresh;
(async()=>{window.lucide?.createIcons();const user=await DC.guard();if(user)await refresh();else{state.canManage=false;rules()}})();
})();
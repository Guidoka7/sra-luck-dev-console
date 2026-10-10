(() => {
 "use strict";
 const $ = id => document.getElementById(id);
 const form = $("loginForm"), email = $("email"), password = $("password");
 const button = $("submit"), label = $("submitLabel"), message = $("authState");
 const permitted = user => {
   const p = user?.permissions || user?.effectivePermissions || [];
   return Array.isArray(p) && (p.includes("*") || p.includes("monitoring.view"));
 };
 let pending = false;
 function notify(text, success = false) {
   message.hidden = false;
   message.textContent = text;
   message.classList.toggle("is-success", success);
 }
 function busy(active) {
   pending = active; button.disabled = active;
   label.textContent = active ? "Validando suas credenciais…" : "Entrar no ecossistema";
   button.setAttribute("aria-busy", String(active));
 }
 async function request(url,options={}) {
   try {
     const response = await fetch(url,{
       credentials:"same-origin",
       cache:"no-store",
       ...options,
       headers:{"Content-Type":"application/json",...(options.headers || {})}
     });
     const data = await response.json().catch(()=>({}));
     return {ok:response.ok,status:response.status,data};
   } catch {
     return {ok:false,status:0,data:{erro:"Conexão indisponível. Verifique a internet e tente novamente."}};
   }
 }
 function enterMap() {
   if (window.location.protocol === "file:") {
     notify("O login requer o Dev Console publicado em ambiente autenticado.");
     return;
   }
   message.hidden = false;
   notify("Identidade confirmada. Abrindo o Mapa do Ecossistema…",true);
   window.setTimeout(()=>window.location.replace("mapa-ecossistema.html"),210);
 }
 async function checkExisting() {
   if(window.location.protocol==="file:")return;
   const result = await request("/api/auth/session");
   if(result.ok && result.data?.autenticado && permitted(result.data.user)) enterMap();
 }
 $("togglePass").addEventListener("click", () => {
   const show = password.type === "password";
   password.type = show ? "text" : "password";
   const toggle = $("togglePass");
   toggle.setAttribute("aria-pressed", String(show));
   toggle.setAttribute("aria-label", show ? "Ocultar senha" : "Mostrar senha");
   toggle.innerHTML = show ? '<i data-lucide="eye-off"></i>' : '<i data-lucide="eye"></i>';
   window.lucide?.createIcons();
 });
 form.addEventListener("submit", async event => {
   event.preventDefault();
   if(pending)return;
   const mail=email.value.trim().toLowerCase();
   const secret=password.value;
   if(!mail || !email.validity.valid || !secret) {
     notify("Informe um e-mail válido e sua senha para continuar.");
     (!mail || !email.validity.valid ? email : password).focus();return;
   }
   message.hidden=true;
   busy(true);
   try {
     const res=await request("/api/auth/login",{method:"POST",body:JSON.stringify({email:mail,password:secret})});
     if(!res.ok) {
       notify(res.data?.erro || "Não foi possível autenticar. Confira os dados informados.");
       return;
     }
     // A sessão autenticada retorna as permissões efetivas, verificadas no backend.
     const session=await request("/api/auth/session");
     if(!session.ok || !session.data?.autenticado || !permitted(session.data.user)){
       notify("A identidade foi autenticada, mas este perfil não tem permissão de monitoramento do mapa. Solicite acesso ao responsável.");
       return;
     }
     password.value="";
     enterMap();
   } finally {busy(false)}
 });
 function sceneMotion(){
   if(!window.matchMedia || window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
   const scene=document.querySelector(".eco-login-scene"),network=document.querySelector(".eco-scene-network");
   if(!scene || !network)return;
   let scheduled=false,fx=0,fy=0;
   scene.addEventListener("pointermove",e=>{
     if(e.pointerType==="touch")return;
     const rect=scene.getBoundingClientRect();
     fx=((e.clientX-rect.left)/rect.width-.5)*11;
     fy=((e.clientY-rect.top)/rect.height-.5)*8;
     if(scheduled)return;
     scheduled=true;
     requestAnimationFrame(()=>{
       network.style.translate=fx.toFixed(2)+"px "+fy.toFixed(2)+"px";
       scheduled=false;
     });
   },{passive:true});
   scene.addEventListener("pointerleave",()=>{network.style.translate="0 0"},{passive:true});
 }
 window.lucide?.createIcons();
 sceneMotion();
 checkExisting();
})();
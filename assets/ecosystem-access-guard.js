/* Portal do Ecossistema — sessão/role check antes de liberar a interface.
 * A autorização real para dados permanece nos endpoints RBAC. */
(() => {
 "use strict";
 const root=document.documentElement;
 root.classList.add("eco-auth-pending");
 const permission=user=>{
   const p=user?.permissions || [];
   return Array.isArray(p) && (p.includes("*")||p.includes("monitoring.view"));
 };
 async function gate() {
   if(location.protocol==="file:") {
     root.classList.remove("eco-auth-pending");
     root.classList.add("eco-auth-local-demo");
     return false;
   }
   try{
     const r=await fetch("/api/auth/session",{cache:"no-store",credentials:"same-origin",headers:{"Accept":"application/json"}});
     if(!r.ok)throw new Error("Session validation failed");
     const data=await r.json();
     if(data?.autenticado && permission(data?.user)){
       root.classList.remove("eco-auth-pending");
       root.classList.add("eco-auth-ok");
       return true;
     }
   }catch{}
   location.replace("mapa-acesso.html");
   return false;
 }
 window.ecoAccessReady=gate();
})();
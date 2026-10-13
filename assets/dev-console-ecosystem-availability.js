/* Visual implementation maturity, independent from the operational health LED.
 * 'validar' is NOT an unimplemented feature. Readiness must never be inferred
 * from HTTP 200, a stored credential, or an absent diagnostic.
 */
(function(root){
 'use strict';
 const activationPending=Object.freeze({
  'int-ca':'Conta Azul: ativação e conexão funcional ainda não comprovadas.',
  'fin-ca':'Conta Azul (Financeiro): leitura e conciliação ainda não homologadas.',
  'int-google':'Agenda Google: conector e sincronização ainda não comprovados.'
 });
 const unreadyStates=new Set(['not_configured','missing']);
 function assess(node,canonical,providerCheck){
  const actual=canonical||node;
  if(!actual)return {state:'normal',label:'',reason:''};
  if(node?.qaManual===true)return {state:'pending',label:'QA específico pendente',
   reason:'Este submódulo exige ensaio no dispositivo ou contrato editável próprio. A API vinculada não comprova esta funcionalidade.'};
  // A planned feature remains planned even if a shared endpoint responds.
  if(actual.status==='planejado')
   return {state:'pending',label:'Previsto',reason:'Funcionalidade prevista; implementação integral ainda não confirmada.'};
  if(providerCheck&&unreadyStates.has(providerCheck.state))
   return {state:'pending',label:'Pendente de ativação',
    reason:'O diagnóstico específico do provedor indica '+(providerCheck.state==='missing'?'conector ausente.':'conector sem configuração.')};
  if(Object.hasOwn(activationPending,actual.id)){
   if(providerCheck?.state==='responsive'&&providerCheck.level==='provider-specific')
    return {state:'normal',label:'',reason:''};
   return {state:'pending',label:'Pendente de ativação',reason:activationPending[actual.id]};
  }
  return {state:'normal',label:'',reason:''};
 }
 const api={assess};
 root.EcoAvailability=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);

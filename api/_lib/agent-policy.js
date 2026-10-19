'use strict';
const crypto = require('node:crypto');
const vm = require('node:vm');
const READ_TOOLS = ['crm_sync_progress','crm_audit_history','system_monitoring_status','mcp_capabilities'];
const STATES = ['preparing','draft','committing','awaiting_ci','deploying','verifying','resolved','not_resolved','unknown','failed'];
function evidencePath(problem) {
  const pkg=problem?.pacote||{};
  const candidates=[pkg.arquivo,pkg.componente];
  for(const sample of pkg.amostras||[]) {
    const stack=String(sample.detalhes?.stack||'');
    candidates.push(...(stack.match(/(?:src\/(?:components|pages)|assets)\/[A-Za-z0-9_/-]+\.(?:tsx|jsx|js|css)/g)||[]));
  }
  return candidates.find(allowedPath)||null;
}
function fail(code) { throw Object.assign(new Error(code), {code, status:409}); }
function hash(x) { return crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'); }
function allowedPath(path) {
  return typeof path === 'string' && path.length < 180 && !/(^|\/)\.|\\|\/\/|%|(?:auth|login|session|permission|rbac|finance|billing|payment|crm|supabase|secret|token|config|service.worker)/i.test(path)
    && /^(?:assets\/[a-zA-Z0-9_/-]+\.(?:js|css)|src\/(?:components|pages)\/[a-zA-Z0-9_/-]+\.(?:tsx|jsx|css))$/.test(path);
}
function validatePatch(proposal, original, path) {
  if (!allowedPath(path) || !proposal || proposal.path !== path || typeof proposal.content !== 'string') fail('PATCH_SCOPE_DENIED');
  const next=proposal.content;
  if (Buffer.byteLength(original)>48000 || Buffer.byteLength(next)>48000 || next===original) fail('PATCH_SIZE_INVALID');
  const a=original.split('\n'), b=next.split('\n'); let start=0,end=0;
  while(start<Math.min(a.length,b.length)&&a[start]===b[start])start++;
  while(end<Math.min(a.length,b.length)-start&&a[a.length-1-end]===b[b.length-1-end])end++;
  const changed=Math.max(a.length-start-end,b.length-start-end);
  if(changed>60)fail('PATCH_TOO_LARGE');
  // Small UI repairs only. New remote execution, network calls or credentials require a separate review.
  const added=b.slice(start,b.length-end).join('\n');
  if(/(?:https?:\/\/|\bfetch\s*\(|\beval\s*\(|new\s+Function|child_process|\bprocess\.env|\brequire\s*\(|\bimport\s*\(|localStorage|sessionStorage|document\.cookie|innerHTML\s*=|dangerouslySetInnerHTML|Authorization|Bearer\s|sk-[a-zA-Z0-9]|service_role)/i.test(added))fail('PATCH_REQUIRES_REVIEW');
  if(path.endsWith('.js')) { try { new vm.Script(next); } catch { fail('PATCH_SYNTAX_INVALID'); } }
  if(typeof proposal.summary!=='string'||!proposal.summary.trim()||typeof proposal.test!=='string'||!proposal.test.trim())fail('PATCH_EXPLANATION_REQUIRED');
  return {path,content:next,summary:proposal.summary.slice(0,1000),test:proposal.test.slice(0,1000),changedLines:changed,checks:['Escopo de interface','Até 60 linhas','Validação estática; CI obrigatório após commit']};
}
function sourcesHealthy(found) {
  return found?.configurado===true && Array.isArray(found.problemas) && Array.isArray(found.fontes) && found.fontes.length>0 && found.fontes.every(x=>x.ok===true&&!x.naoConfigurado);
}
function resolvedEvidence({deployment,productionId,sha,found,problemId,since,now=Date.now()}) {
  if(!deployment || deployment.id!==productionId || deployment.readyState!=='READY' || deployment.target!=='production' || deployment.meta?.githubCommitSha!==sha)return false;
  // Error telemetry is a rolling 24h window; require a full observation window before asserting resolution.
  if(!Number.isFinite(Date.parse(since))||now-Date.parse(since)<86400000)return false;
  return sourcesHealthy(found)&&!found.problemas?.some(p=>p.id===problemId);
}
module.exports={READ_TOOLS,STATES,hash,fail,allowedPath,evidencePath,validatePatch,sourcesHealthy,resolvedEvidence};

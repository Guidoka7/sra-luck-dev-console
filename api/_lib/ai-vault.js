const crypto = require('node:crypto');
function key() {
  const source = String(process.env.DEV_SESSION_SECRET || '');
  if (source.length < 32) throw Object.assign(new Error('Cofre indisponível.'), {code:'VAULT_UNAVAILABLE'});
  return crypto.createHash('sha256').update('sra-luck-ai-v1:' + source).digest();
}
function seal(id, value) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from('ai-connection:' + id));
  return {cipher:Buffer.concat([cipher.update(value,'utf8'),cipher.final()]).toString('base64'),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64')};
}
function unseal(id, data) {
  if (!data) return '';
  const cipher = crypto.createDecipheriv('aes-256-gcm',key(),Buffer.from(data.iv,'base64'));
  cipher.setAAD(Buffer.from('ai-connection:' + id));
  cipher.setAuthTag(Buffer.from(data.tag,'base64'));
  return Buffer.concat([cipher.update(Buffer.from(data.cipher,'base64')),cipher.final()]).toString('utf8');
}
module.exports = {seal,unseal};

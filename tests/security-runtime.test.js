const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {body,rawBody,sameOrigin} = require('../api/_lib/http');
const {issueSession,verifyToken,SESSION_SECONDS} = require('../api/_lib/session');
process.env.DEV_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const profile={id:'test-user',auth_user_id:'test-auth',role:'viewer'};
function signed(payload) {
  const encoded=Buffer.from(JSON.stringify(payload)).toString('base64url');
  return encoded+'.'+crypto.createHmac('sha256',process.env.DEV_SESSION_SECRET).update(encoded).digest('base64url');
}
test('valid session succeeds but extra segments and oversized tokens fail',()=>{
  const token=issueSession(profile);
  assert.equal(verifyToken(token).sub,profile.id);
  assert.equal(verifyToken(token+'.extra'),null);
  assert.equal(verifyToken('a'.repeat(9000)),null);
});
test('signed malformed, future, expired and excessive lifetime claims fail',()=>{
  const now=Math.floor(Date.now()/1000);
  const valid={v:1,sub:profile.id,au:profile.auth_user_id,iat:now,exp:now+SESSION_SECONDS};
  for(const claims of [{iat:undefined},{iat:now+600},{exp:String(now+100)},{exp:now-1},{exp:now+SESSION_SECONDS+1},{iat:0}]) assert.equal(verifyToken(signed({...valid,...claims})),null);
});
test('parsed objects, buffers and strings cannot bypass body limits',async()=>{
  for(const value of [{payload:'x'.repeat(100)},Buffer.from('x'.repeat(100)),'x'.repeat(100)]) {
    await assert.rejects(body({body:value},20),{statusCode:413});
    await assert.rejects(rawBody({body:value},20),{statusCode:413});
  }
  assert.deepEqual(await body({body:{ok:true}},100),{ok:true});
  assert.deepEqual(await body({body:'{"ok":true}'},100),{ok:true});
});
test('cross-site metadata is denied even when Origin is omitted',()=>{
  assert.equal(sameOrigin({headers:{'sec-fetch-site':'cross-site',host:'example.com'}}),false);
  assert.equal(sameOrigin({headers:{origin:'https://evil.example',host:'example.com','x-forwarded-proto':'https'}}),false);
  assert.equal(sameOrigin({headers:{origin:'https://example.com',host:'example.com','x-forwarded-proto':'https'}}),true);
});

const https = require('node:https');
const dns = require('node:dns').promises;
const net = require('node:net');
const blocked = new net.BlockList();
for (const [ip,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]]) blocked.addSubnet(ip,prefix,'ipv4');
function failure(code,status=400) { return Object.assign(new Error(code),{code,status}); }
function endpoint(value) {
  let u;try {u=new URL(value);} catch {throw failure('INVALID_ENDPOINT');}
  if(u.protocol!=='https:' || (u.port&&u.port!=='443') || u.username || u.password || u.search || u.hash || net.isIP(u.hostname) || !u.hostname.includes('.') || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(u.hostname)) throw failure('INVALID_ENDPOINT');
  return u;
}
async function resolvePublic(host,resolve=dns.resolve4) {
  const addresses=await resolve(host);
  if(!addresses.length || addresses.length>32 || addresses.some(ip=>net.isIP(ip)!==4 || blocked.check(ip,'ipv4'))) throw failure('PRIVATE_ENDPOINT');
  return addresses[0];
}
// DNS validado e fixado no socket TLS: não há uma segunda resolução vulnerável a rebinding.
function safeFetchFor(base,{timeout=20000,secret='',auth='none',resolve,request=https.request}={}) {
  const target=endpoint(base);
  return async (input,init={})=>{
    const u=endpoint(typeof input==='string'?input:input instanceof URL?input.href:input.url);
    if(u.href!==target.href) throw failure('ENDPOINT_CHANGED');
    if(!['GET','POST','DELETE'].includes(init.method||'GET')) throw failure('METHOD_DENIED');
    const signal=init.signal?AbortSignal.any([init.signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout);
    if(signal.aborted) throw failure('TIMEOUT',504);
    const address=await Promise.race([resolvePublic(u.hostname,resolve),new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(failure('TIMEOUT',504)),{once:true}))]);
    const headers=Object.fromEntries(new Headers(init.headers||{}));
    for(const name of Object.keys(headers)) if(!['accept','content-type','anthropic-version','mcp-session-id','mcp-protocol-version','last-event-id'].includes(name) && !name.startsWith('mcp-param-')) delete headers[name];
    if(secret) headers[auth==='api-key'?'x-api-key':'authorization']=auth==='api-key'?secret:'Bearer '+secret;
    headers['accept-encoding']='identity';
    if(init.body && (typeof init.body!=='string'||Buffer.byteLength(init.body)>65536)) throw failure('REQUEST_TOO_LARGE');
    return new Promise((resolveResponse,reject)=>{
      let req;
      req=request(u,{method:init.method||'GET',headers,signal,lookup:(_host,options,cb)=>options?.all?cb(null,[{address,family:4}]):cb(null,address,4)},res=>{
        const status=res.statusCode||502;
        if(status>=300&&status<400){res.destroy();reject(failure('REDIRECT_DENIED',502));return;}
        if(status<200||status>=300){res.destroy();reject(failure('UPSTREAM_HTTP',status));return;}
        let bytes=0,finished=false;
        const stream=new ReadableStream({start(controller){
          res.on('data',chunk=>{if(finished)return;bytes+=chunk.length;if(bytes>1048576){finished=true;controller.error(failure('RESPONSE_TOO_LARGE',502));res.destroy();}else controller.enqueue(new Uint8Array(chunk));});
          res.on('end',()=>{if(!finished){finished=true;controller.close();}});res.on('error',e=>{if(!finished){finished=true;controller.error(e);}});
        },cancel(){finished=true;res.destroy();}});
        resolveResponse(new Response(status===204?null:stream,{status,headers:res.headers}));
      });
      req.on('error',e=>reject(signal.aborted?failure('TIMEOUT',504):failure('NETWORK_ERROR',502)));
      if(init.body)req.write(init.body);req.end();
    });
  };
}
module.exports={endpoint,resolvePublic,safeFetchFor,failure};

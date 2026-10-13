// Verifies the Cloudflare static artifact only. No network access or mutations.
// A successful static build never certifies API login or Sra Luck operations.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(base, 'dist');
const failures = [];
function requireFile(relative) {
 const full = path.join(dist, relative);
 if (!fs.existsSync(full) || !fs.statSync(full).isFile()) failures.push('Arquivo obrigatório ausente: '+relative);
 return full;
}
if (!fs.existsSync(dist) || !fs.statSync(dist).isDirectory()) {
 throw new Error('dist/ ausente. Execute npm run build:cloudflare antes da verificação.');
}
const required=['index.html','mapa-ecossistema.html','_headers','_redirects'];
required.forEach(requireFile);
const files=[];
function collect(relative) {
 for (const entry of fs.readdirSync(path.join(dist,relative),{withFileTypes:true})) {
  const rel=path.posix.join(relative,entry.name);
  if (entry.isSymbolicLink()) {failures.push('Link simbólico proibido: '+rel);continue}
  if (entry.isDirectory()) collect(rel);
  else if (entry.isFile()) files.push(rel);
 }
}
collect('');
const publicFile = file => file.endsWith('.html') && !file.includes('/') ||
 file.startsWith('assets/') || file==='_headers' || file==='_redirects';
for (const file of files) {
 if (!publicFile(file)) failures.push('Arquivo fora da lista estática: '+file);
 if (/^(?:api|supabase|scripts|tests|docs|node_modules|\.git|\.vercel)\//.test(file)) failures.push('Arquivo interno no pacote: '+file);
 if (/\.env|\.pem$|\.key$|\.sql$|\.map$/i.test(file)) failures.push('Arquivo sensível/depuração no pacote: '+file);
}
const root = fs.readdirSync(base).filter(x=>x.endsWith('.html')&&fs.statSync(path.join(base,x)).isFile());
const publishedHtml=files.filter(x=>x.endsWith('.html')&&!x.includes('/'));
if (publishedHtml.length!==root.length) failures.push('Cobertura de páginas: '+publishedHtml.length+'/'+root.length);
const assets=files.filter(x=>x.startsWith('assets/'));
if (!assets.length) failures.push('Nenhum asset publicado.');
const wrangler=fs.readFileSync(path.join(base,'wrangler.jsonc'),'utf8');
if (!/"directory"\s*:\s*"\.\/dist"/.test(wrangler)) failures.push('Wrangler deve publicar apenas ./dist.');
const headers=fs.existsSync(path.join(dist,'_headers'))?fs.readFileSync(path.join(dist,'_headers'),'utf8'):'';
if (!headers.includes('X-Content-Type-Options: nosniff')) failures.push('Headers de segurança ausentes.');
if (/^\/api\/|^\/api\*/m.test(headers)) failures.push('Headers /api indevidos em mirror estático.');
const redirects=fs.existsSync(path.join(dist,'_redirects'))?fs.readFileSync(path.join(dist,'_redirects'),'utf8'):'';
if (!redirects.includes('/ /index.html 200')) failures.push('Rota / indisponível.');
if (failures.length) throw new Error('Cloudflare build inválido:\n- '+failures.join('\n- '));
console.log('Cloudflare static: OK · '+files.length+' arquivos · '+publishedHtml.length+' páginas · '+assets.length+' assets. Sem APIs Vercel neste Worker.');

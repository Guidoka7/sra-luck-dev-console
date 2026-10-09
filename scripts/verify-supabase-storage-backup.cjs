#!/usr/bin/env node
"use strict";

/**
 * Offline integrity check for Supabase Storage exports in a PRIVATE folder.
 * No network, no database reads/writes, no credential handling.
 *
 * Layout:
 *  <backup-dir>/storage-inventory.json  (trusted inventory exported by operator)
 *  <backup-dir>/storage/<bucket-id>/<object-key> (private copied bytes)
 *  <backup-dir>/storage-backup-manifest.json (generated here, never commit)
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const INVENTORY = "storage-inventory.json";
const MANIFEST = "storage-backup-manifest.json";
const SHA256 = /^[a-f0-9]{64}$/;

function checkRoot(folder) {
  if (!folder) throw new Error("Pasta privada de backup obrigatória.");
  const root = fs.realpathSync(folder);
  if (!fs.statSync(root).isDirectory()) throw new Error("Backup não é uma pasta.");
  try {
    const gitRoot = fs.realpathSync(execFileSync("git", ["-C", __dirname, "rev-parse", "--show-toplevel"], {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim());
    if (root === gitRoot || root.startsWith(gitRoot + path.sep)) {
      throw new Error("Pasta de backup dentro do Git: use destino privado externo.");
    }
  } catch (e) {
    if (String(e.message).includes("dentro do Git")) throw e;
    // Git may not exist when verifier is distributed without a checkout.
  }
  return root;
}

function readRegularJson(file) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error("Manifesto/inventário não deve ser link simbólico.");
  if (st.size > 15 * 1024 * 1024) throw new Error("Manifesto/inventário grande demais.");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function secureSegment(segment) {
  if (typeof segment !== "string" || !segment || segment === "." || segment === ".." ||
    segment.includes("\\") || segment.includes("/") || segment.includes("\0") ||
    /^[a-z]:/i.test(segment)) throw new Error("Nome de objeto/bucket inseguro.");
  return segment;
}

function relativeObjectPath(obj) {
  if (!obj || typeof obj !== "object" || !Number.isSafeInteger(obj.bytes) || obj.bytes < 0) {
    throw new Error("Inventário contém objeto sem tamanho válido.");
  }
  const bucket = secureSegment(obj.bucket);
  if (typeof obj.key !== "string" || !obj.key || obj.key.startsWith("/")) throw new Error("Caminho de objeto inválido.");
  const segments = obj.key.split("/").map(secureSegment);
  return path.join("storage", bucket, ...segments);
}

function inspectObject(dir, obj) {
  const rel = relativeObjectPath(obj);
  const full = path.resolve(dir, rel);
  const storageRoot = path.resolve(dir, "storage");
  if (!full.startsWith(storageRoot + path.sep)) throw new Error("Caminho fora do Storage.");
  const resolved = fs.realpathSync(full);
  const realStorage = fs.realpathSync(storageRoot);
  if (!resolved.startsWith(realStorage + path.sep)) throw new Error("Objeto redirecionado para fora do backup.");
  const st = fs.lstatSync(full);
  if (!st.isFile() || st.isSymbolicLink()) throw new Error("Objeto não é arquivo regular.");
  if (st.size !== obj.bytes) throw new Error("Tamanho do objeto não coincide com inventário.");
  const hash = crypto.createHash("sha256");
  const fd = fs.openSync(full, "r");
  try {
    const buf = Buffer.allocUnsafe(1024 * 1024);
    let read;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) hash.update(buf.subarray(0, read));
  } finally { fs.closeSync(fd); }
  return { path: rel.split(path.sep).join("/"), bytes: st.size, sha256: hash.digest("hex") };
}

function scanFiles(dir) {
  const root = path.join(dir, "storage");
  const results = [];
  function go(folder) {
    for (const ent of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, ent.name);
      if (ent.isSymbolicLink()) throw new Error("Storage contém link simbólico.");
      if (ent.isDirectory()) go(full);
      else if (ent.isFile()) results.push(path.relative(dir, full).split(path.sep).join("/"));
      else throw new Error("Storage contém entrada não regular.");
    }
  }
  go(root);
  return results.sort();
}

function validateInventory(inv, ref) {
  if (!/^[a-z]{20}$/.test(ref || "") || inv?.projectRef !== ref) throw new Error("Projeto Supabase divergente.");
  if (!Array.isArray(inv.buckets) || !Array.isArray(inv.objects) ||
      !Number.isSafeInteger(inv.expectedObjectCount) || inv.expectedObjectCount !== inv.objects.length ||
      !Number.isSafeInteger(inv.expectedBytes) || inv.expectedBytes < 0) {
    throw new Error("Inventário incompleto: faltam contagens explícitas de objetos e bytes.");
  }
  const buckets = new Set(inv.buckets.map(secureSegment));
  if (buckets.size !== inv.buckets.length) throw new Error("Bucket duplicado.");
  const keys = new Set();
  let bytes = 0;
  for (const item of inv.objects) {
    if (!buckets.has(item.bucket)) throw new Error("Objeto referencia bucket não inventariado.");
    const rel = relativeObjectPath(item);
    if (keys.has(rel)) throw new Error("Objeto duplicado no inventário.");
    keys.add(rel);
    bytes += item.bytes;
  }
  if (!Number.isSafeInteger(bytes) || bytes !== inv.expectedBytes) throw new Error("Total de bytes não confere.");
  return { count:inv.objects.length, bytes };
}

function checkCopies(dir, inv) {
  const expected = inv.objects.map(obj => relativeObjectPath(obj).split(path.sep).join("/")).sort();
  const actual = scanFiles(dir);
  if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error("Há objetos ausentes ou arquivos extras no backup.");
  const records = inv.objects.map(obj => inspectObject(dir, obj)).sort((a,b)=>a.path.localeCompare(b.path));
  return records;
}

function generate(folder, ref) {
  const dir = checkRoot(folder);
  const output = path.join(dir, MANIFEST);
  if (fs.existsSync(output)) throw new Error("Manifesto já existe; não sobrescrever.");
  const inv = readRegularJson(path.join(dir, INVENTORY));
  const info = validateInventory(inv, ref);
  const manifest = { version:1, projectRef:ref, generatedAt:new Date().toISOString(),
    expectedBuckets:inv.buckets.length, expectedObjectCount:info.count, expectedBytes:info.bytes,
    inventoryHash:crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, INVENTORY))).digest("hex"),
    files:checkCopies(dir, inv) };
  fs.writeFileSync(output, JSON.stringify(manifest, null, 2) + "\n", { flag:"wx", mode:0o600 });
  return manifest;
}

function verify(folder, ref) {
  const dir = checkRoot(folder);
  const invPath = path.join(dir, INVENTORY);
  const inv = readRegularJson(invPath);
  const info = validateInventory(inv, ref);
  const manifest = readRegularJson(path.join(dir, MANIFEST));
  const invHash = crypto.createHash("sha256").update(fs.readFileSync(invPath)).digest("hex");
  if (manifest.version !== 1 || manifest.projectRef !== ref || manifest.inventoryHash !== invHash ||
      manifest.expectedBuckets !== inv.buckets.length || manifest.expectedObjectCount !== info.count ||
      manifest.expectedBytes !== info.bytes || !Array.isArray(manifest.files) || manifest.files.length !== info.count) {
    throw new Error("Manifesto não corresponde ao inventário.");
  }
  const copies = checkCopies(dir, inv);
  const registered = new Map();
  for (const f of manifest.files) {
    if (typeof f.path !== "string" || !SHA256.test(f.sha256) || !Number.isSafeInteger(f.bytes) ||
        registered.has(f.path)) throw new Error("Manifesto inválido.");
    registered.set(f.path, f);
  }
  for (const obj of copies) {
    const saved = registered.get(obj.path);
    if (!saved || saved.bytes !== obj.bytes || saved.sha256 !== obj.sha256) {
      throw new Error("Cópia Storage adulterada, ausente ou incompleta.");
    }
  }
  return { buckets:inv.buckets.length, objects:copies.length, bytes:info.bytes };
}

function main(argv=process.argv.slice(2)) {
  const [action,folder,ref] = argv;
  if (!["manifest","verify"].includes(action) || !folder || !ref || argv.length!==3) {
    throw new Error("Uso: node scripts/verify-supabase-storage-backup.cjs manifest|verify <pasta-privada> <project-ref>");
  }
  const res = action==="manifest" ? generate(folder,ref) : verify(folder,ref);
  const count = action==="manifest" ? res.expectedObjectCount : res.objects;
  console.log("Verificação local Storage: "+count+" arquivos. Nenhuma conexão ao Supabase.");
  console.log("AVISO: hash e inventário não comprovam exportação consistente nem restauração.");
}
if (require.main===module) {
  try { main(); } catch(e){ console.error("Storage backup: "+e.message); process.exitCode=1; }
}
module.exports={ validateInventory, relativeObjectPath, generate, verify };

#!/usr/bin/env node
"use strict";

/**
 * Verifica integridade física de exports já produzidos pelo Supabase CLI.
 * Não faz backup, conexão de rede, restauração ou qualquer operação no banco.
 * Os arquivos sensíveis permanecem em disco fora do repositório Git.
 */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const FILES = ["roles.sql", "schema.sql", "data.sql"];
const MANIFEST = "backup-manifest.json";

function requireProjectRef(projectRef) {
  if (!/^[a-z]{20}$/.test(projectRef || "")) throw new Error("Informe a referência Supabase de 20 letras minúsculas.");
  return projectRef;
}

function safeFolder(folder) {
  if (!folder || typeof folder !== "string") throw new Error("Informe um diretório de backup.");
  const root = fs.realpathSync(folder);
  if (!fs.statSync(root).isDirectory()) throw new Error("O caminho de backup deve ser um diretório.");
  try {
    const gitRoot = fs.realpathSync(
      execFileSync("git", ["-C", __dirname, "rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
    );
    if (root === gitRoot || root.startsWith(gitRoot + path.sep)) {
      throw new Error("Backup dentro do repositório Git: escolha um local externo e protegido.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("Backup dentro do repositório")) throw error;
    // Execução distribuída sem checkout Git: ainda verificar extensões/links individualmente.
  }
  return root;
}

function inspectFile(dir, name) {
  if (!FILES.includes(name)) throw new Error("Arquivo não autorizado no manifesto.");
  const full = path.join(dir, name);
  const stat = fs.lstatSync(full);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Os dumps devem ser arquivos regulares, não links.");
  if (stat.size <= 0) throw new Error("Arquivo de dump vazio: " + name);
  const sha256 = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
  return { name, bytes: stat.size, sha256 };
}

function generateManifest(folder, projectRef) {
  const dir = safeFolder(folder);
  const manifestPath = path.join(dir, MANIFEST);
  if (fs.existsSync(manifestPath)) throw new Error("Manifesto já existe; não será sobrescrito.");
  const manifest = {
    version: 1,
    projectRef: requireProjectRef(projectRef),
    generatedAt: new Date().toISOString(),
    files: FILES.map(name => inspectFile(dir, name)),
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  return { manifest, directory: dir };
}

function verifyManifest(folder, projectRef) {
  const dir = safeFolder(folder);
  const manifestPath = path.join(dir, MANIFEST);
  const stat = fs.lstatSync(manifestPath);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Manifesto inválido.");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (manifest.version !== 1) throw new Error("Versão de manifesto não suportada.");
  if (manifest.projectRef !== requireProjectRef(projectRef)) throw new Error("A referência do banco não coincide com o manifesto.");
  if (!Array.isArray(manifest.files) || manifest.files.length !== FILES.length || manifest.files.some((f, i) => f.name !== FILES[i])) {
    throw new Error("Manifesto incompleto ou contendo arquivos inesperados.");
  }
  for (const entry of manifest.files) {
    const current = inspectFile(dir, entry.name);
    if (entry.bytes !== current.bytes || entry.sha256 !== current.sha256) throw new Error("Backup alterado ou corrompido: " + entry.name);
  }
  return { projectRef: manifest.projectRef, filesChecked: FILES.length, bytes: manifest.files.reduce((sum, f) => sum + f.bytes, 0) };
}

function main(args = process.argv.slice(2)) {
  const [mode, folder, ref] = args;
  if (!["manifest", "verify"].includes(mode) || !folder || !ref) throw new Error("Uso: node scripts/verify-supabase-backup.cjs manifest|verify <pasta-fora-do-git> <project-ref>");
  if (mode === "manifest") {
    const { manifest } = generateManifest(folder, ref);
    console.log("Manifesto local criado para " + manifest.projectRef + "; 3 arquivos SQL.");
  } else {
    const result = verifyManifest(folder, ref);
    console.log("Integridade de arquivos aprovada: " + result.filesChecked + " dumps, " + result.bytes + " bytes.");
  }
  console.log("ATENÇÃO: esta verificação NÃO comprova que os dumps são restauráveis nem que o Storage foi copiado.");
}

if (require.main === module) {
  try { main(); }
  catch (e) { console.error("Falha de verificação de backup: " + (e instanceof Error ? e.message : String(e))); process.exitCode = 1; }
}

module.exports = { FILES, generateManifest, verifyManifest };

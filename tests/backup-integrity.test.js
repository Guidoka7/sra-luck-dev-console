"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { FILES, generateManifest, verifyManifest } = require("../scripts/verify-supabase-backup.cjs");

const REF = "grjjatjnbcxksvftoqiv";
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sraluck-backup-test-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [i, name] of FILES.entries()) fs.writeFileSync(path.join(root, name), "-- synthetic fixture " + (i + 1) + "\nselect 1;\n");
  return root;
}

test("gera manifesto offline e valida os três dumps", t => {
  const root = fixture(t);
  const { manifest } = generateManifest(root, REF);
  assert.equal(manifest.projectRef, REF);
  assert.equal(manifest.files.length, 3);
  assert.equal(verifyManifest(root, REF).filesChecked, 3);
});

test("rejeita corrupção silenciosa de um dump", t => {
  const root = fixture(t);
  generateManifest(root, REF);
  fs.appendFileSync(path.join(root, "data.sql"), "-- adulterado\n");
  assert.throws(() => verifyManifest(root, REF), /alterado ou corrompido/);
});

test("rejeita referência Supabase diferente", t => {
  const root = fixture(t);
  generateManifest(root, REF);
  assert.throws(() => verifyManifest(root, "xkoewdrblitvzxqpnvfk"), /não coincide/);
});

test("rejeita dump ausente e vazio", t => {
  const root = fixture(t);
  fs.rmSync(path.join(root, "schema.sql"));
  assert.throws(() => generateManifest(root, REF), /ENOENT/);
  fs.writeFileSync(path.join(root, "schema.sql"), "");
  assert.throws(() => generateManifest(root, REF), /vazio/);
});

test("rejeita links simbólicos em arquivos de backup", t => {
  const root = fixture(t);
  fs.rmSync(path.join(root, "roles.sql"));
  fs.symlinkSync(path.join(root, "schema.sql"), path.join(root, "roles.sql"));
  assert.throws(() => generateManifest(root, REF), /não links/);
});

test("rejeita criação de manifesto sobre manifesto já existente", t => {
  const root = fixture(t);
  generateManifest(root, REF);
  assert.throws(() => generateManifest(root, REF), /já existe/);
});

test("rejeita alteração na lista de arquivos do manifesto", t => {
  const root = fixture(t);
  generateManifest(root, REF);
  const file = path.join(root, "backup-manifest.json");
  const current = JSON.parse(fs.readFileSync(file, "utf8"));
  current.files[0].name = "secrets.env";
  fs.writeFileSync(file, JSON.stringify(current));
  assert.throws(() => verifyManifest(root, REF), /inesperados/);
});

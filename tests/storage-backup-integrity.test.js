"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { generate, verify, validateInventory, relativeObjectPath } = require("../scripts/verify-supabase-storage-backup.cjs");

const REF = "xkoewdrblitvzxqpnvfk";
const FILE_NAME = "storage-inventory.json";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sraluck-storage-fixture-"));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  fs.mkdirSync(path.join(root, "storage", "private-bucket", "arquivos"), { recursive:true });
  fs.mkdirSync(path.join(root, "storage", "empty-bucket"), { recursive:true });
  fs.writeFileSync(path.join(root, "storage", "private-bucket", "arquivos", "um.pdf"), "private dummy fixture");
  const len = Buffer.byteLength("private dummy fixture");
  const inv = {
    projectRef:REF, buckets:["private-bucket","empty-bucket"],
    expectedObjectCount:1, expectedBytes:len,
    objects:[{ bucket:"private-bucket",key:"arquivos/um.pdf",bytes:len }],
  };
  fs.writeFileSync(path.join(root, FILE_NAME), JSON.stringify(inv));
  return { root, inv };
}
function updateInv(root, inv) {fs.writeFileSync(path.join(root,FILE_NAME), JSON.stringify(inv));}

test("gera manifesto e valida bytes Storage fora do banco", t=>{
  const { root }=fixture(t);
  const m=generate(root,REF);
  assert.equal(m.expectedBuckets,2);
  assert.equal(m.expectedObjectCount,1);
  assert.equal(m.expectedBytes,Buffer.byteLength("private dummy fixture"));
  assert.equal(verify(root,REF).objects,1);
});

test("detecta conteúdo adulterado mesmo quando o tamanho permanece igual", t=>{
  const { root }=fixture(t);
  generate(root,REF);
  fs.writeFileSync(path.join(root,"storage","private-bucket","arquivos","um.pdf"),"private dummy fixturE");
  assert.throws(()=>verify(root,REF),/adulterada/);
});

test("detecta objeto ausente", t=>{
  const { root }=fixture(t);
  generate(root,REF);
  fs.rmSync(path.join(root,"storage","private-bucket","arquivos","um.pdf"));
  assert.throws(()=>verify(root,REF),/ausentes ou arquivos extras/);
});

test("detecta arquivos extras não inventariados", t=>{
  const { root }=fixture(t);
  generate(root,REF);
  fs.writeFileSync(path.join(root,"storage","private-bucket","novo.pdf"),"extra");
  assert.throws(()=>verify(root,REF),/ausentes ou arquivos extras/);
});

test("detecta inventário trocado depois do manifesto", t=>{
  const { root,inv }=fixture(t);
  generate(root,REF);
  updateInv(root,{...inv,extra:"tampered"});
  assert.throws(()=>verify(root,REF),/não corresponde/);
});

test("rejeita referência de outro Supabase", t=>{
  const { root }=fixture(t);
  assert.throws(()=>generate(root,"grjjatjnbcxksvftoqiv"),/Projeto Supabase divergente/);
});

test("rejeita paths de travessia, caminho absoluto e barras Windows", t=>{
  for(const key of ["../private.txt","/etc/passwd","foo/../private","foo\\bar"]) {
    assert.throws(()=>relativeObjectPath({bucket:"private-bucket",key,bytes:1}),/inseguro|inválido/);
  }
});

test("rejeita tamanhos omitidos, totais inconsistentes e bucket inexistente", t=>{
  const { inv }=fixture(t);
  assert.throws(()=>validateInventory({...inv,expectedBytes:999},REF),/Total de bytes/);
  assert.throws(()=>validateInventory({...inv,expectedObjectCount:2},REF),/incompleto/);
  assert.throws(()=>validateInventory({...inv,objects:[{...inv.objects[0],bucket:"outra"}]},REF),/bucket não inventariado/);
});

test("rejeita symlinks no diretório Storage", t=>{
  const { root }=fixture(t);
  const full=path.join(root,"storage","private-bucket","arquivos","um.pdf");
  fs.rmSync(full);
  fs.symlinkSync(path.join(root,FILE_NAME),full);
  assert.throws(()=>generate(root,REF),/link simbólico/);
});

test("não sobrescreve manifesto existente", t=>{
  const { root }=fixture(t);
  generate(root,REF);
  assert.throws(()=>generate(root,REF),/já existe/);
});

test("valida backup Storage vazio quando não há objetos", t=>{
  const { root }=fixture(t);
  fs.rmSync(path.join(root,"storage"),{ recursive:true,force:true });
  fs.mkdirSync(path.join(root,"storage"));
  updateInv(root,{projectRef:REF,buckets:[],expectedObjectCount:0,expectedBytes:0,objects:[]});
  assert.equal(generate(root,REF).expectedObjectCount,0);
  assert.equal(verify(root,REF).objects,0);
});

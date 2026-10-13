'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {connection}=require('../assets/dev-console-ecosystem-links.js');
const nodes={axis:{children:[{id:'a'},{id:'b'}]},a:{children:[]},b:{children:[]}};
test('collapsed child failure affects axis connection and selects failing diagnostic',()=>{
 const h=connection('axis',nodes,{axis:{key:'ok'},a:{key:'ok'},b:{key:'bad'}});
 assert.equal(h.key,'bad');assert.equal(h.target,'b');assert.equal(h.affected,1);
});
test('axis becomes green only when every mapped module has evidence',()=>{
 assert.equal(connection('axis',nodes,{axis:{key:'ok'},a:{key:'ok'}}).key,'unknown');
 assert.equal(connection('axis',nodes,{axis:{key:'ok'},a:{key:'ok'},b:{key:'ok'}}).key,'ok');
});
test('retesting recovers failure; attention remains amber and siblings stay independent',()=>{
 const h={axis:{key:'unknown'},a:{key:'bad'},b:{key:'warn'}};
 assert.equal(connection('axis',nodes,h).key,'bad');h.a.key='ok';
 assert.equal(connection('axis',nodes,h).key,'warn');
 assert.equal(connection('a',nodes,h).key,'ok');h.b.key='ok';
 assert.equal(connection('axis',nodes,h).key,'unknown');
});

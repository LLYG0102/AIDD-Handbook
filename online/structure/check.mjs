// Run from source with Node.js 24. No network or build artifacts required.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import './vendor/wasm.js';
import './engine.js';
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256(Buffer.from(globalThis.aiddRDKitWasm,'base64')),
  '64836395649f16aa1247341f0ec6b2fabb023fd86f2e6a70744559c472e38dfb');
assert.equal(sha256(readFileSync(new URL('./vendor/RDKit_minimal.js',import.meta.url))),
  'e6ba26be4e7c14935fade921d7576cb9a4f81741ad7575cc3e69435bf9330ed8');
const require=createRequire(import.meta.url);
globalThis.initRDKitModule=require('./vendor/RDKit_minimal.js');
const atlas=JSON.parse(readFileSync(new URL('../../src/atlas_structures.json',import.meta.url),'utf8'));
const entries=Object.entries(atlas).map(([name,r])=>[name,r.smiles]);
let id=0, respond, lastDiagram;
const run=globalThis.aiddLocalSearch(message=>{
  if(message.id!==id)return;
  if(message.type==='diagram')lastDiagram=message.svg;
  if(['invalid','results','error'].includes(message.type))respond(message);
});
const query=smiles=>new Promise(resolve=>{
  respond=resolve;
  run({id:++id,type:'search',smiles,entries});
});
assert.equal((await query('C1(C')).type,'invalid');
assert.equal((await query('CCO ethanol')).type,'invalid');
assert.equal((await query('[Xe]')).scored.filter(r=>r.found).length,0);
const indole=await query('c1ccc2[nH]ccc2c1');
assert.equal(indole.skipped,0);
assert.equal(indole.scored.length,entries.length);
const matches=indole.scored.filter(r=>r.found);
assert.equal(matches.length,25);
run({id,type:'draw',keys:[matches[0].key]});
assert.match(lastDiagram,/<ellipse/);
const imatinib=await query(atlas.imatinib.smiles);
assert.equal(imatinib.skipped,0);
assert(imatinib.scored[0].exact);
assert(imatinib.scored.every((row,i,rows)=>row.score>=0&&row.score<=1&&(!i||rows[i-1].score>=row.score)));
assert.deepEqual(imatinib.scored.slice(0,3).map(r=>[r.key,r.score.toFixed(3)]),[
  ['imatinib','1.000'],['nilotinib','0.517'],['ponatinib','0.398']
]);
console.log('RDKit.js structure checks passed:',entries.length,'drugs,',matches.length,'indole matches. Invalid input, empty hits, rendering, fingerprint scores and ordering verified.');

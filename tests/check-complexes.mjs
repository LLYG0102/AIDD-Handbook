// Check the source caches without a network, RDKit or the macOS UI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const read = name => JSON.parse(gunzipSync(readFileSync(new URL('../src/' + name + '.json.gz', import.meta.url))));
const models = Object.values(read('pockets')).flatMap(p => p.models);
const traces = read('protein_traces');
const contacts = read('contacts');
const key = m => [m.pid, m.lig, m.chain, m.num].join(':');
const length = ([x, y, z], [a, b, c]) => Math.hypot(x - a, y - b, z - c);
const ids = new Set(models.map(key));
assert(models.length && ids.size === models.length, 'Missing or duplicate pocket IDs');
assert.deepEqual(new Set(Object.keys(contacts)), ids, 'Contact coverage');
assert.deepEqual(new Set(Object.keys(traces)), new Set(models.map(m => m.pid)), 'Trace coverage');

const anchors = new Map(), chains = new Set();
let segments = 0, matches = 0, missingO = 0;
for (const [pid, parts] of Object.entries(traces)) {
  assert(parts.length, pid);
  for (const [chain, rows] of parts) {
    const label = pid + ':' + chain;
    assert(typeof chain === 'string' && rows.length, label);
    chains.add(label);
    segments++;
    let prev;
    for (const row of rows) {
      const [ss, num, name] = row.slice(6);
      const id = label + ':' + name + num;
      assert(row.length === 9 && ['H', 'E', 'C'].includes(ss) && typeof num === 'string' &&
        num && typeof name === 'string' && name && !anchors.has(id), id);
      const ca = row.slice(0, 3), oxygen = row.slice(3, 6);
      assert(ca.every(Number.isFinite), id);
      if (oxygen.every(v => v === null)) missingO++;
      else assert(oxygen.every(Number.isFinite) && length(oxygen, ca) > 0 &&
        length(oxygen, ca) < 3, id + ' invalid oxygen');
      if (prev) {
        const d = length(ca, prev);
        assert(d >= 2.6 && d <= 4.3, id + ' trace gap ' + d);
      }
      anchors.set(id, {ca, oxygen});
      prev = ca;
    }
  }
}

// Atom positions in contacts use the pocket's original order, not the order
// of the trace. Reconcile both caches using the chain and author residue ID.
const rules = {
  hbond: [2.3, 3.5, [7, 8], [7, 8]],
  hydrophobic: [3.2, 4.0, [6], [6]],
  metal: [1.7, 2.8, [7, 8, 16], [30]],
};
const totals = {hbond: 0, hydrophobic: 0, metal: 0};
let empty = 0;
for (const model of models) {
  const {atoms, residues, ligandCount} = model;
  const id = key(model);
  const xyz = atoms.map(a => a.slice(1, 4));
  const adjacent = atoms.map(() => []);
  for (const [i, j] of model.bonds) {
    adjacent[i].push(j);
    adjacent[j].push(i);
  }
  for (const [label, chain, amino, , start, count] of residues) {
    if (!amino) continue; // Zinc has no protein backbone.
    const site = [model.pid, chain, label.toUpperCase()].join(':');
    assert(anchors.has(site), site + ' absent from trace');
    const {ca, oxygen} = anchors.get(site);
    const present = (element, p) => atoms.slice(start, start + count).some(([n, ...q]) =>
      n === element && length(p, q) < 1e-6);
    assert(present(6, ca) && (oxygen[0] === null || present(8, oxygen)), site + ' misaligned');
    matches++;
  }
  assert(Array.isArray(contacts[id]), id);
  if (!contacts[id].length) empty++;
  const seen = new Set();
  for (const [type, r, i, j, d, atomA, atomB] of contacts[id]) {
    const pair = type + ':' + r, label = id + ' ' + pair;
    assert(Object.hasOwn(rules, type) && !seen.has(pair), label);
    seen.add(pair);
    assert([r, i, j].every(Number.isInteger) && residues[r] && i >= 0 && i < ligandCount, label);
    const [, , , nearest, start, count] = residues[r];
    assert(j >= start && j < start + count && [atomA, atomB].every(a => typeof a === 'string' && a.trim()), label);
    const [min, max, ligand, target] = rules[type];
    assert(ligand.includes(atoms[i][0]) && target.includes(atoms[j][0]), label + ' atom types');
    // Verify only bonds recorded in the offline pocket graph, which omits
    // inter-residue bonds. Chemical roles require the source CCD and PDB.
    if (type === 'hbond') {
      for (const [a, b] of [[i, j], [j, i]]) for (const k of adjacent[a]) {
        const dot = xyz[a].reduce((sum, c, t) => sum + (xyz[b][t] - c) * (xyz[k][t] - c), 0);
        assert(dot <= 1e-8, label + ' angle below 90 degrees');
      }
    }
    if (type === 'hydrophobic') {
      assert([...adjacent[i], ...adjacent[j]].every(a => atoms[a][0] === 6), label + ' polar neighbor');
    }
    const actual = length(xyz[i], xyz[j]);
    assert(Number.isFinite(d) && d >= nearest && Math.abs(d - actual) <= .005001 &&
      actual >= min - 1e-8 && actual <= max + 1e-8, label + ' distance ' + actual);
    totals[type]++;
  }
}
assert(Object.values(totals).every(n => n > 0), 'An interaction class has no entries');
console.log(`实验结构 ${Object.keys(traces).length} 个，${chains.size} 条链，${segments} 个片段，${anchors.size} 个 Cα，${missingO} 个羰基氧缺失。
口袋 ${models.length} 个，${matches} 个残基坐标一致。氢键候选 ${totals.hbond}，疏水接触 ${totals.hydrophobic}，锌近邻 ${totals.metal}。无候选的口袋 ${empty} 个。`);
// Use the app's actual mesh builder, camera and rasterizer. The substitute
// capsule records projected ligand atoms without painting over the protein.
globalThis.window = {};
await import('../src/ribbon.js');
const w = 234, h = 215;
const frame = {w, h, depth: new Float32Array(w * h), rgba: new Uint8ClampedArray(4 * w * h)};
const context = {putImageData() {}};
for (const m of models) {
  const id = key(m);
  const view = window.makeRibbon(m, traces[m.pid]);
  assert(view.binding.includes(view.primary), id + ' has no binding chain');
  const atoms = [];
  const project = (_, a, b) => {
    if (a === b) atoms.push(a);
  };
  view.paint(context, frame, null, 1, project, true, true, false);
  assert(frame.rgba.some((v, i) => i % 4 === 3 && v > 0), id + ' empty ribbon');
  const ligand = atoms.slice(-m.ligandCount);
  assert.equal(ligand.length, m.ligandCount, id);
  for (const [x, y, z] of ligand) {
    assert([x, y, z].every(Number.isFinite) && x > 0 && x < w && y > 0 && y < h, id + ' off-screen ligand');
    assert(view.overLigand(x, y), id + ' ligand hit test');
  }
}
console.log(`已渲染 ${models.length} 个全景，配体投影及点击范围正常。`);

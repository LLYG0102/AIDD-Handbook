// Exercise the actual viewer's initial camera offline, without a DOM or canvas.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { gunzipSync } from 'node:zlib';

const read = name => readFileSync(new URL('../src/' + name, import.meta.url));
const pockets = JSON.parse(gunzipSync(read('pockets.json.gz')));
const window = {};
vm.runInNewContext(read('pocket.js').toString(), { window }, { filename: 'pocket.js' });

const delta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const distance = (a, b) => Math.hypot(...delta(a, b));
const centroid = points => [0, 1, 2].map(i =>
  points.reduce((sum, p) => sum + p[i], 0) / points.length);
function handedness(p, i) {
  const [a, b, c] = delta(p[i + 1], p[i]);
  const [d, e, f] = delta(p[i + 2], p[i]);
  const [g, h, j] = delta(p[i + 3], p[i]);
  return a * (e * j - f * h) - b * (d * j - f * g) + c * (d * h - e * g);
}

// Reproduce the 0.8.3 all-atom sphere, framing margin and default zoom.
const oldRadii = {6: .37, 7: .38, 8: .37, 9: .34, 15: .46, 16: .46, 17: .47, 35: .51, 53: .55};
function oldCamera(raw, atoms, n) {
  const origin = centroid(raw);
  const points = raw.map(p => delta(p, origin));
  const radius = Math.max(...points.map((p, i) => {
    const z = atoms[i][0];
    return Math.hypot(...p) + (oldRadii[z] ?? .48) * (i < n || z === 30 ? 1 : .42);
  })) / (.94 * 1.12);
  return { points, radius };
}
function projectedSpan({points, radius}, n) {
  let span = 0;
  for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) {
    span = Math.max(span, Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1]));
  }
  return 100 * span / (2 * radius);
}

const contacts = JSON.parse(gunzipSync(read('contacts.json.gz')));
const before = [], after = [];
for (const {models} of Object.values(pockets)) for (const model of models) {
  const {atoms, ligandCount: n, residues, pid, lig} = model;
  const id = pid + '/' + lig;
  const raw = atoms.map(a => a.slice(1, 4));
  const snapshot = JSON.stringify(model);
  const camera = window.pocketGeometry(model, contacts[[model.pid, model.lig, model.chain, model.num].join(':')]);
  const {points, radius, focus} = camera;
  assert(JSON.stringify(model) === snapshot, id + ' changed source data');
  assert(Number.isFinite(radius) && radius > 0, id + ' invalid radius');
  assert(points.length === atoms.length && points.every(p =>
    p.length === 3 && p.every(Number.isFinite)), id + ' invalid coordinates');
  assert(Array.isArray(focus) && focus.length && new Set(focus).size === focus.length &&
    focus.every(i => Number.isInteger(i) && i >= 0 && i < residues.length), id + ' invalid focus');
  const ligand = points.slice(0, n);
  assert(Math.hypot(...centroid(ligand)) < 1e-6, id + ' off-center ligand');
  assert(ligand.every(p => Math.hypot(...p) <= radius), id + ' ligand clipped on rotation');

  // All pair distances preserve geometry. A non-coplanar quartet also rules out a mirror.
  let checkedOrientation = false;
  for (let i = 0; i < points.length; i++) {
    for (let j = 0; j < i; j++) {
      if (Math.abs(distance(points[i], points[j]) - distance(raw[i], raw[j])) > 1e-6)
        assert.fail(id + ' non-rigid transform at atoms ' + i + ', ' + j);
    }
    if (!checkedOrientation && i + 3 < points.length && Math.abs(handedness(raw, i)) > 1e-6) {
      assert(handedness(raw, i) * handedness(points, i) > 0, id + ' mirror transform');
      checkedOrientation = true;
    }
  }
  assert(checkedOrientation, id + ' no non-coplanar quartet');
  let next = n;
  for (const [name, , , d, start, count, a, b] of residues) {
    const label = id + ' contact ' + name;
    assert([start, count, a, b].every(Number.isInteger) && start === next && count > 0 &&
      start + count <= points.length && a >= 0 && a < n && b >= start && b < start + count, label);
    next += count;
    let nearest = Infinity;
    for (let j = start; j < next; j++) for (const p of ligand) {
      nearest = Math.min(nearest, distance(p, points[j]));
    }
    // Coordinates retain full precision, but contact distances are stored to 0.01 Å.
    assert(Math.abs(distance(points[a], points[b]) - nearest) < 1e-6 &&
      Math.abs(nearest - d) <= .005001, label);
  }
  assert.equal(next, points.length, id + ' incomplete residue index');
  before.push(projectedSpan(oldCamera(raw, atoms, n), n));
  after.push(projectedSpan(camera, n));
}
assert(after.length, 'No pocket models found');
function stats(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  return '中位数 ' + middle.toFixed(1) + '%，不足三分之一的有 ' + values.filter(p => p < 100 / 3).length + ' 个';
}
console.log('通过 ' + after.length + ' 个口袋的取景和刚性变换检查。配体原子中心的最大投影间距占画布短边的比例');
console.log('0.8.3  ' + stats(before) + '\n当前版 ' + stats(after));

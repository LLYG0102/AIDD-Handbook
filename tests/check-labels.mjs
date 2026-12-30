// Exercise the actual viewer and pointer handlers without a window or browser.
// Optionally pass an older app's Contents/Resources directory for comparison.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

const read = name => JSON.parse(gunzipSync(readFileSync(new URL('../src/' + name + '.json.gz', import.meta.url))));
const model = read('pockets').sti.models.find(m => m.pid === '2HYY');
const segments = read('protein_traces')[model.pid];
const width = 497, height = 449; // Odd dimensions also exercise density rounding on drag.
const rect = {left: 0, top: 0, width, height};
const noop = () => {};
let labels, leaders, badge, start, dash = false;
let layers;
const stack = [];
const ctx = {
  createImageData: (w, h) => ({data: new Uint8ClampedArray(w * h * 4)}),
  measureText: text => ({width:text.length * 7}),
  save() { stack.push(dash); }, restore() { dash = stack.pop(); },
  scale: noop, fill: noop, drawImage: noop, clearRect: noop,
  putImageData(image) {
    // Only copy the layers for the two full-resolution frames used in pan checks.
    // Pocket residues and ligand reuse the same backing pixels.
    if (layers) layers.push(image.data.slice());
  },
  stroke: noop, arc: noop, beginPath: noop,
  // Text, boxes and leaders are submitted in CSS pixels in both render passes.
  setLineDash(parts) { dash = !!parts.length; },
  moveTo(x, y) { start = [x, y]; },
  lineTo(x, y) { if (!dash) leaders.push({start, end:[x, y]}); },
  roundRect(x, y, w, h) { badge = {x, y, w, h}; },
  fillText(text, x, y) {
    const inside = ([u, v]) => u >= badge.x && v >= badge.y && u <= badge.x + badge.w && v <= badge.y + badge.h;
    assert(inside([x, y]), text + ' outside label');
    const leader = leaders.find(l => inside(l.end));
    assert(leader, text + ' missing leader');
    labels.set(text, {center:[x, y], anchor:leader.start});
  }
};

class Element extends EventTarget {
  isConnected = true;
  style = {setProperty:noop};
  classList = {toggle:noop};
  dataset = {};
  children = [];
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  querySelector() { return new Element(); }
  querySelectorAll() { return []; }
  setAttribute = noop;
  setPointerCapture = noop;
  getBoundingClientRect() { return rect; }
  getContext() { return ctx; }
}
let Viewer;
Object.assign(globalThis, {
  window:globalThis, chemistry:{contacts:read('contacts')}, HTMLElement:Element,
  document:{hidden:true, createElement:()=>new Element()},
  customElements:{get:()=>Viewer, define:(_, type)=>{ Viewer = type; }},
  MutationObserver:class { observe() {} disconnect() {} },
  ResizeObserver:class { observe() {} disconnect() {} },
  getComputedStyle:()=>({colorScheme:'dark'}), matchMedia:()=>new EventTarget()
});
const source = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + '/') : new URL('../src/', import.meta.url);
for (const script of ['ribbon','complexView','pocket','ball']) await import(new URL(script + '.js', source));
window.loadProteinTrace = async () => segments;
const view = new Viewer();
view.model = model;
async function frame(draw) {
  labels = new Map(); leaders = [];
  draw();
  await Promise.resolve(); // BallView uses a microtask for a hidden WebView.
  assert(labels.size, 'Missing labels');
  return labels;
}
await frame(() => view.connectedCallback());
const canvas = view.children.find(el => el.tabIndex === 0);
function pointer(type, x, y, buttons = 0, button = type === 'pointermove' ? -1 : 0, ctrlKey = false) {
  const e = Object.assign(new Event(type, {cancelable:true}), {button, pointerId:1, clientX:x, clientY:y, buttons, ctrlKey});
  canvas.dispatchEvent(e);
  canvas['on' + type]?.(e);
  return e;
}

const failures = [];
const distance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
async function check(name) {
  const initial = await frame(() => view.resetCamera());
  const {state} = view.scene;
  assert.equal(initial.size, state.full ? 1 : state.focus.length, name + ' label count');
  let previous = initial, max = 0, anchor = 0, changes = 0;
  function compare(next) {
    if (state.full) assert(state.ribbon.overLigand(...next.values().next().value.center), name + ' hit area');
    for (const [text, p] of previous) {
      const q = next.get(text);
      if (!q) { changes++; continue; }
      max = Math.max(max, distance(p.center, q.center));
      anchor = Math.max(anchor, distance(p.anchor, q.anchor));
    }
    previous = next;
  }
  pointer('pointerdown', 10, 10, 1);
  for (let i = 1; i <= 96; i++) compare(await frame(() => pointer('pointermove', 10 + i, 10 + i / 2, 1)));
  compare(await frame(() => pointer('lostpointercapture', 106, 58)));
  console.log(name + ': peak step ' + max.toFixed(2) + ' CSS px, anchor ' + anchor.toFixed(2) + ', dropped ' + changes);
  // A one-pixel drag turns ~0.017 radians. Allow several times the projected
  // movement of an atom at the edge of the viewport, including raster rounding.
  assert(anchor > 0, name + ' rotation had no effect');
  if (Math.max(max, anchor) > Math.hypot(width, height) * .025 || changes) failures.push(name);
  const reset = await frame(() => canvas.ondblclick());
  assert.deepEqual(reset, initial, name + ' reset');
  return reset;
}

// Compare the rendered silhouettes in their shared viewport. This catches a
// moving ligand badge on a stationary protein, as well as unintended rotation.
function assertTranslated(before, after, dx, dy, name) {
  const {width:w, height:h} = canvas;
  const sx = Math.round(dx * w / width), sy = Math.round(dy * h / height);
  let painted = 0, changed = 0;
  assert.equal(before.length, w * h * 4);
  assert.equal(after.length, before.length);
  for (let y = Math.max(0, -sy); y < Math.min(h, h - sy); y++) {
    for (let x = Math.max(0, -sx); x < Math.min(w, w - sx); x++) {
      const a = before[4 * (x + y * w) + 3] > 0;
      const b = after[4 * (x + sx + (y + sy) * w) + 3] > 0;
      if (a) painted++;
      if (a !== b) changed++;
    }
  }
  assert(painted && changed < painted * .01, name + ' pixels differ after pan: ' + changed + '/' + painted);
}
async function checkPan(name, dx, dy, ctrl = false) {
  layers = [];
  const initial = await frame(() => view.resetCamera());
  const before = layers;
  layers = null;
  const [x, y] = initial.values().next().value.center;
  const button = ctrl ? 0 : 2, buttons = ctrl ? 1 : 2;
  pointer('pointerdown', x, y, buttons, button, ctrl);
  const menu = pointer('contextmenu', x, y, buttons, button, ctrl);
  for (let i = 1; i <= 4; i++) {
    const step = await frame(() => pointer('pointermove', x + dx * i / 4, y + dy * i / 4, buttons, -1, ctrl));
    const center = step.get(initial.keys().next().value).center;
    assert(distance(center, [x + dx * i / 4, y + dy * i / 4]) < 1, name + ' drag at step ' + i);
  }
  layers = [];
  const moved = await frame(() => {
    pointer('pointerup', x + dx, y + dy, 0, button, ctrl);
    pointer('lostpointercapture', x + dx, y + dy);
    view.refresh();
  });
  assert.equal(moved.size, initial.size, name + ' missing labels after pan');
  for (const [text, original] of initial) {
    for (const part of ['center', 'anchor']) {
      const [u, v] = original[part];
      assert(distance(moved.get(text)[part], [u + dx, v + dy]) < 1, name + ' ' + text + ' ' + part + ' pan');
    }
  }
  assert(before.length && before.length === layers.length, name + ' missing pixel layer');
  before.forEach((image, i) => assertTranslated(image, layers[i], dx, dy, name + ' layer ' + i));
  layers = null;
  assert(menu.defaultPrevented, name + ' context menu interrupted right drag');
  console.log(name + (ctrl ? ': Ctrl + left' : ': right') + ' drag moved ' + dx + ', ' + dy + ' CSS px');
  return moved;
}

const originalFull = await check('2HYY protein');
const full = await checkPan('2HYY protein', 28, -30);
assert.deepEqual(await checkPan('2HYY protein', 28, -30, true), full, 'Ctrl + left pan');
const [x, y] = full.values().next().value.center;
assert(view.scene.state.ribbon.overLigand(x, y));
assert(!view.scene.state.ribbon.overLigand(...originalFull.values().next().value.center), 'stale ligand hit area');
await frame(() => {
  pointer('pointerdown', x, y, 1);
  pointer('lostpointercapture', x, y);
  pointer('click', x, y);
});
assert.equal(view.scene.state.full, false);
assert.equal(view.scene.state.mode, 3);
const contacts = await check('2HYY contacts');
// The initial labels touch both side margins, so move vertically in the pocket.
const panned = await checkPan('2HYY contacts', 0, 34);
assert.deepEqual(await frame(() => view.selectRange(true)), full, 'pocket pan affected protein');
assert.deepEqual(await frame(() => canvas.ondblclick()), originalFull, 'protein pan reset');
assert.deepEqual(await frame(() => view.selectRange(false)), panned, 'protein reset affected pocket');
const met = [...panned].find(([key]) => key.includes('Met318'))[1];
await frame(() => pointer('pointermove', ...met.center));
assert.equal(model.residues[view.scene.state.selected][0], 'Met318');
await frame(() => pointer('pointerleave', 0, 0));
assert.deepEqual(await frame(() => canvas.ondblclick()), contacts, 'pocket pan reset');
view.selectRange(false, 0);
await check('2HYY neighbors');
view.disconnectedCallback();
assert.deepEqual(failures, [], 'Labels jumped during rotation');

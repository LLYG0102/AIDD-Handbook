// Run the same classic scripts as the desktop app, without creating a WebView.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const file = process.argv[2] ? resolve(process.argv[2])
  : resolve(root, 'build/AIDDHandbook.app/Contents/Resources/chemistry.js');
const raw = readFileSync(file, 'utf8');
assert(/^\s*const chemistry\s*=/.test(raw), 'Expected generated chemistry.js');
const chemistry = JSON.parse(raw.replace(/^\s*const chemistry\s*=\s*/, '').replace(/;\s*$/, ''));
const context = vm.createContext({ chemistry });
for (const name of ['library', 'indications', 'clinical', 'explore', 'browse',
  'topicNotes', 'rxTaxonomy', 'lineage', 'directory', 'drugIndex']) {
  const filename = resolve(root, 'src', name + '.js');
  vm.runInContext(readFileSync(filename, 'utf8'), context, { filename });
}
const { groups, records, profile, diseaseList, topicNotes, topicNodes, byTarget,
  rxRoot, dxRoot, directories, familyNode, featuredSeries, clinicalData, briefs } =
  vm.runInContext(`({ groups, records, profile, diseaseList, topicNotes, topicNodes, byTarget,
    rxRoot, dxRoot, directories, familyNode, featuredSeries, clinicalData, briefs })`, context);
const { aa, extra, group, drug } = groups;
for (const k of drug) {
  const {pinyin, initials} = records[k];
  assert.match(pinyin, /^[a-z0-9]+$/, k);
  assert.match(initials, /^[a-z0-9]+$/, k);
  assert(pinyin.startsWith(initials[0]), k);
}
vm.runInContext(`
  for (const q of ['伊马替尼','ymtn','yimatini','imatinib','格列卫','2hyy']) {
    if (singleDrugHit(q)!=='sti') throw Error('Drug lookup: '+q);
  }
  for (const q of ['ymt','blf','lms','他汀']) {
    if (singleDrugHit(q)) throw Error('Ambiguous search: '+q);
  }
  for(const order of ['en','pinyin']){
    nameOrder=order;
    const names=drugNameList();
    if(names.length!==groups.drug.length||new Set(names.map(x=>x.k)).size!==names.length||
      names.some((d,i)=>i&&names[i-1].sort.localeCompare(d.sort,'en')>0))throw Error(order+' index');
  }
  loadDrugHistory(['invalid','sti','sti',null, 'azm','H','imi']);
  visitDrug('ibu');visitDrug('sti');visitDrug('H');
  if(recentDrugs.join()!=='sti,ibu,azm')throw Error('Recent entries');
  for(const k of groups.drug.slice(0,25))visitDrug(k);
  if(recentDrugs.join()!==groups.drug.slice(5,25).reverse().join())throw Error('History limit');
`, context);
console.log('药名表排序、拼音匹配、重名缩写与历史去重检查通过。');
const { svg, models, free, info, atlas, handbook, groupsByResidue, scaffolds, pockets } = chemistry;
const { keys, values, entries } = Object;
const present = value => Boolean(value?.length && value !== '—');
const count = predicate => drug.filter(predicate).length;
const index = (i, length) => Number.isInteger(i) && i >= 0 && i < length;
function unique(items, label) {
  const seen = new Set();
  for (const item of items) {
    assert(!seen.has(item), `${label}: duplicate ${item}`);
    seen.add(item);
  }
}
function same(items, expected, label) {
  unique(items, label);
  assert.deepEqual([...items].sort(), [...expected].sort(), label);
}
function checkModel({ atoms, bonds }, key) {
  assert(atoms.length && atoms.every(([z, x, y, v]) =>
    Number.isInteger(z) && z >= 0 && [x, y, v].every(Number.isFinite)), `${key}: coordinates`);
  assert(bonds.every(([a, b, order]) => index(a, atoms.length) && index(b, atoms.length)
    && a !== b && order > 0), `${key}: bond indices`);
}

same([...aa, ...extra, ...group, ...drug], keys(records), 'Library keys');
same(aa, [...'ACDEFGHIKLMNPQRSTVWY'], 'Standard amino acids');
same([...aa, ...extra], keys(free), 'Free amino acids');
same(group, keys(handbook), 'Handbook');
same(drug, keys(atlas), 'Atlas');
same(drug, keys(profile), 'Profiles');
same(keys(svg), keys(models), '2D/3D structures');
for (const [k, r] of entries(records)) {
  assert(r.key === k && r.cn && r.en && models[k], `${k}: incomplete record`);
}
for (const [k, model] of entries(models)) {
  assert(svg[k].startsWith('<svg'), `${k}: missing SVG`);
  checkModel(model, k);
}
for (const k of keys(free)) {
  const r = records[k];
  assert(free[k].formula && +free[k].mass > 0 && groupsByResidue[k], `${k}: free amino acid`);
  if (r.nonstandard) assert(aa.includes(r.parent), `${k}: parent`);
  if (r.pka != null) assert(Number.isFinite(r.pka) && models[k + '2'], `${k}: pKa or ionized form`);
}
for (const [k, ids] of entries(groupsByResidue)) {
  unique(ids, k);
  for (const g of ids) assert(handbook[g] && svg[k]?.includes(g), `${k}: group ${g}`);
}
for (const field of ['cn', 'en', 'cid', 'inchikey']) {
  unique(drug.map(k => String(records[k][field]).trim().toLowerCase()), field);
}
for (const k of drug) {
  const r = records[k];
  assert.match(r.source, /^(?:CCD:[A-Z0-9]{1,5}|CHEBI:[1-9][0-9]*)$/, k + ' source');
  if (pockets[k]) {
    const models = pockets[k].models;
    assert(models.length && models.every(m => r.source === 'CCD:' + m.lig), k + ' CCD mapping');
    same(Object.values(pockets[k].hits).flat(), models.map(m => m.pid), k + ' local PDB IDs');
  }

  assert(Number.isInteger(r.cid) && r.cid > 0 && r.smiles && r.category && r.family &&
    /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(r.inchikey), `${k}: identity`);
  assert(info[k]?.[0] && +info[k][1] > 0, `${k}: formula or mass`);
  unique(r.groups, k);
  for (const g of r.groups) assert(handbook[g], `${k}: unknown group ${g}`);
}
for (const g of group) {
  const h = handbook[g];
  assert(h.smarts && h.smiles && h.related.every(k => handbook[k]), `${g}: handbook`);
  same(h.examples, drug.filter(k => records[k].groups.includes(g)), `${g}: examples`);
}

const topics = diseaseList.map(t => t.id);
assert.equal(keys(clinicalData).length, 0, 'Public preview links to labels only');
assert.equal(topics.length, 73, 'Check topic inventory');
assert.equal(keys(pockets).length, 300, 'Check CC0 ligand inventory');
same(topics, keys(topicNotes), 'Disease notes');
same(topics, keys(topicNodes), 'Disease nodes');
same(dxRoot.keys, drug.filter(k => profile[k].diseases.length), 'Disease coverage');
for (const t of diseaseList) {
  const n = topicNodes[t.id], notes = topicNotes[t.id];
  assert(n.keys.length && t.name && t.brief && t.url.startsWith('https://') && notes.branch && notes.refs.length &&
    notes.refs.every(ref => ref.title && ref.url.startsWith('https://')), `${t.id}: topic`);
  same(n.keys, drug.filter(k => profile[k].diseases.includes(t.id)), t.id);
  for (const target of t.targets) assert(byTarget.has(target), `${t.id}: target ${target}`);
}
for (const [target, total] of byTarget) {
  assert(target && total === count(k => profile[k].targets.includes(target)), `Target: ${target}`);
}
same(rxRoot.keys, drug, 'Drug directory');
const families = directories.filter(n => n.kind === 'family');
same(families.flatMap(n => n.keys), drug, 'Drug families');
for (const n of families) {
  const generations = new Set(n.keys.map(k => profile[k].generation).filter(Boolean));
  assert.equal(n.children.length > 0, generations.size > 1, n.title);
  if (n.children.length) same(n.children.flatMap(c => c.keys), n.keys, n.title);
  for (const c of n.children) {
    assert(c.keys.every(k => c.title === (profile[k].generation || '未分代')), n.title);
  }
}
for (const k of drug) {
  const p = profile[k];
  assert(familyNode[k]?.title === records[k].family && familyNode[k].keys.includes(k), k);
  for (const field of ['diseases', 'targets', 'spectrum']) unique(p[field], `${k}: ${field}`);
  assert(p.diseases.every(id => topicNodes[id]) && p.targets.every(t => byTarget.has(t)), k);
  const search = new URL(p.labelSearch);
  assert(search.origin === 'https://dailymed.nlm.nih.gov' &&
    search.searchParams.get('query') === records[k].en.trim(), `${k}: label search`);
  assert.equal(briefs[k], clinicalData[records[k].en.trim().toLowerCase()], k);
}
assert.equal(count(k => briefs[k]), keys(clinicalData).length, 'Unmatched clinical cards');
for (const [name, card] of entries(clinicalData)) {
  for (const field of ['product', 'route', 'uses', 'dose', 'effects', 'warnings', 'date']) {
    assert(present(card[field]), `${name}: ${field}`);
  }
  const label = new URL(card.url), dose = new URL(card.doseUrl);
  assert(label.origin === 'https://dailymed.nlm.nih.gov' && label.searchParams.get('setid') &&
    dose.origin === label.origin && dose.searchParams.get('setid') === label.searchParams.get('setid'),
  `${name}: label or dose URL`);
}

for (const [family, series] of entries(featuredSeries)) {
  const [a, b] = series.link;
  assert(a !== b && index(a, series.examples.length) && index(b, series.examples.length), family);
  for (const [name, note] of series.examples) {
    assert(note && drug.some(k => records[k].en.toLowerCase() === name && records[k].family === family),
      `${family}: ${name}`);
  }
}
const aligned = new Set();
for (const { size, images } of scaffolds) {
  assert(size > 0 && keys(images).length > 1, 'Common scaffold');
  const family = atlas[keys(images)[0]]?.family;
  for (const [k, image] of entries(images)) {
    assert(family && atlas[k]?.family === family && image.startsWith('<svg'), `${k}: aligned SVG`);
    aligned.add(k);
  }
}
const pdb = new Set();
let modelCount = 0;
for (const [k, pocket] of entries(pockets)) {
  assert(atlas[k] && keys(pocket.hits).length, `${k}: complex references`);
  for (const [ligand, ids] of entries(pocket.hits)) {
    unique(ids, `${k}: ${ligand}`);
    for (const id of ids) {
      assert(/^[A-Z0-9]{4}$/.test(id), `${k}: PDB ${id}`);
      pdb.add(id);
    }
  }
  for (const m of pocket.models) {
    const id = `${k}/${m.pid}/${m.lig}`;
    assert(pocket.hits[m.lig]?.includes(m.pid) && m.residues.length, id);
    checkModel(m, id);
    for (const [, , key, distance, start, length, a, b] of m.residues) {
      assert((!key || aa.includes(key)) && Number.isFinite(distance) && distance > 0 &&
        start >= m.ligandCount && start + length <= m.atoms.length &&
        index(a, m.ligandCount) && index(b - start, length), `${id}: residue contact`);
    }
    modelCount++;
  }
}

const coverage = field => count(k => present(profile[k][field]));
const clinical = field => count(k => present(briefs[k]?.[field]));
console.log(`通过离线数据一致性检查（未核实医学内容和外部链接有效性）
氨基酸：标准 ${aa.length}，非标准 ${extra.length}。手册 ${group.length} 项，关联药物 ${values(handbook).reduce((n, h) => n + h.examples.length, 0)} 次
药物 ${drug.length} 种，一级分类 ${rxRoot.children.length}，家族路径 ${families.length}，不同家族名 ${new Set(families.map(n => n.title)).size}
疾病 ${topics.length} 项涉及 ${dxRoot.keys.length} 种药物，靶点 ${byTarget.size} 项涉及 ${coverage('targets')} 种
有代际 ${coverage('generation')} 种，有抗菌谱 ${coverage('spectrum')} 种，有机制 ${coverage('mechanism')} 种
家族演化专题 ${keys(featuredSeries).length} 个，共同骨架 ${scaffolds.length} 组涉及 ${aligned.size} 种
有 PDB 索引 ${keys(pockets).length} 种（去重 ${pdb.size} 个 PDB），有本地口袋模型 ${count(k => pockets[k]?.models.length)} 种（${modelCount} 个模型）
中文临床摘要 ${keys(clinicalData).length} 种，含代谢 ${clinical('metabolism')} 种，含半衰期 ${clinical('halfLife')} 种。仅说明书检索 ${count(k => !briefs[k])} 种`);

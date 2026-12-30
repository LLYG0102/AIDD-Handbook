// Used as a dedicated worker on the web. Local file previews run the same
// algorithm in small batches because file: workers are blocked in most browsers.
(() => {
  'use strict';
  const worker = typeof importScripts === 'function';
  const fpOptions = JSON.stringify({radius: 2, nBits: 2048, useChirality: true});
  const matchOptions = JSON.stringify({useChirality: true});
  const drawOptions = {width: 324, height: 164, clearBackground: false, padding: .08};
  const parseOptions = JSON.stringify({parseName: false, allowCXSMILES: false});
  const bits = Uint8Array.from({length:256}, (_, n) => n.toString(2).split('1').length - 1);
  const count = fp => fp.reduce((n, byte) => n + bits[byte], 0);
  const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 0));

  async function loadLibrary() {
    if (worker) importScripts('vendor/RDKit_minimal.js', 'vendor/wasm.js');
    const binary = Uint8Array.from(atob(globalThis.aiddRDKitWasm), c => c.charCodeAt(0));
    globalThis.aiddRDKitWasm = null;
    const module = await WebAssembly.compile(binary);
    const lib = await globalThis.initRDKitModule({
      instantiateWasm(imports, receive) {
        const instance = new WebAssembly.Instance(module, imports);
        receive(instance, module);
        return instance.exports;
      }
    });
    lib.disable_logging();
    return lib;
  }

  function fingerprint(mol) {
    // Own the bytes after the next RDKit call or a growth of the WASM heap.
    const bytes = new Uint8Array(mol.get_morgan_fp_as_uint8array(fpOptions));
    return {bytes, total: count(bytes)};
  }
  function similarity(a, b) {
    let shared = 0;
    for (let i = 0; i < a.bytes.length; i++) shared += bits[a.bytes[i] & b.bytes[i]];
    const union = a.total + b.total - shared;
    return union ? shared / union : 0;
  }

  function engine(send) {
    let current = 0, library;
    // One cache per page session. No query, name or SMILES is stored on disk.
    const molecules = new Map();
    let matches = new Map();
    function draw(id, keys) {
      if (current !== id) return;
      for (const key of keys) {
        if (!matches.has(key)) continue;
        const {mol} = molecules.get(key);
        try {
          const svg = mol.get_svg_with_highlights(JSON.stringify({...drawOptions, ...matches.get(key)}));
          send({id, type:'diagram', key, svg});
        } catch { /* The static atlas image remains visible. */ }
      }
    }
    async function search({id, smiles, entries}) {
      current = id;
      const emit = (type, values={}) => { if (id === current) send({id,type,...values}); };
      const invalid = () => emit('invalid', {message:'未能识别该结构。请检查括号、闭环编号和原子价态。'});
      if (!smiles || smiles.length > 512 || /\s|\*|[|<>~!$?]/.test(smiles)) {
        emit('invalid', {message:'请只输入一个 SMILES 字符串，最多 512 个字符。暂不支持名称或 SMARTS。'});
        return;
      }
      let query;
      try {
        const lib = await (library ??= loadLibrary());
        if (current !== id) return;
        try { query = lib.get_mol(smiles, parseOptions); } catch { invalid(); return; }
        if (!query || !query.get_num_atoms()) { invalid(); return; }
        if (query.get_num_atoms() > 160) {
          emit('invalid',{message:'查询结构过大。请缩小到不超过 160 个原子的分子或片段。'});
          return;
        }
        const fp = fingerprint(query);
        const exact = query.get_smiles();
        const svg = query.get_svg_with_highlights(JSON.stringify(drawOptions));
        emit('preview',{svg});
        matches = new Map();
        const scored = [];
        let skipped = 0;
        for(let i=0; i<entries.length; i++) {
          if (current !== id) return;
          const [key,text] = entries[i];
          try {
            if (!molecules.has(key)) {
              const mol = lib.get_mol(text, parseOptions);
              if (!mol) { skipped++; continue; }
              try {
                molecules.set(key, {mol,fp:fingerprint(mol),canonical:mol.get_smiles()});
              } catch (err) { mol.delete(); throw err; }
            }
            const item = molecules.get(key);
            const match = JSON.parse(item.mol.get_substruct_match(query, matchOptions));
            const found = !!match.atoms?.length;
            if (found) matches.set(key, match);
            scored.push({key, found, score:similarity(item.fp,fp), exact:exact===item.canonical});
          } catch { skipped++; }
          if ((i+1)%48 === 0) {
            emit('progress',{count:i+1});
            await yieldFrame();
          }
        }
        scored.sort((a,b) => b.score-a.score || Number(b.exact)-Number(a.exact));
        emit('results',{scored,skipped});
      } catch {
        library = null;
        emit('error');
      } finally {
        query?.delete();
      }
    }
    return data => {
      if (data.type === 'draw') draw(data.id,data.keys);
      else if (data.type === 'cancel') current = 0;
      else search(data);
    };
  }
  if (worker) {
    const run = engine(msg=>self.postMessage(msg));
    self.onmessage = e => run(e.data);
  } else {
    globalThis.aiddLocalSearch = engine;
  }
})();

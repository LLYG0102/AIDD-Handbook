// All exports are made from the open handbook. No server, fonts or rasterizer required.
(() => {
  'use strict';

  const pageSize = 24;
  const app = () => window.onlineApp;
  function view() {
    if (!lifted || directory || result.hidden || document.body.classList.contains('at-home')) return null;
    if (rxPick.on || comparison.enabled) {
      const drug = rxPick.on;
      const keys = drug ? rxPick.keys : comparison.keys;
      if (!keys.length || !result.querySelector(drug ? '.rxCmpDiagram' : '.compare-pic')) return null;
      return { name: drug ? '药物对比' : '氨基酸对比', keys, drug };
    }
    const figure = result.querySelector('.structure > svg, .structure > mol-ball-view');
    if (!figure || figure.closest('[hidden]')) return null;
    const flat = figure.localName === 'svg';
    if (!flat && !figure.exportFrame) return null;
    const r = records[current];
    let name = r.cn;
    if (r.pka) name += ' · pH ' + ph.toFixed(1);
    if (r.models) name += ' · ' + r.models[Number(alt)];
    if (figure.scene) name += ' · ' + figure.model.pid + (figure.scene.state.full ? ' 全景' : ' 口袋');
    return { figure, flat, name };
  }

  function download(file, name) {
    const a = document.createElement('a');
    const url = file instanceof Blob ? URL.createObjectURL(file) : file;
    a.href = url;
    a.download = name.replace(/[\\/:*?"<>|]/g, '-');
    document.body.append(a);
    a.click();
    a.remove();
    if (file instanceof Blob) setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  // Resolve light-dark() and theme variables before leaving the document.
  function colors() {
    const probe = document.createElement('span');
    document.body.append(probe);
    const palette = {};
    for (const key of ['ink','sub','accent','n','o','s','halogen','purple','paper','surf','rule']) {
      probe.style.color = 'var(--' + key + ')';
      palette[key] = getComputedStyle(probe).color;
    }
    probe.remove();
    return palette;
  }
  const light = {
    ink:'#1b313e', sub:'#516671', accent:'#006b5d', n:'#104da3', o:'#b0253f',
    s:'#805302', halogen:'#00663c', purple:'#64379f'
  };

  // Use the actual displayed variant, including its charge, motif and aligned skeleton.
  function diagram(figure, palette, edge) {
    const svg = figure.cloneNode(true);
    const {width, height} = figure.viewBox.baseVal;
    const scale = edge / Math.max(width, height);
    svg.setAttribute('width', Math.round(width * scale));
    svg.setAttribute('height', Math.round(height * scale));
    svg.removeAttribute('aria-hidden');
    svg.setAttribute('role', 'img');
    svg.querySelectorAll('.hotspot').forEach(node => node.remove());
    const paths = figure.querySelectorAll('[data-glow]');
    svg.querySelectorAll('[data-glow]').forEach((node,i) => {
      const style = getComputedStyle(paths[i]);
      if (style.display === 'none') { node.remove(); return; }
      node.setAttribute('fill', 'none');
      node.setAttribute('stroke', node.dataset.glow === 'delta' ? palette.s : palette.accent);
      node.setAttribute('stroke-width', style.strokeWidth);
      node.setAttribute('stroke-linecap', 'round');
      node.setAttribute('opacity', style.opacity);
    });
    return new XMLSerializer().serializeToString(svg)
      .replace(/var\(--(\w+)(?:,[^)]+)?\)/g, (_,key) => palette[key] || palette.ink)
      .replace(/currentColor/g, palette.ink);
  }

  async function loadPicture(figure, palette, edge) {
    const image = new Image();
    image.src = figure.localName === 'svg'
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(diagram(figure,palette,edge))
      : figure.exportFrame();
    await image.decode();
    return image;
  }
  function outputCanvas(width,height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  // As with the 3D renderer, encode on demand. Browsers can defer toBlob()
  // for seconds after a page reload, past the original download gesture.
  function png(canvas) {
    try {
      const url = canvas.toDataURL('image/png');
      if (url === 'data:,') throw new Error('PNG encoding failed');
      return url;
    } finally {
      canvas.width = canvas.height = 0;
    }
  }
  async function structureFile(v, format, palette) {
    if (!v.flat) {
      if (!v.figure.querySelector('canvas')?.clientHeight) throw new Error('Missing frame');
      return v.figure.exportFrame();
    }
    if (format === 'svg') return new Blob([diagram(v.figure,palette,900)], {type:'image/svg+xml;charset=utf-8'});
    const image = await loadPicture(v.figure,palette,2400);
    const canvas = outputCanvas(image.naturalWidth, image.naturalHeight);
    canvas.getContext('2d').drawImage(image,0,0);
    return png(canvas);
  }

  function comparisonRow(key) {
    const r = records[key];
    const names = {'中文名': r.cn, '英文名': r.en};
    if (r.kind === 'drug') {
      const [formula,mw,logp,tpsa,hbd,hba] = chemistry.info[key];
      const p = profile[key];
      return {
        ...names, '药物家族': r.family, '代际': p.generation, '靶点': p.targets.join('、'),
        '作用机制': p.mechanism, '抗菌谱（学习标签）': p.spectrum.join('、'),
        '结构基团': r.groups.map(g => records[g].cn).join('、'),
        '疾病关联（学习索引）': p.diseases.map(id => topicById[id].name).join('、'),
        '分子式': formula, 'MW (g/mol)': mw, 'cLogP': Number(logp),
        'TPSA (Å²)': tpsa, 'HBD': hbd, 'HBA': hba,
        '实验口袋 (PDB)': chemistry.pockets[key]?.models.map(m => m.pid).join('、'),
        'PubChem CID': r.cid, '结构来源': r.source, 'InChIKey':r.inchikey, 'SMILES':r.smiles
      };
    }
    return {
      ...names, '缩写': r.tri, '单字母代码': r.nonstandard ? '' : key,
      '类别': r.nonstandard ? '扩展氨基酸' : classes[r.type],
      '构型': result.querySelector('[data-residue="'+key+'"] .chirality')?.textContent,
      '特征': r.feature, '游离分子式': chemistry.free[key].formula,
      'M (g/mol)': chemistry.free[key].mass, '侧链 pKa': r.pka, '疏水性 KD': r.kd,
      'pH': ph.toFixed(1), '侧链带电比例（估算）': r.pka ? formatRatio(fraction(r)) : ''
    };
  }
  function csvField(value) {
    let s = String(value ?? '');
    // Treat untrusted text as literal spreadsheet data. Keep numeric negatives numeric.
    if (typeof value !== 'number' && (/^\s*[=+@\-＝＋＠－]/.test(s) || /^[\t\n\r]/.test(s))) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  }
  function spreadsheet(keys) {
    const rows = keys.map(comparisonRow);
    const table = [Object.keys(rows[0]), ...rows.map(Object.values)];
    return new Blob(['\uFEFF',table.map(row => row.map(csvField).join(',')).join('\r\n')+'\r\n'],
      {type:'text/csv;charset=utf-8'});
  }

  async function comparisonImage(v, start, palette) {
    const keys = v.keys.slice(start, start + pageSize);
    const selector = v.drug ? '.rxCmpDiagram > svg' : '.compare-pic > :is(svg,mol-ball-view)';
    const figures = Array.from(result.querySelectorAll(selector)).slice(start,start+pageSize);
    const aligned = v.drug && figures.some(f => f.querySelector('[data-glow="delta"]'));
    const stereo = !v.drug && v.keys.some(k => records[k].nonstandard);
    const cols = Math.min(4,keys.length,Math.ceil(Math.sqrt(keys.length*1.6)));
    const width = cols*394+18, height = Math.ceil(keys.length/cols)*490+120;
    // Keep even a large family within browser canvas limits.
    const scale = Math.min(3, Math.sqrt(14500000/(width*height)));
    const canvas = outputCanvas(Math.round(width*scale), Math.round(height*scale));
    const ctx = canvas.getContext('2d');
    ctx.scale(scale,scale);
    const text = (s,x,y,size,color,maxWidth,bold=false,right=false) => {
      ctx.font = (bold?'600 ':'400 ')+size+'px system-ui,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = right ? 'right' : 'left';
      ctx.fillStyle = color;
      ctx.fillText(s ?? '—',x,y,maxWidth);
    };
    const c = palette;
    ctx.fillStyle=c.surf;
    ctx.fillRect(0,0,width,height);
    text(v.name,24,39,23,c.ink,150,true);
    text('AIDD 手册',width-24,39,17,c.accent,152,true,true);
    const range = v.keys.length > pageSize ? '第 '+(start+1)+'–'+(start+keys.length)+' 项，共 ' : '';
    const mode = v.drug ? (aligned ? '对齐结构 · 金色表示共同骨架外的部分' : '二维结构')
      : (dim===3 ? '计算构象' : '肽链内残基')+' · pH '+ph.toFixed(1)+' · 分子式和质量按游离形式计算';
    text(range+v.keys.length+' 项　/　'+mode,24,66,14,c.sub,width-48);
    for (const [i,key] of keys.entries()) {
      const entry = comparisonRow(key);
      const title = v.drug ? entry.药物家族 : entry.缩写+' · '+entry.特征;
      const fields = v.drug ? [
        ['分子式',entry.分子式],['MW (g/mol)',entry['MW (g/mol)']],['cLogP',entry.cLogP],
        ['TPSA (Å²)',entry['TPSA (Å²)']],['HBD / HBA',entry.HBD+' / '+entry.HBA],['结构来源',entry.结构来源]
      ] : [
        ['游离分子式',entry.游离分子式],['M (g/mol)',entry['M (g/mol)']],['侧链 pKa',pkaFmt(records[key])],
        ['疏水性 KD',kdFmt(records[key])],['侧链带电比例（估算）',entry['侧链带电比例（估算）'] || '—'],
        stereo ? ['构型',entry.构型] : ['类别',entry.类别]
      ];
      const image = await loadPicture(figures[i],palette,Math.ceil(345*scale));
      ctx.save();
      ctx.translate(18+(i%cols)*394,84+Math.floor(i/cols)*490);
      ctx.beginPath();
      ctx.roundRect(0,0,376,474,13);
      ctx.fillStyle=c.paper;
      ctx.fill();
      ctx.strokeStyle=c.rule;
      ctx.stroke();
      text(entry.中文名,18,32,20,c.ink,340,true);
      text(entry.英文名,18,54,15,c.sub,340);
      text(title,18,77,14,c.accent,340,true);
      const fit = Math.min(342/image.naturalWidth,182/image.naturalHeight);
      const w = image.naturalWidth*fit, h = image.naturalHeight*fit;
      ctx.drawImage(image,(376-w)/2,181-h/2,w,h);
      fields.forEach(([name,value],j) => {
        ctx.fillStyle=c.rule;
        ctx.fillRect(18,282+30*j,340,0.65);
        text(name,18,303+30*j,14,c.sub,142);
        text(value,358,303+30*j,15,c.ink,190,true,true);
      });
      ctx.restore();
    }
    const source = v.drug ? 'wwPDB CCD / ChEBI 258 · RDKit '+chemistry.ver : '侧链电离为模型估算 · KD 采用 Kyte–Doolittle 标度';
    text(source+'　/　— 表示未收录　/　仅供科研与教学参考',24,height-18,13,c.sub,width-48);
    return png(canvas);
  }

  function open() {
    const v = view();
    if (!v) return app().toast('请先打开结构或对比页');
    if (v.figure?.scene?.state.full && !v.figure.scene.state.ribbon) return app().toast('请等待蛋白结构加载完成');
    let body;
    if (v.keys) {
      body = '<p>已选 '+v.keys.length+' 项。PNG 包含结构、名称和主要性质，CSV 包含全部所选条目的数据。</p>';
      if (v.keys.length > pageSize) {
        body += '<p><label>图片范围　<select id="exportRange">';
        for (let i=0;i<v.keys.length;i+=pageSize) {
          body += '<option value="'+i+'">第 '+(i+1)+'–'+Math.min(i+pageSize,v.keys.length)+' 项</option>';
        }
        body += '</select></label></p>';
      }
    } else if (v.flat) {
      body = '<p>透明背景，保留当前结构和基团标记。高清 PNG 长边 2400 像素。</p>'+
        '<p><label>线条配色　<select id="exportColor"><option value="light">适合浅色背景</option><option value="theme">跟随当前主题</option></select></label></p>';
    } else {
      body = '<p>保留当前视角、缩放和画面中的标注，隐藏操作控件。</p>';
    }
    const other = v.keys ? '<button data-download="csv">数据 CSV</button>' : v.flat ? '<button data-download="svg">矢量 SVG</button>' : '';
    body += '<div class="web-buttons">'+other+'<button class="primary" data-download="png">'+(v.keys?'对比图':'高清')+' PNG</button></div>';
    app().panel('导出 · '+v.name,body);
    const panel = document.getElementById('webPanelBody');
    const buttons = panel.querySelectorAll('[data-download]');
    for (const button of buttons) button.addEventListener('click', async event => {
      event.stopPropagation();
      const format = button.dataset.download;
      const start = Number(panel.querySelector('#exportRange')?.value || 0);
      const palette = panel.querySelector('#exportColor')?.value === 'light' ? light : colors();
      const suffix = format === 'png' && v.keys?.length > pageSize ? '-'+(start+1)+'-'+Math.min(start+pageSize,v.keys.length) : '';
      buttons.forEach(b => b.disabled = true);
      try {
        const file = format === 'csv' ? spreadsheet(v.keys)
          : v.keys ? await comparisonImage(v,start,palette) : await structureFile(v,format,palette);
        if (!button.isConnected || !button.closest('dialog[open]')) return;
        download(file, v.name + suffix + '.' + format);
        app().closePanel();
        app().toast('已发起下载');
      } catch (error) {
        console.error('Export failed',error);
        app().closePanel();
        app().toast('导出失败，请在结构加载完成后重试');
      } finally {
        buttons.forEach(b => b.disabled = false);
      }
    });
  }
  window.onlineExport = {available: () => !!view(), open};
})();

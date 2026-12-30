// Structure queries never enter the URL, application history or persistent storage.
(() => {
  'use strict';
  const base = new URL('.',document.currentScript.src);
  const dialog = document.createElement('dialog');
  dialog.id='structureSearch';
  dialog.setAttribute('aria-labelledby','ssTitle');
  dialog.innerHTML=`
    <div class="ss-title">
      <h2 id="ssTitle">结构搜索</h2><span class="ss-total"></span>
      <button class="ss-close" type="button" aria-label="关闭结构搜索" title="关闭">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18L18 6"/></svg>
      </button>
    </div>
    <form class="ss-query">
      <div class="ss-modes" role="group" aria-label="检索方式">
        <button type="button" data-ss-mode="substructure" aria-pressed="true">子结构</button>
        <button type="button" data-ss-mode="similarity" aria-pressed="false">相似性</button>
      </div>
      <div class="ss-field">
        <input id="ssQuery" aria-label="查询结构的 SMILES" placeholder="粘贴 SMILES，例如 c1ccccc1"
               autocapitalize="off" spellcheck="false" autocorrect="off" autocomplete="off">
        <button class="ss-clear" type="button" aria-label="清空结构" hidden>×</button>
      </div>
      <button class="ss-submit" type="submit">检索</button>
    </form>
    <div class="ss-message" aria-live="polite" role="status"></div>
    <div class="ss-browse" tabindex="-1">
      <div class="ss-presets"></div>
      <div class="ss-results"></div>
      <button type="button" class="ss-more" hidden>加载更多</button>
    </div>
    <div class="ss-footer">
      <span class="ss-note">RDKit.js · 仅在本机计算</span>
      <div class="ss-picks" hidden><span></span><button type="button" class="ss-compare">开始对比</button></div>
    </div>`;
  document.body.append(dialog);

  const el = s => dialog.querySelector(s);
  const input = el('#ssQuery'), status=el('.ss-message');
  const list=el('.ss-results'), more=el('.ss-more'), presets=el('.ss-presets');
  const atlas=chemistry.atlas;
  const entries=Object.entries(atlas).map(([key,r])=>[key,r.smiles]);
  const modeButtons=[...dialog.querySelectorAll('[data-ss-mode]')];
  const diagramCache=new Map();
  const file=location.protocol==='file:';
  let sequence=0, worker, localTask, send, busy=false, timeout;
  let mode='substructure', scored=null, skipped=0, shown=0, querySvg='', hits=[];
  const elText=(name,text,cls='')=>{
    const node=document.createElement(name);
    node.className=cls; node.textContent=text;
    return node;
  };
  el('.ss-total').textContent=entries.length+' 种药物';
  const examples=[
    ['indole','吲哚','c1ccc2[nH]ccc2c1'],
    ['rx2244','阿司匹林',atlas.rx2244.smiles],
    ['sti','伊马替尼',atlas.sti.smiles]
  ];
  for(const [key,label,smiles] of examples) {
    const sample=elText('button','','ss-sample');
    sample.type='button';
    const svg=elText('span','','ss-diagram');
    svg.innerHTML=chemistry.svg[key];
    sample.append(svg,elText('b',label),elText('small',smiles));
    sample.title='用'+label+'检索';
    sample.addEventListener('click',()=>{input.value=smiles; submit();});
    presets.append(sample);
  }

  // Read only coordinates and recognized color tokens from the WASM renderer.
  // Nothing in user-provided SMILES is parsed as live HTML.
  function drawing(svg) {
    const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
    const ns='http://www.w3.org/2000/svg';
    const rendered=document.createElementNS(ns,'svg');
    rendered.setAttribute('viewBox','0 0 324 164');
    rendered.setAttribute('aria-hidden','true');
    const palette={'#0000FF':'var(--n)','#FF0000':'var(--o)','#CCCC00':'var(--s)',
                   '#00CC00':'var(--halogen)','#7F4C19':'var(--o)','#FF7F7F':'var(--accent)'};
    const paint=token=>token==='none'?'none':(palette[token]||'currentColor');
    for(const seg of doc.querySelectorAll('path,ellipse')) {
      const shape=document.createElementNS(ns,seg.localName);
      const attrs=seg.localName==='ellipse'?['cx','cy','rx','ry']:['d'];
      for(const attr of attrs)shape.setAttribute(attr,seg.getAttribute(attr)||'');
      const style=seg.getAttribute('style')||'';
      const ink=(style.match(/(?:^|;)stroke:([^;]+)/)||[])[1]||seg.getAttribute('stroke')||'none';
      const fill=(style.match(/(?:^|;)fill:([^;]+)/)||[])[1]||seg.getAttribute('fill')||'none';
      shape.setAttribute('fill',paint(fill));
      shape.setAttribute('stroke',paint(ink));
      if(ink==='#FF7F7F'||fill==='#FF7F7F'){
        shape.setAttribute('opacity','.22');shape.setAttribute('stroke-width','0');
      }else shape.setAttribute('stroke-width',String(parseFloat(seg.style.strokeWidth)||1.8));
      rendered.append(shape);
    }
    return rendered;
  }

  function loadScript(name) {
    return new Promise((ok,fail)=>{
      const tag=document.createElement('script');
      tag.src=new URL(name,base).href;
      tag.onload=ok;tag.onerror=fail;
      document.head.appendChild(tag);
    });
  }
  async function connect() {
    if(send)return send;
    if(file){
      localTask??=Promise.all(['vendor/RDKit_minimal.js','vendor/wasm.js','engine.js'].map(loadScript))
        .then(()=>window.aiddLocalSearch(receive));
      send=await localTask;
    } else {
      worker=new Worker(new URL('engine.js',base),{name:'AIDD structure search'});
      worker.onmessage=e=>receive(e.data);
      worker.onerror=()=>failed();
      send=message=>worker.postMessage(message);
    }
    return send;
  }
  function setBusy(on) {
    busy=on; el('.ss-submit').disabled=on;
    el('.ss-submit').textContent=on?'检索中':'检索';
    list.setAttribute('aria-busy',String(on));
    clearTimeout(timeout);
    if(on)timeout=setTimeout(()=>failed('处理超时。可缩短查询片段后重试。'),45000);
  }
  function failed(message) {
    if(!send&&!localTask&&!busy)return;
    worker?.terminate();worker=null;localTask=null;send=null;
    resetResults();
    status.dataset.tone='error';
    status.textContent=message||'结构引擎加载失败。请检查浏览器是否支持 WebAssembly，或稍后重试。';
  }
  function resetResults() {
    ++sequence;if(busy)send?.({type:'cancel'});
    setBusy(false);input.removeAttribute('aria-invalid');
    status.dataset.tone='';status.replaceChildren();
    list.replaceChildren();more.hidden=true;
    querySvg='';hits=[];scored=null;skipped=0;diagramCache.clear();
    el('.ss-clear').hidden=!input.value;
    el('.ss-browse').scrollTop=0;
    presets.hidden=false;
  }
  function prompt() {
    status.textContent=mode==='substructure'
      ?'查找包含这一片段的药物。也可以选择下方示例。'
      :'按结构相似度排序。选择示例或输入自己的分子。';
  }
  async function submit(e) {
    e?.preventDefault();
    const smiles=input.value.trim();
    resetResults();
    if(!smiles){prompt();input.focus();return;}
    const id=sequence;
    presets.hidden=true;setBusy(true);
    status.textContent=send?'正在解析结构…':'首次加载本地结构引擎…';
    try {
      const run=await connect();
      if(id===sequence)run({type:'search',id,smiles,entries});
    } catch { if(id===sequence)failed(); }
  }
  function receive(msg) {
    if(msg.id!==sequence)return;
    if(msg.type==='error'){failed();return;}
    if(msg.type==='invalid'){
      setBusy(false);status.dataset.tone='error';status.textContent=msg.message;
      presets.hidden=false;input.setAttribute('aria-invalid','true');input.focus();return;
    }
    if(msg.type==='preview'){querySvg=msg.svg;status.textContent='正在检索药物…';return;}
    if(msg.type==='progress'){status.textContent='正在检索 '+msg.count+' / '+entries.length;return;}
    if(msg.type==='results'){
      setBusy(false);
      scored=msg.scored;skipped=msg.skipped;
      if(!scored.length){failed('暂时无法读取药物数据，请重新加载页面。');return;}
      render();return;
    }
    if(msg.type==='diagram'){
      diagramCache.set(msg.key,msg.svg);
      if(mode!=='substructure')return;
      const holder=el('[data-ss-key="'+CSS.escape(msg.key)+'"] .ss-diagram');
      if(holder)holder.replaceChildren(drawing(msg.svg));
    }
  }

  function render() {
    list.replaceChildren();shown=0;el('.ss-browse').scrollTop=0;
    const sub=mode==='substructure';
    hits=sub?scored.filter(r=>r.found):scored;
    const headline=sub?(hits.length?'匹配到 '+hits.length+' 种药物':'未找到包含该片段的药物'):
        '按相似度排序 · '+hits.length+' 种药物';
    const note=sub?(hits.length?'着色为一处匹配，按相似度从高到低排列。':'试试更小的片段，或切换到「相似性」。'):
        'Morgan 指纹 · 半径 2 · 2048 位 · Tanimoto 系数';
    const info=elText('div','','ss-summary');
    info.append(elText('b',headline),elText('span',note+(skipped?' 有 '+skipped+' 项未能计算。':'')));
    const sample=elText('div','','ss-query-image');sample.append(drawing(querySvg));
    status.replaceChildren(sample,info);
    appendResults();
  }
  function appendResults() {
    const needed=[];
    for(const {key,score,exact} of hits.slice(shown,shown+18)){
      const row=elText('div','','ss-cell');
      row.dataset.ssKey=key;
      const r=atlas[key], detail=elText('button','','ss-detail');
      detail.type='button';detail.title='查看'+r.cn+'详情';
      const diagram=elText('span','','ss-diagram');
      if(mode==='substructure'&&diagramCache.has(key))diagram.append(drawing(diagramCache.get(key)));
      else{
        diagram.innerHTML=chemistry.svg[key];
        if(mode==='substructure')needed.push(key);
      }
      const names=elText('span','','ss-names');
      names.append(elText('b',r.cn),elText('small',r.en));
      const metric=elText('span',exact?'相同结构':'相似度 '+score.toFixed(3),'ss-score');
      names.append(metric);
      detail.append(diagram,names);
      detail.addEventListener('click',()=>{dialog.close();window.onlineApp.openItem(key);});
      const pick=elText('button','','ss-add');
      pick.type='button';
      pick.addEventListener('click',()=>{
        if(trayKeys.has(key))rxToggle(key);else window.onlineApp.addCompare(key);
        syncPicks();
      });
      row.append(detail,pick);
      list.append(row);
      shown++;
    }
    syncPicks();
    more.hidden=shown>=hits.length;
    more.textContent='加载更多 · '+shown+' / '+hits.length;
    if(needed.length)send({id:sequence,type:'draw',keys:needed});
  }
  function syncPicks() {
    for(const row of list.children){
      const key=row.dataset.ssKey;
      const pick=row.querySelector('.ss-add');
      const added=trayKeys.has(key);
      pick.setAttribute('aria-pressed',String(added));pick.textContent=added?'✓':'＋';
      pick.title=added?'从对比移除 '+atlas[key].cn:'加入对比 '+atlas[key].cn;
      pick.setAttribute('aria-label',pick.title);
    }
    el('.ss-picks').hidden=!trayKeys.size;
    el('.ss-picks span').textContent='已选 '+trayKeys.size+' 种';
    const start=el('.ss-compare');
    start.disabled=trayKeys.size<2;
    start.textContent=start.disabled?'再选一种':'开始对比';
  }
  function changeMode(value) {
    mode=value==='similarity'?'similarity':'substructure';
    for(const b of modeButtons)b.setAttribute('aria-pressed',String(mode===b.dataset.ssMode));
    if(scored)render();
    else if(!busy&&!input.hasAttribute('aria-invalid'))prompt();
  }
  el('.ss-query').addEventListener('submit',submit);
  input.addEventListener('input',()=>{resetResults();prompt();});
  el('.ss-clear').addEventListener('click',()=>{input.value='';resetResults();prompt();input.focus();});
  el('.ss-close').addEventListener('click',()=>dialog.close());
  el('.ss-compare').addEventListener('click',()=>{
    if(trayKeys.size<2)return;
    dialog.close();
    if(window.onlineApp.startCompare)window.onlineApp.startCompare();
    else cartAction({cartOp:'start'});
  });
  more.addEventListener('click',appendResults);
  // Keep the button available for keyboard use, and let the wheel scroll
  // continuously without rendering hundreds of large SVGs on the first frame.
  const browse=el('.ss-browse');
  browse.addEventListener('scroll',()=>{
    if(!more.hidden && browse.scrollHeight-browse.scrollTop-browse.clientHeight<90)appendResults();
  },{passive:true});
  modeButtons.forEach(button=>button.addEventListener('click',()=>changeMode(button.dataset.ssMode)));
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  dialog.addEventListener('click',e=>{
    e.stopPropagation();
    if(e.target!==dialog)return;
    const box=dialog.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
    if(busy&&!dialog.open){resetResults();prompt();}
  });
  function open(smiles='',selectedMode='') {
    if(!dialog.open)dialog.showModal();
    syncPicks();
    if(selectedMode)changeMode(selectedMode);
    if(typeof smiles==='string'&&smiles.trim()){
      input.value=smiles.trim();submit();
    }else if(!status.textContent)prompt();
    input.focus();input.select();
  }
  window.structureSearch={open,close:()=>dialog.close(),isOpen:()=>dialog.open};
})();

'use strict';
// Comparison is temporary. Single-view preferences are shared with the desktop card.
const comparison={enabled:false,keys:[],wide:false,page:null,family:null};
function stopComparing(){
  comparison.enabled=false;
  comparison.keys=[];
  comparison.wide=false;
  comparison.page=null;
  comparison.family=null;
}
function updateCompareTools(aa){
  const {enabled,keys,wide}=comparison;
  const count=keys.length;
  $('#compareButton').hidden=!aa;
  $('#compareButton').setAttribute('aria-pressed',String(enabled));
  $('#compareButton span').textContent=enabled?'退出对比':'多选对比';
  document.body.classList.toggle('wide-compare',wide);
  $('.search').hidden=enabled;
  $('#compareTools').hidden=!enabled;
  $('#comparePH').hidden=!enabled||!keys.some(k=>records[k].pka!==null);
  $('#wideExit').hidden=!wide;
  $('#pickCount').textContent='已选 '+count;
  $('[data-compare="clear"]').disabled=!count;
  $('[data-compare="wide"]').disabled=!count;
  $('[data-compare="wide"]').textContent=wide?'返回选取':'展开';
  $('#comparePH input').value=ph;
  $('#comparePH output').textContent='pH '+ph.toFixed(1);
  syncPHLock();
}
function refreshComparison(){
  if(!comparison.keys.length)resetTemporaryPH();
  if(!comparison.family)comparison.family=records[last.extra].family;
  finder.value='';
  $('#miss').hidden=true;
  result.hidden=false;
  home();
  if(lifted)renderComparison();
  remember();
}
function compareAction(name,key){
  if(name==='toggle'){
    if(comparison.enabled){choose(current,number);return}
    comparison.enabled=true;
    comparison.keys=[];
    comparison.page=pageFor(current);
  }else if(name==='parent'){
    comparison.enabled=true;
    comparison.keys=[records[key].parent,key];
    comparison.page=pageFor(key);
  }else if(name==='clear'){
    comparison.keys=[];
    comparison.wide=false;
  }else if(name==='wide'){
    comparison.wide=!comparison.wide;
  }else if(name==='remove'){
    toggleResidue(key);return;
  }
  refreshComparison();
  result.scrollTop=0;
}
function toggleResidue(key){
  const c=comparison;
  if(!c.enabled){
    // The shortcut extends the current single selection. The button starts empty.
    c.enabled=true;
    c.page=pageFor(key);
    c.keys=current!==key?[current]:[];
  }
  const i=c.keys.indexOf(key);
  if(i<0)c.keys.push(key);
  else c.keys.splice(i,1);
  if(!c.keys.length)c.wide=false;
  current=c.keys.at(-1)||key;
  trackSelection(current);number='';alt=false;
  refreshComparison();
  if(i<0&&lifted){
    const card=result.querySelector('[data-residue="'+key+'"]');
    if(card)card.scrollIntoView({block:'nearest'});
  }
}
function comparisonCard(key){
  const r=records[key];
  const card=document.createElement('section');
  card.className='compare-card';
  card.dataset.type=r.type;
  card.dataset.residue=key;
  card.setAttribute('aria-label',r.cn+'对比详情');
  card.innerHTML='<header><strong>'+(r.nonstandard?r.tri:key+' · '+r.tri)+'</strong>'+
    '<button data-compare="remove" data-item="'+key+'" aria-label="移除'+r.cn+'" title="移除'+r.cn+'">×</button></header>'+
    '<h3>'+r.cn+'</h3>'+
    '<div class="compare-pic" aria-label="'+r.cn+'结构"></div>'+
    '<div class="sidechain"><span class="regular-type">'+classes[r.type]+'</span><span class="chirality">'+
      (r.stereo||({G:'无手性',C:'L (R)',T:'2S,3R',I:'2S,3S'})[key]||'L (S)')+'</span> · '+r.feature+'</div>'+
    '<dl><div class="free-formula"><dt>分子式</dt><dd>'+chemistry.free[key].formula.replace(/[0-9]+/g,d=>'<sub>'+d+'</sub>')+'</dd></div>'+
    '<div><dt>M (g/mol)</dt><dd>'+chemistry.free[key].mass+'</dd></div>'+
    '<div class="ion-data"><dt>侧链 pKa</dt><dd>'+pkaFmt(r)+'</dd></div>'+
    '<div><dt>疏水性 KD</dt><dd>'+kdFmt(r)+'</dd></div>'+
    '<div class="ion-data"><dt>'+(r.pka?(r.type==='base'?'正电比例':'负电比例'):'带电比例')+'</dt><dd class="ratio"></dd></div></dl>';
  return card;
}
function updateCompareModels(){
  selectButtons('dim',dim);
  $('#comparePH output').textContent='pH '+ph.toFixed(1);
  for(const card of all('[data-residue]')){
    const r=records[card.dataset.residue];
    drawStructure(card.querySelector('.compare-pic'),species(r));
    card.querySelector('.ratio').textContent=r.pka?formatRatio(fraction(r)):'—';
  }
  const hint=$('#modelHint');
  if(hint)hint.textContent=dim===3?'计算构象 · 可分别旋转和缩放':'点结构中的官能团查手册 · 星号表示主链连接处';
}
function renderComparison(){
  const keys=comparison.keys;
  if(!keys.length){
    result.innerHTML='<div class="compare-empty"><h2>选择要对比的氨基酸</h2>'+
      '<p>点左边的卡片加入对比，再点一次移除。</p>'+
      '<p>可在标准、非天然各组间切换并继续选。</p></div>';
    updateCompareModels();
    return;
  }
  if(!result.querySelector('.compare-grid')){
    result.innerHTML='<div class="compare-grid"></div><div class="compare-notes">'+
      '<div id="modelHint"></div><div id="dataHint"></div></div>';
  }
  const grid=result.querySelector('.compare-grid');
  const compounds=keys.some(k=>records[k].nonstandard),ionizing=keys.some(k=>records[k].pka!==null);
  grid.classList.toggle('compounds',compounds);
  grid.classList.toggle('ionizing',ionizing);
  $('#dataHint').textContent=(compounds?'非标准残基固定显示中性式。分子式和':'')+'摩尔质量按游离氨基酸计算。'+
    (ionizing?'带电比例为模型估算。':compounds?'所选项未收录侧链 pKa。':'')+'— 表示未收录。';
  // Keep existing 3D canvases mounted when changing the selection.
  for(const card of grid.querySelectorAll('[data-residue]')){
    if(!keys.includes(card.dataset.residue))card.remove();
  }
  grid.querySelector('.add-next')?.remove();
  for(const key of keys){
    if(!grid.querySelector('[data-residue="'+key+'"]'))grid.append(comparisonCard(key));
  }
  if(keys.length===1&&!comparison.wide){
    const next=document.createElement('div');
    next.className='add-next';
    next.textContent='再选一种氨基酸';
    grid.append(next);
  }
  updateCompareModels();
}

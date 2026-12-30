'use strict';

// Only store explicit visits, separately from the navigation stack and live filter preview.
const drugHistoryLimit=20;
let recentDrugs=[],nameOrder='pinyin';
function loadDrugHistory(ids){
  recentDrugs=Array.isArray(ids)?unique(ids.filter(k=>typeof k==='string'&&records[k]?.kind==='drug')).slice(0,drugHistoryLimit):[];
}
function visitDrug(k){
  if(records[k]?.kind!=='drug'||recentDrugs[0]===k)return;
  recentDrugs=[k,...recentDrugs.filter(id=>id!==k)].slice(0,drugHistoryLimit);
}
function recentStrip(){
  if(!recentDrugs.length)return '';
  const names=recentDrugs.slice(0,4).map(k=>'<button data-lookup-drug="'+k+'" title="'+esc(records[k].cn+' · '+records[k].en)+'">'+esc(records[k].cn)+'</button>');
  return '<div class="recentStrip"><button data-lookup="recent" title="查看和管理药物历史">最近查看 <span>›</span></button>'+names.join('')+'</div>';
}
const nameLists={};
function drugNameList(){
  if(!nameLists[nameOrder]){
    const names=groups.drug.map(k=>{
      const r=records[k],s=(nameOrder==='pinyin'?r.pinyin:r.en)||r.en;
      return {k,sort:s.toLowerCase().replace(/^[^a-z]+/,'')};
    });
    names.sort((a,b)=>a.sort.localeCompare(b.sort,'en')||sorter(records[a.k].cn,records[b.k].cn));
    nameLists[nameOrder]=names;
  }
  return nameLists[nameOrder];
}
function drugRows(keys,history=false,english=false){
  return keys.map(k=>{
    const r=records[k];
    const [main,sub]=english?[r.en,r.cn]:[r.cn,r.en];
    const row='<button data-lookup-drug="'+k+'" title="'+esc(r.cn+' · '+r.en)+'"><b>'+esc(main)+'</b><span>'+esc(sub)+'</span></button>';
    return history?'<div>'+row+'<button data-forget="'+k+'" aria-label="移除'+esc(r.cn)+'的记录" title="从历史移除">×</button></div>':row;
  }).join('');
}
function nameBlock(){
  const names=drugNameList();
  const letters=new Map();
  for(const {k,sort} of names){
    const initial=sort[0].toUpperCase();
    if(!letters.has(initial))letters.set(initial,k);
  }
  const jump=[...letters].map(([c,k])=>'<button data-letter="'+k+'" aria-label="跳到 '+c+'">'+c+'</button>').join('');
  return '<div class="indexHead"><strong>全部药名 <small>'+names.length+'</small></strong>'+
    '<div class="switch" role="group" aria-label="药名排序">'+['pinyin','en'].map((o,i)=>
      '<button data-name-order="'+o+'" aria-pressed="'+(o===nameOrder)+'">'+(i?'英文':'拼音')+'</button>').join('')+'</div>'+
    '<button class="moreNames" data-lookup="all">展开 ›</button></div>'+
    '<div class="indexLetters" aria-label="按首字母跳转">'+jump+'</div>'+
    '<div class="indexRows" tabindex="0" aria-label="全部药名">'+drugRows(names.map(x=>x.k),false,nameOrder==='en')+'</div>';
}
function inlineDrugIndex(){
  return '<section class="inlineIndex" aria-label="药名速查"><div class="recentHost">'+recentStrip()+'</div>'+
    '<div class="nameBlock">'+nameBlock()+'</div></section>';
}
function jumpToLetter(button){
  const box=button.closest('.nameBlock'),rows=box.querySelector('.indexRows');
  const first=rows.querySelector('[data-lookup-drug="'+button.dataset.letter+'"]');
  if(!first)return;
  rows.scrollTop=first.offsetTop;
  button.parentElement.querySelector('[aria-current]')?.removeAttribute('aria-current');
  button.setAttribute('aria-current','true');
}
function closeDrugLookup(focus=false){
  const popup=$('#drugLookup');
  if(popup.hidden)return false;
  const rows=$('#lookupResults .nameBlock .indexRows'),inline=$('.inlineIndex .indexRows');
  if(rows&&inline)inline.scrollTop=rows.scrollTop;
  popup.hidden=true;
  $('#lookupButton').setAttribute('aria-expanded','false');
  $('#lookupResults').replaceChildren();
  $('#lookupInput').value='';
  if(focus)$('#lookupButton').focus();
  return true;
}
function showDrugLookup(tab){
  const popup=$('#drugLookup');
  if(popup.hidden)$('#lookupInput').value='';
  popup.dataset.page=tab;
  popup.hidden=false;
  $('#lookupButton').setAttribute('aria-expanded','true');
  renderDrugLookup();
  $('#lookupInput').focus({preventScroll:true});
}
function renderDrugLookup(){
  const history=$('#drugLookup').dataset.page==='recent',box=$('#lookupResults');
  const query=norm($('#lookupInput').value);
  for(const b of all('#drugLookup [data-lookup]'))pressed(b,(b.dataset.lookup==='recent')===history);
  $('#clearRecent').hidden=!history||!recentDrugs.length||!!query;
  $('#clearRecent').textContent='清空';
  delete $('#clearRecent').dataset.confirm;
  if(!history&&!query){
    box.innerHTML='<div class="nameBlock">'+nameBlock()+'</div>';
    box.querySelector('.indexRows').scrollTop=$('.inlineIndex .indexRows')?.scrollTop||0;
    return;
  }
  const hits=query?hitsFor(query).map(h=>h.k).filter(k=>records[k].kind==='drug'):recentDrugs;
  const keys=history?recentDrugs.filter(k=>hits.includes(k)):hits;
  if(!keys.length){
    box.innerHTML='<p class="indexEmpty">'+(query?'没有匹配的药物': '还没有查看记录。打开药物后会在这里显示。')+'</p>';
    return;
  }
  box.innerHTML='<div class="indexRows'+(history?' historyRows':'')+'">'+drugRows(keys,history)+'</div>';
}
function drugIndexAction(ds){
  if(ds.lookupDrug){
    closeDrugLookup();
    openEntry(ds.lookupDrug);
  }else if(ds.lookup){
    if(ds.lookup==='toggle'&&closeDrugLookup())return true;
    showDrugLookup(ds.lookup==='toggle'?(recentDrugs.length?'recent':'all'):ds.lookup);
  }else if(ds.indexClose!==undefined)closeDrugLookup(true);
  else if(ds.forget||ds.clearRecent!==undefined){
    if(!ds.forget&&!ds.confirm){
      $('#clearRecent').dataset.confirm='true';
      $('#clearRecent').textContent='确认清空';
      return true;
    }
    recentDrugs=ds.forget?recentDrugs.filter(k=>k!==ds.forget):[];
    const host=$('.recentHost');
    if(host)host.innerHTML=recentStrip();
    const top=$('#lookupResults .indexRows')?.scrollTop||0;
    renderDrugLookup();
    if($('#lookupResults .indexRows'))$('#lookupResults .indexRows').scrollTop=top;
    remember();
  }else if(ds.nameOrder){
    nameOrder=ds.nameOrder;
    for(const box of all('.nameBlock'))box.innerHTML=nameBlock();
  }else return false;
  return true;
}
function bindDrugIndex(){
  // One listener also covers the index after Back or a change of sort order.
  document.addEventListener('scroll',e=>{
    const rows=e.target;
    if(!rows.matches?.('.nameBlock .indexRows'))return;
    const active=rows.parentElement.querySelector('[aria-current]');
    if(active){
      const first=rows.querySelector('[data-lookup-drug="'+active.dataset.letter+'"]');
      if(Math.abs(first.offsetTop-rows.scrollTop)>1)active.removeAttribute('aria-current');
    }
  },true);
  const input=$('#lookupInput');
  input.addEventListener('input',e=>{if(!e.isComposing)renderDrugLookup()});
  input.addEventListener('compositionend',renderDrugLookup);
  input.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'||e.key==='ArrowDown'){
      e.preventDefault();
      const first=$('#lookupResults [data-lookup-drug]');
      if(e.key==='ArrowDown')first?.focus();
      else if(first) {
        const q=norm(input.value);
        if(q&&($('#lookupResults .indexRows').childElementCount===1||singleDrugHit(q)===first.dataset.lookupDrug))first.click();
        else first.focus();
      }
    }
  });
  document.addEventListener('keydown',e=>{
    if(!e.isComposing&&e.key==='Escape'&&closeDrugLookup(true))e.preventDefault();
  });
  for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
    if(!e.target.closest('#drugLookup,#lookupButton'))closeDrugLookup();
  });
}

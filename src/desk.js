'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const result=$('article'), finder=$('.search input'), list=$('#catalog');
const defaultsByPage={aa:'H',extra:families.peptide[0],group:'imi',drug:'rx2244'};
const last={...defaultsByPage};
const familyLast=Object.fromEntries(Object.entries(families).map(([f,keys])=>[f,keys[0]]));
const pageFor=k=>records[k].nonstandard?'extra':records[k].kind;
let aminoSection='aa';
function trackSelection(k){
  const section=pageFor(k);
  last[section]=k;
  if(records[k].kind==='aa')aminoSection=section;
  if(section==='extra')familyLast[records[k].family]=k;
}
const defaultPH=7.4;
let ph=defaultPH, phLocked=false;
let current='H', measure='pka', number='', alt=false, dim=2, layout='codes', lifted=false;
let fontSize=17;
const structure=key=>chemistry.svg[key];
function emit(topic,value){
  window.webkit?.messageHandlers?.desk?.postMessage({topic,value});
}
function selectButtons(key,val){
  for(const button of all('[data-'+key+']')){
    button.setAttribute('aria-pressed',String(button.dataset[key]===String(val)));
  }
}
function state(){
  return {layout,current,page:directory?dirRoot().kind:pageFor(current),directory:directory?dirRoot().kind:'',measure,ph,phLocked,dim,alt,fontSize,recentDrugs:[...recentDrugs],saved:[...saved],categoryLocks:{...categoryLocks},rxLayout:rxUI.layout,rxSection:rxUI.section,rxCompare:rxUI.compare};
}
// A temporary value belongs to the current lookup, never to a saved preference.
function settings(){
  return {...state(),ph:phLocked?ph:defaultPH};
}
function resetTemporaryPH(){
  if(!phLocked)ph=defaultPH;
}
function syncPHLock(){
  for(const b of all('[data-ph-lock]')){
    if(b.getAttribute('aria-pressed')===String(phLocked))continue;
    b.setAttribute('aria-pressed',String(phLocked));
    b.querySelector('.shackle').setAttribute('d',phLocked?'M6 8.7V6a4 4 0 0 1 8 0v2.7':'M6 8.7V6a4 4 0 0 1 8 0');
    b.querySelector('span').textContent=phLocked?'已锁定':'锁定';
    b.title=phLocked?'点击解锁，下次打开氨基酸时恢复 pH 7.4':'锁定 pH，切换氨基酸或重启后保留当前值';
  }
}
function updateTextSize(){
  document.documentElement.style.setProperty('--name-size',fontSize+'px');
  $('#fontSize').textContent=fontSize;
  $('[data-size="-2"]').disabled=fontSize<=15;
  $('[data-size="2"]').disabled=fontSize>=19;
}
function remember(){emit('settings',settings())}
function fraction(r){
  if(!r.pka)return 0;
  return 1/(1+10**(r.type==='base'?ph-r.pka:r.pka-ph));
}
function species(r){
  const changed=r.kind==='aa'?fraction(r)>.5:r.kind==='group'&&alt;
  return r.key+(changed?'2':'');
}
function home(){
  const section=comparison.page||pageFor(current),ext=section==='extra',aa=ext||section==='aa',draw=layout==='draw';
  updateCompareTools(aa);
  const family=comparison.family||records[last.extra].family;
  selectButtons('tab',aa?'aa':section);selectButtons('layout',layout);selectButtons('mode',measure);
  selectButtons('section',section);selectButtons('family',family);
  $('#goBack').hidden=!trail.length;
  $('#strip').hidden=!aa;
  $('#browseTools').hidden=aa;
  $('#browseCount').hidden=section!=='group';
  $('#scopeBar').hidden=true;
  $('#rxBrowser').hidden=section!=='drug';
  $('#rxAdvanced').hidden=section!=='drug';
  syncRxTools(section);
  $('#legend').hidden=!aa;
  $('#aminoBar').hidden=!aa;
  finder.placeholder=aa?'His94、咪唑、药名…':section==='group'?'基团、药名、残基…':'药名、类别、CID…';
  $('#families').hidden=!ext;
  $('#strip [data-layout]').parentElement.hidden=!aa;
  $('#aminoBar [data-mode]').parentElement.hidden=!aa||ext;
  $('#fontControls').hidden=!aa||draw;
  $('#stripText').hidden=aa&&!ext;
  updateTextSize();
  if(directory){showDirectory();return}
  exitDirectory();
  if(!aa){browseHome(section);return}
  releaseCatalog();
  $('#stripText').textContent=ext?families[family].length+' 种 · 游离形式 g/mol':'';
  list.className=(ext?'aa extra '+family:section)+(aa&&draw?' draw':'');
  list.innerHTML=(ext?families[family]:groups[section]).map(key=>{
    const r=records[key];
    const rank=comparison.keys.indexOf(key)+1;
    const checked=comparison.enabled?rank>0:key===current;
    const head='<button class="entry" data-key="'+key+'" aria-pressed="'+checked+'"'+(rank?' data-rank="'+rank+'"':'');
    if(ext){
      const mass=chemistry.free[key].mass;
      const title=r.cn+' · '+r.en+' · '+mass+' g/mol';
      const prefix=({'D-':'D 型','L-':'L 型','β-':'β 型'})[r.prefix]||r.prefix;
      const label=({dap:'2,3-二<br>氨基丙酸',dab:'2,4-二<br>氨基丁酸',sar:'肌氨酸',hph:'高苯<br>丙氨酸'})[key]||prefix+'<br>'+r.base;
      const names='<span class="cn">'+label+'</span>';
      const short=r.tri.replace(/^4-(.+)-Phe$/,'4-$1Phe');
      const figure='<span class="figure">'+structure(key)+'</span>';
      return head+' data-type="'+r.type+'" title="'+title+'" aria-label="'+title+'">'+
        (draw?figure:'')+'<span class="symbol">'+short+'</span>'+(draw?'':names)+
        '<span class="val">'+mass+'</span></button>';
    }
    {
      const value=measure==='pka'?pkaFmt(r):kdFmt(r);
      const str='<span class="val '+(value==='—'?'empty':'')+'">'+value+'</span>';
      const title=r.cn+' · '+r.en+' · '+(measure==='pka'?'侧链 pKa ':'疏水性 ')+value;
      const code='<b>'+key+'</b>'+r.tri;
      const figure='<span class="figure">'+structure(species(r))+'</span>';
      return head+' data-type="'+r.type+'" title="'+title+'" aria-label="'+title+'">'+(draw?
        figure+'<span class="symbol">'+code+str+'</span>':
        '<span class="symbol">'+code+'</span><span class="cn">'+r.cn+'</span>'+str)+'</button>';
    }
  }).join('');
  for(const path of list.querySelectorAll('.hotspot'))path.setAttribute('tabindex','-1');
  $('#legend').innerHTML=ext?'非标准氨基酸 · 结构以中性形式示意，部分也存在于自然界':Object.keys(classes).map(c=>'<span data-type="'+c+'">'+classes[c]+'</span>').join('')+
    (draw?'<b>pH '+ph.toFixed(1)+'</b>':'');
}
function formatRatio(f){
  return f<.0005?'＜0.1%':f>.9995?'＞99.9%':(100*f).toFixed(1)+'%';
}
function drawStructure(box,key){
  const motif=chemistry.atlas[key]?browsing.drug.motif:chemistry.handbook[key]?key:'';
  const stamp=key+':'+dim+(motif?':'+motif:'');
  if(box.dataset.view===stamp)return;
  box.dataset.view=stamp;
  box.setAttribute('role',dim===3||chemistry.groupsByResidue[key]?'group':'img');
  if(dim===3)drawBallModel(box,chemistry.models[key]);
  else box.innerHTML=glowSVG(key,motif);
}
function renderMolecule(){
  syncPHLock();
  if(rxPick.on){renderRxCompare();return}
  if(comparison.enabled){updateCompareModels();return}
  const r=records[current], box=$('.structure'), f=fraction(r), key=species(r);
  if(!box)return;
  if(r.pka){
    $('.fraction').textContent=formatRatio(f);
    result.querySelector('.valuebar output').textContent='pH '+ph.toFixed(1);
    $('.formstate').textContent=Math.abs(f-.5)<1e-8?'中性与带电侧链各占一半':
      (f>.5?(r.type==='base'?'正电':'负电'):'中性')+'侧链占优'+(r.key==='H'&&f<.5?'，图示一种互变异构体':'');
  }
  selectButtons('dim',dim);
  drawStructure(box,key);
  result.querySelector('.pocketInfo')?.remove();
  result.querySelector('.pocketToggle')?.setAttribute('aria-pressed','false');
  let label=result.querySelector('.caption');
  if(!label){label=document.createElement('div');label.className='caption';box.after(label)}
  if(dim===3)label.textContent='计算构象 · 拖动旋转 · 滚轮缩放 · 双击复位';
  else if(r.kind==='aa'){
    const targets=chemistry.groupsByResidue[key].slice().reverse().sort((a,b)=>siteRank(a)-siteRank(b));
    label.innerHTML='<div class="site-links">点结构查手册 '+targets.map(g=>motifLink(g)).join('')+'</div><div>肽链内残基 · 星号表示连接处</div>';
  }else if(r.kind==='group')label.textContent=alt?r.models[1]+' · 代表结构':'着色区域为「'+r.cn+'」所在位置';
  else label.textContent=browsing.drug.motif?'着色区域为「'+records[browsing.drug.motif].cn+'」':'悬停基团名可定位，点击查手册';
}
function choose(k,n='',preserve=false,variant=false){
  if(!Object.hasOwn(records,k))return;
  exitDirectory();
  resetTemporaryPH();
  expandFigure(false);
  stopComparing();
  current=k;alt=!!(variant&&records[k].models);number=n;trackSelection(k);
  const kind=records[k].kind;
  if(browsing[kind]&&!catalogue(kind).includes(k))browsing[kind]=blankFilters();
  if(!preserve)finder.value=browsing[kind]?.q||'';
  $('#miss').hidden=true;result.hidden=false;result.scrollTop=0;
  home();if(lifted)detail();remember();
}
function search(){
  const s=norm(finder.value),kind=records[current].kind;
  if(directory){directorySearch();return}
  if(rxPick.on)return;
  expandFigure(false);
  if(!s){
    if(browsing[kind]){browsing[kind].q='';refilter(kind)}
    else{$('#miss').hidden=true;result.hidden=false}
    return;
  }
  const hits=hitsFor(s);
  if(hits[0]?.score!==0){
    const m=s.match(/^(.+?)[- ]?([0-9]{1,6})$/);
    if(m){
      const code=norm(m[1]);
      const k=[...groups.aa,...groups.extra].find(k=>[k,records[k].tri,...records[k].extra.split(' ')].some(t=>norm(t)===code));
      if(k){choose(k,m[2],true);return}
    }
  }
  const topic=diseaseList.find(d=>norm(d.name)===s||norm(d.id)===s);
  if(topic){openDirectory(topicNodes[topic.id]);return}
  if(!hits.length){
    $('#miss').textContent='没有找到匹配条目，试试通用名、英文名或缩写。';
    $('#miss').hidden=false;result.hidden=true;return;
  }
  const top=hits.find(h=>h.score===hits[0].score&&records[h.k].kind===kind)||hits[0];
  const dest=records[top.k].kind;
  if(browsing[dest]){
    if(dest!==kind)browsing[dest]={...blankFilters(),category:categoryLocks[dest]};
    if(browsing[dest].scope)browsing[dest]=blankFilters();
    const f=browsing[dest];
    f.q=s;
    const within=catalogue(dest);
    if(!within.length||top.score<2&&!within.includes(top.k))browsing[dest]={...blankFilters(),q:s};
    const matched=catalogue(dest);
    // A unique hit still has its neighbours, so the next card is one click away.
    if(top.score<=1&&matched.length===1)browsing[dest].q='';
    if(singleDrugHit(s,hits)===matched[0])visitDrug(matched[0]);
    choose(matched[0],'',true);
    revealSelection();
  }else choose(top.k,'',true);
}
function action(ds,command=false,button=null){
  if(ds.letter&&button){jumpToLetter(button);return}
  if(drugIndexAction(ds))return;
  if(directoryAction(ds))return;
  if(ds.rx||ds.route||ds.facet||ds.spectrum||ds.rxPick||ds.rxSection||ds.pocket!==undefined||ds.pdbPage!==undefined){rxAction(ds);return}

  if(ds.phLock!==undefined){
    phLocked=!phLocked;
    syncPHLock();
    remember();
    return;
  }
  if(ds.browse){browseAction(ds.browse);return}
  if(ds.examples){examples(ds.examples,ds.item);return}
  if(ds.copy){
    emit('copy',records[ds.copy].smiles);
    const b=$('[data-copy]');b.textContent='已复制';setTimeout(()=>b.textContent='复制 SMILES',1400);
    return;
  }
  if(ds.compare){compareAction(ds.compare,ds.item);return}
  if(ds.size){
    fontSize=Math.min(19,Math.max(15,fontSize+Number(ds.size)));
    updateTextSize();remember();
  }
  if(ds.tab){
    if(ds.tab==='aa'&&comparison.enabled)return;
    trail.length=0;
    openTab(ds.tab);
  }
  if(ds.section||ds.family){
    if(comparison.enabled){
      comparison.page=ds.section||'extra';
      if(ds.family)comparison.family=ds.family;
      home();return;
    }
    choose(ds.family?familyLast[ds.family]:last[ds.section]);
  }
  if(ds.key){
    if(records[ds.key].kind==='drug'&&(command||rxPick.on))rxToggle(ds.key,command);
    else if(records[ds.key].kind==='aa'&&(command||comparison.enabled))toggleResidue(ds.key);
    else{visitDrug(ds.key);choose(ds.key,'',!!browsing[records[ds.key].kind]?.q)}
  }
  if(ds.jump)openEntry(ds.jump,'',false,ds.siteNumber||'');
  if(ds.layout||ds.mode){layout=ds.layout||layout;measure=ds.mode||measure;home();remember()}
  if(ds.dim){
    dim=Number(ds.dim);
    const pane=$('.rxMolecule');
    if(pane)pane.hidden=false;
    renderMolecule();remember()
  }
  if(ds.form!==undefined){alt=ds.form==='1';detail();remember()}
}
document.addEventListener('click',e=>{
  const site=e.target.closest('.hotspot'),b=e.target.closest('button');
  if(site)activateSite(site,e.metaKey);
  else if(b)action(b.dataset,e.metaKey,b);
  else return;
  if(!lifted&&!b?.dataset.size)emit('lift',settings());
});
finder.addEventListener('input',e=>{if(!e.isComposing)search()});
finder.addEventListener('compositionend',search);
finder.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing||!norm(finder.value))return;
  const q=norm(finder.value),hits=hitsFor(q);
  const exact=singleDrugHit(q,hits);
  const single=hits.length===1&&records[hits[0].k].kind==='drug'?hits[0].k:null;
  const k=exact||single;
  if(!k)return;
  if(directory){
    $('#sheet .sample [data-open="'+k+'"]')?.click();
  }else if(!result.hidden&&current===k){
    visitDrug(current);remember();finder.select();
  }
});
$('.detail').addEventListener('input',e=>{
  if(e.target.type==='range'){ph=+e.target.value;renderMolecule();if(layout==='draw')home()}
});
$('.detail').addEventListener('change',remember);
result.addEventListener('toggle',e=>{if(e.target.open)e.target.scrollIntoView({block:'nearest'})},true);
window.aiddHandbook={
  collapseFigure(){
    if(closeDrugLookup(true))return true;
    if(rxPick.wide){backtrack();return true}
    if(directory&&(directory.query||directory.chart||directory.series)){directoryBack();return true}
    if(!inspecting)return false;
    expandFigure(false);return true;
  },
  // A native first-click surface forwards coordinates while the card is still at its desktop size.
  at(x,y,command=false){
    const el=document.elementFromPoint(x,y),b=el?.closest('button'),site=el?.closest('.hotspot');
    if(site)activateSite(site,command);
    else if(b&&!b.disabled)action(b.dataset,command,b);
    return {state:settings(),resizeOnly:!!b?.dataset.size||b?.dataset.browse==='lock'};
  },
  display(expanded,focusSearch=false){
    if(!expanded)closeDrugLookup();
    expandFigure(false);
    if(!expanded||!lifted)resetTemporaryPH();
    const kind=records[current].kind;
    const unlockedOnCard=expanded&&!lifted&&browsing[kind]?.category&&!categoryLocks[kind];
    if(!expanded&&rxPick.on)backtrack();
    if(!directory&&browsing[kind]&&((!expanded&&lifted)||unlockedOnCard)){
      const next=startCatalog(kind,current);
      if(next!==current)alt=false;
      current=next;
      trackSelection(current);
      remember();
    }
    lifted=expanded;
    if(!expanded){resetRxPick();stopComparing()}
    document.body.classList.toggle('desktop',!expanded);
    if(directory)directory=directoryState();
    finder.value=directory?directory.query:browsing[records[current].kind]?.q||'';$('#miss').hidden=true;result.hidden=false;
    home();if(expanded&&!directory)detail();else result.replaceChildren();
    if(focusSearch)this.find();
    return state();
  },
  find(){closeDrugLookup();if(rxPick.on)backtrack();if(comparison.enabled)choose(current);finder.focus();finder.select()},
  restore(s){
    closeDrugLookup();loadDrugHistory(s.recentDrugs);
    stopComparing();
    exitDirectory();resetRxPick();trayKeys.clear();
    rxUI.layout=s.rxLayout==='long'?'long':'sections';
    rxUI.section=['概览','药代','临床','结构'].includes(s.rxSection)?s.rxSection:'概览';
    rxUI.compare=s.rxCompare==='table'?'table':'cards';
    Object.assign(last,defaultsByPage);aminoSection='aa';
    for(const f of Object.keys(families))familyLast[f]=families[f][0];
    fontSize=[15,17,19].includes(s.fontSize)?s.fontSize:17;
    if(Object.hasOwn(records,s.current))current=s.current;
    trackSelection(current);
    phLocked=s.phLocked===true&&Number.isFinite(s.ph)&&s.ph>=2&&s.ph<=12;
    ph=phLocked?s.ph:defaultPH;
    layout=s.layout==='draw'?'draw':'codes';
    dim=s.dim===3?3:2;
    measure=s.measure==='kd'?'kd':'pka';
    trail.length=0;
    restoreCatalog(s);
    if(records[current].kind==='drug'&&['drug','disease'].includes(s.directory))directory=newPath(s.directory==='drug'?rxRoot:dxRoot);
    alt=s.alt===true&&current===s.current&&!!records[current].models;
    saved.clear();
    if(Array.isArray(s.saved))for(const k of s.saved)if(Object.hasOwn(records,k)&&records[k].kind!=='aa')saved.add(k);
    home();
  },
  reset(){number='';this.restore({current:'H',saved:[...saved],recentDrugs});this.display(lifted);remember()},
  state
};
$('#comparePH').innerHTML=phControls('对比共用 pH');
bindBrowse();bindRx();bindDrugIndex();
home();

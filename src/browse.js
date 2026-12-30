'use strict';
// Combine the hand-written comparison cases with the generated, indexed structures.
for (const [kind,data,first] of [
  ['group',chemistry.handbook,['imi','coo','amd','phenol','amine','sul','indole','pyr','amn']],
  ['drug',chemistry.atlas,['rx2244','rx1983','ibu','azm','sti','rx2519','rx4594','rx4091','rx3961']]
]){
  groups[kind]=[...new Set([...first.filter(k=>data[k]),...Object.keys(data)])];
  for(const [key,r] of Object.entries(data)){
    const prev=records[key]||{};
    records[key]={...prev,...r,key,kind,extra:[prev.extra,r.aliases].filter(Boolean).join(' ')};
  }
}
const saved=new Set(),trail=[];
const blankFilters=()=>({category:'',motif:'',only:false,q:'',...rxFilters()});
const browsing={drug:blankFilters(),group:blankFilters()};
let inspecting=false;
function expandFigure(on){
  inspecting=on&&!!result.querySelector('.plate')&&!result.hidden;
  document.body.classList.toggle('inspecting',inspecting);
  result.querySelector('.plate mol-ball-view')?.refresh?.();
  const toggle=$('#expandFigure');
  if(toggle){
    toggle.textContent=inspecting?'收起大图':'放大图';
    toggle.setAttribute('aria-pressed',String(inspecting));
  }
}
const categoryOf=r=>r.className||r.category;
// Start with easily recognised examples before showing fused and substituted variants.
const featured={imi:['rx4173','rx3961','rx4594'],sul:['azm','rx5505'],indole:['rx3715'],
  amine:['rx33613'],thiol:['rx44093'],pyrrol:['rx44093'],gua:['rx4091'],pyr:['sti','rx4594'],
  lactam:['rx33613'],lactone:['rx68827'],nitro:['rx4173'],urea:['rx5505']};
function examplesFor(g){
  const keys=featured[g]||[];
  return [...new Set([...keys,...groups.drug])].filter(k=>records[k]?.groups.includes(g));
}
const sections=Object.fromEntries(['group','drug'].map(kind=>[kind,
  [...new Set(Object.values(kind==='drug'?chemistry.atlas:chemistry.handbook).map(categoryOf))]]));
const norm=t=>String(t).trim().toLowerCase().replace(/[‐‑–−]/g,'-').replace(/^4-(f|cl|br|me|cn)phe$/,'4-$1-phe');
const indexTerms=Object.values(records).map(r=>{
  const direct=[r.key,r.tri,r.cn,r.en,r.lig,r.pdb,r.cid,r.inchikey,r.cid&&'CID '+r.cid].filter(Boolean).map(norm);
  const aliases=[...Object.values(chemistry.pockets[r.key]?.hits||{}).flat(),r.extra,...(r.extra||'').split(' ')].filter(Boolean).map(norm);
  const terms=[...direct,...aliases,...(r.kind==='drug'?initRx(r).map(norm):[]),...[r.target,r.feature,categoryOf(r),r.kind==='drug'&&r.family].filter(Boolean).map(norm)];
  return {k:r.key,direct,aliases,terms};
});
function hitsFor(q){
  const hits=[];
  const metric=q.match(/^(mw|logp|clogp|tpsa|hbd|hba)\s*([<>]=?|=)\s*(-?\d+(?:\.\d+)?)$/i);
  if(metric){
    const i={mw:1,logp:2,clogp:2,tpsa:3,hbd:4,hba:5}[metric[1]];
    const n=+metric[3];
    for(const k of groups.drug){
      const v=+chemistry.info[k][i];
      if(({'<':v<n,'<=':v<=n,'>':v>n,'>=':v>=n,'=':v===n})[metric[2]])hits.push({k,score:2});
    }
    return hits;
  }
  for(const {k,direct,aliases,terms} of indexTerms){
    const r=records[k],pinyin=r.kind==='drug'&&q.length>1;
    const score=direct.includes(q)?0:aliases.includes(q)||pinyin&&[r.pinyin,r.initials].includes(q)?1:
      terms.some(t=>t.startsWith(q))||pinyin&&(r.pinyin?.startsWith(q)||r.initials?.startsWith(q))?2:
      terms.some(t=>t.includes(q))?3:4;
    if(score<4)hits.push({k,score});
  }
  return hits.sort((a,b)=>a.score-b.score);
}
// Prefix previews and ambiguous initials are never visits.
function singleDrugHit(q,hits=hitsFor(q)){
  const first=hits[0];
  if(!first||first.score>1||records[first.k].kind!=='drug'||hits[1]?.score===first.score)return null;
  return first.k;
}
function catalogue(kind){
  const f=browsing[kind];
  const pool=f.q?hitsFor(f.q).map(h=>h.k).filter(k=>records[k].kind===kind):f.scope|| (f.motif?examplesFor(f.motif):groups[kind]);
  const selected=pool.filter(k=>(kind!=='drug'||rxMatches(k,f))&&(!f.category||categoryOf(records[k])===f.category)&&
    (!f.only||saved.has(k))&&(!f.motif||records[k].groups.includes(f.motif)));
  return kind==='drug'&&f.order?selected.sort((a,b)=>genOrder(a)-genOrder(b)):selected;
}
// Transient filters and reading positions never become preferences.
const categoryLocks={group:'',drug:''};
const tabPositions={};
function startCatalog(kind,key){
  const category=categoryLocks[kind];
  browsing[kind]={...blankFilters(),category};
  return !category||categoryOf(records[key])===category?key:catalogue(kind)[0];
}
function restoreCatalog(settings){
  for(const kind of ['group','drug']){
    const value=settings.categoryLocks?.[kind];
    categoryLocks[kind]=sections[kind].includes(value)?value:'';
    last[kind]=startCatalog(kind,last[kind]);
    delete tabPositions[kind];
  }
  if(browsing[records[current].kind])current=last[records[current].kind];
  releaseCatalog();
}
function syncCategoryLock(kind){
  const b=$('#categoryLock'),category=browsing[kind].category,lock=categoryLocks[kind];
  b.disabled=!category&&!lock;
  b.setAttribute('aria-pressed',String(!!lock));
  b.querySelector('span').textContent=lock?(lock===category?'已锁定':'临时'):'锁定';
  b.title=lock?'已锁定「'+lock+'」，点击解锁':category?'下次进入时保留「'+category+'」':'选择类别后可锁定';
  b.setAttribute('aria-label','锁定类别'+(lock?'「'+lock+'」':''));
  $('#clearFilters').title=lock&&lock===category?'清除筛选并解锁类别':'清除筛选';
}
function openTab(tab){
  const kind=records[current].kind;
  const f=browsing[kind];
  if(f&&!directory)tabPositions[kind]=(f.motif||f.q||f.only||rxHasFilter(f))?null:{category:f.category,top:list.scrollTop};
  resetRxPick();
  if(tab==='disease'||tab==='drug'&&!categoryLocks.drug){openDirectory(tab==='disease'?dxRoot:rxRoot,false);return}
  if(tab==='aa'){choose(last[aminoSection]);return}
  const key=startCatalog(tab,last[tab]);
  choose(key);
  const pos=tabPositions[tab];
  if(pos?.category===browsing[tab].category)list.scrollTop=pos.top;
}
function glowSVG(key,gid){
  const svg=chemistry.svg[key];
  return gid?svg.replace("data-glow='"+gid+"'","class='lit' data-glow='"+gid+"'"):svg;
}
function configureSelect(node,items,caption,value){
  const html='<option value="">'+caption+'</option>'+items.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
  if(node.innerHTML!==html)node.innerHTML=html;
  node.value=value;
}
// Rows have a fixed height. Populate the heavier SVGs just before they scroll into view.
let catalogObserver=null,renderedCatalog='';
function releaseCatalog(){
  catalogObserver?.disconnect();
  catalogObserver=null;
  renderedCatalog='';
}
function fillPreviews(motif){
  catalogObserver=new IntersectionObserver((entries,observer)=>{
    if(observer!==catalogObserver)return;
    for(const {target,isIntersecting} of entries){
      if(!isIntersecting)continue;
      observer.unobserve(target);
      target.querySelector('.figure').innerHTML=glowSVG(target.dataset.key,motif);
    }
  },{root:list,rootMargin:'500px 0px'});
  for(const card of list.querySelectorAll('.entry'))catalogObserver.observe(card);
}
function browseHome(kind){
  const f=browsing[kind],drug=kind==='drug';
  configureSelect($('#category'),sections[kind].map(c=>[c,c]),drug?'全部分类':'全部基团',f.category);
  syncCategoryLock(kind);
  $('#rxFamily').hidden=!drug;
  $('#rxBrowser').hidden=!drug;
  $('#rxAdvanced').hidden=!drug||!f.advanced;
  if(drug)updateRxControls(f);
  if(drug&&f.scope&&!rxPick.on){
    $('#scopeBar').hidden=false;
    $('#rxBrowser').hidden=$('#browseTools').hidden=$('#rxAdvanced').hidden=true;
    const label=[f.caption,f.target,...f.spectrum].filter(Boolean).join(' · ');
    $('#scopeBar').innerHTML='<button data-browse="back" title="返回 '+esc(label)+'">‹ '+esc(label)+'</button>'+
      '<small>'+f.scope.length+' 种</small><button data-dir="quick">全部药物</button>';
    if(f.origin==='disease')selectButtons('tab','disease');
    $('#rxMode').hidden=true;
    $('#browseCount').hidden=false;$('#browseCount').textContent='查看详情';
    $('#goBack').hidden=true;
  }
  if(drug)configureSelect($('#motif'),Object.entries(chemistry.handbook).map(([k,r])=>[k,r.cn+' · '+r.examples.length]),'全部官能团',f.motif);
  $('#onlySaved').setAttribute('aria-pressed',String(f.only));
  $('#onlySaved').textContent=f.only?'★ 已收藏':'☆ 收藏';
  $('#clearFilters').disabled=!(f.category||f.only||f.motif||f.q||finder.value||rxHasFilter(f));
  const stamp=JSON.stringify([kind,{...f,advanced:false},f.only?[...saved]:null]);
  if(renderedCatalog!==stamp){
    releaseCatalog();
    renderedCatalog=stamp;
    const keys=catalogue(kind);
    if(!drug)$('#browseCount').innerHTML='<b>'+keys.length+'</b>'+(drug?'种药物':'个基团');
    if(drug)$('#rxCount').textContent=keys.length+' 种';
    list.className=kind;
    let lastGen='';
    list.innerHTML=keys.map(k=>{
      const r=records[k],g=drug?profile[k].generation:'',tag=drug?r.family:r.className;
      const gen=g||'未分代';
      const heading=drug&&f.order&&lastGen!==gen?'<h3 class="genHeading">'+esc(gen)+'</h3>':'';
      lastGen=gen;
      const label=r.cn+' · '+r.en+' · '+tag;
      return heading+(drug?'<div class="quickTile">':'')+'<button class="entry" data-key="'+k+'" aria-pressed="false" title="'+label+'" aria-label="'+label+'">'+
        '<span class="tile-head"><span>'+tag+'</span><b '+(saved.has(k)?'':'hidden')+'>★</b>'+
        (drug?(g?'<small class="genTag">'+esc(g)+'</small>':''):'<small>'+r.examples.length+' 例</small>')+'</span>'+
        '<span class="figure"></span><span class="names"><strong>'+r.cn+'</strong><small>'+r.en+'</small></span></button>'+(drug?cartButton(k)+'</div>':'');
    }).join('');
    list.classList.toggle('ordered',drug&&f.order&&keys.length>0);
    if(keys.length)fillPreviews(f.motif);
    else{
      const msg=f.only?'没有符合条件的收藏':'没有符合条件的条目';
      list.innerHTML='<div class="empty-list"><strong>'+msg+'</strong><p>'+(f.only?'点详情标题旁的 ☆ 即可收藏。':'试试放宽筛选条件。')+'</p><button data-browse="clear">显示全部</button></div>';
    }
    list.scrollTop=0;
  }
  if(drug){
    syncTray();
    if(rxPick.on)return;
  }
  for(const card of list.querySelectorAll('[data-rank]')){card.removeAttribute('data-rank');card.setAttribute('aria-pressed','false')}
  // Clicking a visible card updates only the selection. Keep the grid and its scroll position intact.
  const prev=list.querySelector('.entry[aria-pressed=true]'),active=list.querySelector('[data-key="'+current+'"]');
  if(prev!==active){
    prev?.setAttribute('aria-pressed','false');
    if(active){
      active.setAttribute('aria-pressed','true');
      const rect=active.getBoundingClientRect(),area=list.getBoundingClientRect();
      if(rect.top>=area.bottom||rect.bottom<=area.top)active.scrollIntoView({block:'nearest'});
    }
  }
}
function revealSelection(){
  list.querySelector('.entry[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
}
function refilter(kind){
  expandFigure(false);
  const keys=catalogue(kind);
  if(kind==='drug'&&rxPick.on){home();renderRxCompare();return}
  if(keys.length)choose(keys.includes(current)?current:keys[0],'',true);
  else{
    home();result.hidden=true;$('#miss').textContent='调整左侧筛选条件，或清除筛选。';$('#miss').hidden=false;
  }
}
function bindBrowse(){
  for(const id of ['category','motif'])$('#'+id).addEventListener('change',e=>{
    const kind=records[current].kind;
    const f=browsing[kind];
    f[id]=e.target.value;
    if(kind==='drug'&&id==='category'){
      f.family='';f.generation='';f.spectrum=[];f.order=false;
    }
    if(id==='motif')f.route='structure';
    if(id==='category'&&categoryLocks[kind]){
      categoryLocks[kind]=e.target.value;
      remember();
    }
    refilter(kind);
  });
  document.addEventListener('keydown',e=>{
    if(e.metaKey&&e.key==='['&&(trail.length||directory)){e.preventDefault();directoryBack();return}
    if(['Enter',' '].includes(e.key)&&e.target.matches('.hotspot')){
      e.preventDefault();activateSite(e.target);
    }
  });
  // The same focus indication is available with a mouse and a keyboard.
  for(const name of ['pointerover','pointerout','focusin','focusout'])result.addEventListener(name,e=>{
    const node=e.target.closest('[data-mark],.hotspot');
    if(!node||node.contains(e.relatedTarget))return;
    const gid=['pointerover','focusin'].includes(name)?node.dataset.mark||node.dataset.group:'';
    const box=node.closest('.compare-card')||result;
    for(const el of box.querySelectorAll('.hotspot,[data-mark]'))el.classList.toggle('lit',gid===(el.dataset.group||el.dataset.mark));
    if(records[current].kind==='drug')for(const path of box.querySelectorAll('[data-glow]'))path.classList.toggle('lit',path.dataset.glow===(gid||browsing.drug.motif));
  });
}
function browseAction(key){
  if(key==='back'){directoryBack();return}
  if(key==='expand'){
    const pane=$('.rxMolecule');
    if(pane)pane.hidden=false;
    expandFigure(!inspecting);return
  }
  const kind=records[current].kind,f=browsing[kind];
  if(key==='lock'){
    categoryLocks[kind]=categoryLocks[kind]?'':f.category;
    syncCategoryLock(kind);remember();return;
  }
  if(key==='star'){
    if(saved.has(current))saved.delete(current);else saved.add(current);
    if(f.only)refilter(kind);
    else{
      list.querySelector('.entry[aria-pressed=true] .tile-head b').hidden=!saved.has(current);
      $('#star').outerHTML=starButton(current);
    }
    remember();return;
  }
  if(key==='clear'){
    if(f.category)categoryLocks[kind]='';
    browsing[kind]=blankFilters();finder.value='';
  }
  if(key==='saved')f.only=!f.only;
  refilter(kind);
}
function rememberVisit(){
  const pocket=result.querySelector('.pocketInfo [data-pocket][aria-pressed=true]')?.dataset.pocket;
  const view={complex:result.querySelector(".pocketScene")?.captureComplex?.(),directory:directoryState(),tableLeft:$('.rxTable')?.scrollLeft||0,current,number,alt,dim,layout,measure,comparison,browsing,last,familyLast,aminoSection,pocket,
    rxPick,rxSection:rxUI.section,query:finder.value,scroll:result.scrollTop,catalogTop:list.scrollTop,inspecting};
  trail.push(JSON.parse(JSON.stringify(view)));
  if(trail.length>40)trail.shift();
}
function backtrack(){
  const t=trail.pop();if(!t)return;
  expandFigure(false);
  ({current,number,alt,dim,layout,measure,aminoSection}=t);
  directory=t.directory;
  resetTemporaryPH();
  Object.assign(rxPick,t.rxPick);rxUI.section=t.rxSection;
  Object.assign(comparison,t.comparison);Object.assign(last,t.last);
  Object.assign(familyLast,t.familyLast);Object.assign(browsing,t.browsing);
  const kind=records[current].kind;
  if(rxPick.on&&!rxPick.batch){
    rxPick.keys=[...trayKeys];
    if(rxPick.keys.length<2&&trail.length){backtrack();return}
  }
  if(!directory&&!rxPick.on&&browsing[kind]&&!catalogue(kind).includes(current))browsing[kind]=blankFilters();
  finder.value=t.query;result.hidden=false;$('#miss').hidden=true;
  home();
  if(browsing[kind])list.scrollTop=t.catalogTop;
  if(lifted){
    detail();
    if($('.rxTable'))$('.rxTable').scrollLeft=t.tableLeft;
    if(t.pocket!==undefined){
      openPocket(+t.pocket);
      result.querySelector('.pocketScene')?.restoreComplex?.(t.complex);
    }
    expandFigure(t.inspecting);result.scrollTop=t.scroll
  }
  remember();
}
function openEntry(k,motif='',variant=false,siteNumber=''){
  if(!records[k])return;
  rememberVisit();
  visitDrug(k);
  const kind=records[k].kind;
  if(browsing[kind]){
    // A direct link or a full set of examples may fall outside the saved category.
    const category=!motif&&categoryLocks[kind]===categoryOf(records[k])?categoryLocks[kind]:'';
    browsing[kind]={...blankFilters(),category,motif,route:motif?'structure':'drug'};
  }
  resetRxPick();dim=2;
  choose(k,siteNumber,false,variant);
  if(browsing[kind])revealSelection();
}
function examples(gid,selected){
  const k=selected||examplesFor(gid)[0];
  if(k)openEntry(k,gid);
}
function activateSite(site,command=false){
  const tile=site.closest('.entry'),group=site.dataset.group;
  if(tile&&(command||comparison.enabled)){toggleResidue(tile.dataset.key);return}
  const k=tile?.dataset.key||site.closest('[data-residue]')?.dataset.residue||current;
  const variant=['imi','coo'].includes(group)&&species(records[k])===k+'2';
  if(tile&&current!==k)choose(k);
  openEntry(group,'',variant);
}
function starButton(k){
  const on=saved.has(k),label=on?'取消收藏':'收藏';
  return '<button id="star" data-browse="star" title="'+label+'" aria-label="'+label+'" aria-pressed="'+on+'">'+(on?'★':'☆')+'</button>';
}

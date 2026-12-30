'use strict';
// The tree stores paths, not labels. A family name can occur under several classes.
const directories=[],topicNodes={},familyNode={};
function child(parent,title,kind){
  let found=parent?.children.find(n=>n.title===title&&n.kind===kind);
  if(found)return found;
  const id=directories.length;
  const n={id,title,kind,parent,children:[],path:[...(parent?.path||[]),id],keys:[],count:0};
  parent?.children.push(n);directories.push(n);return n;
}
const rxRoot=child(null,'药物图鉴','drug'),dxRoot=child(null,'疾病索引','disease');
const unique=a=>Array.from(new Set(a));
for(const k of groups.drug){
  const path=rxTaxonomy(records[k]);
  let n=rxRoot;n.keys.push(k);
  for(const [i,name] of path.entries()){
    n=child(n,name,i===path.length-1?'family':'class');
    n.keys.push(k);
  }
  familyNode[k]=n;
}
for(const t of diseaseList){
  const notes=topicNotes[t.id],sec=child(dxRoot,t.section,'section');
  const branch=child(sec,notes.branch,'branch'),n=child(branch,t.name,'topic');
  n.topic=t;n.notes=notes;topicNodes[t.id]=n;
  n.keys=groups.drug.filter(k=>profile[k].diseases.includes(t.id));
  for(const i of n.path)directories[i].count++;
}
for(const n of directories.slice().reverse()){
  if(n.count&&!n.topic)n.keys=unique(n.children.flatMap(c=>c.keys));
  if(n.kind==='family'){
    const g=unique(n.keys.map(k=>profile[k].generation).filter(Boolean));
    if(g.length>1){
      const byGen=n.keys.slice().sort((a,b)=>genOrder(a)-genOrder(b));
      for(const k of byGen)child(n,profile[k].generation||'未分代','generation').keys.push(k);
    }
  }
}
const alpha=(a,b)=>sorter(a.title,b.title);
const prioritize=['抗感染药物','激酶与肿瘤生物学','循环系统','抗细菌药物','β-内酰胺类','头孢菌素类','青霉素类','激酶与信号','EGFR 酪氨酸激酶抑制剂','BCR-ABL 酪氨酸激酶抑制剂','感染性疾病','肿瘤','心血管与血脂','细菌感染','病毒感染','肺部肿瘤','细菌性肺炎','尿路感染'];
const rank=n=>prioritize.includes(n.title)?prioritize.indexOf(n.title):100;
for(const n of directories)if(n.kind!=='family')n.children.sort((a,b)=>rank(a)-rank(b)||alpha(a,b));
let directory=null, sheetObserver=null;
const dirNode=()=>directories[directory?.id];
const dirRoot=()=>directories[dirNode()?.path[0]];
const sheetEl=()=>$('#sheet');
function directoryState(){
  if(!directory)return null;
  return {...directory,namesTop:$('#sheet .indexRows')?.scrollTop||0,top:sheetEl().scrollTop,tree:$('#tree').scrollTop,
    opened:all('#sheet details').map(d=>d.open)};
}
function newPath(n){
  return {id:n.id,expanded:n.path.slice(),target:'',spectrum:'',query:'',chart:false};
}
function openDirectory(n,push=true,changes={}){
  if(!n)return;
  if(push)rememberVisit();
  expandFigure(false);stopComparing();resetRxPick();resetTemporaryPH();
  // New visits show just this path. Explicit Back restores the previous snapshot.
  const tree=n.parent&&dirRoot()===directories[n.path[0]]?$('#tree').scrollTop:0;
  directory={...newPath(n),tree,...changes};
  current=last.drug;number='';alt=false;
  finder.value=directory.query;
  home();remember();
}
function exitDirectory(){
  directory=null;
  if(sheetObserver){sheetObserver.disconnect();sheetObserver=null}
  if(!$('#directory').hidden){
    $('#directory').hidden=true;
    document.body.classList.remove('inDirectory');
    sheetEl().replaceChildren();$('#tree').replaceChildren();
  }
}
function toolbarMode(on,dx=false){
  const mode=$('#rxMode');
  mode.hidden=!on||dx;
  mode.textContent=directory?'结构卡片':'分级目录';
  mode.dataset.dir=directory?'quick':'root';
  if(dx){
    $('#browseCount').hidden=false;
    $('#browseCount').innerHTML='<b>'+diseaseList.length+'</b> 个专题';
  }
}
function showDirectory(){
  const root=dirRoot();
  document.body.classList.add('inDirectory');
  $('#directory').hidden=false;
  $('#miss').hidden=true;result.hidden=true;
  releaseCatalog();list.replaceChildren();list.className='';
  result.replaceChildren();
  selectButtons('tab',root.kind);
  $('#compareButton').hidden=true;
  $('.tools .switch').hidden=true;
  toolbarMode(true,root===dxRoot);
  $('#goBack').hidden=!trail.length&&!dirNode().parent&&!directory.query;
  finder.placeholder=root===dxRoot?'搜疾病、药物或靶点…':'药名、拼音首字母、分类、靶点…';
  renderTree();renderSheet();
}
function renderTree(anchor=directory.id){
  const node=dirNode(),el=$('#tree');
  const branch=n=>{
    const open=directory.expanded.includes(n.id),has=n.children.length>0;
    return '<div class="branch" style="--level:'+(n.path.length-2)+'" data-current="'+(node===n)+'" data-inpath="'+node.path.includes(n.id)+'">'+
      (has?'<button class="twist" aria-label="'+(open?'收起':'展开')+esc(n.title)+'" data-fold="'+n.id+'" aria-expanded="'+open+'">›</button>':'<i></i>')+
      '<button data-node="'+n.id+'" title="'+esc(n.title)+'"'+(has?' data-branch aria-expanded="'+open+'"':'')+
      (node===n?' aria-current="page"':'')+'><span>'+esc(n.title)+'</span><small>'+sizeText(n)+'</small></button></div>'+
      (open?n.children.map(branch).join(''):'');
  };
  el.innerHTML='<button class="treeRoot" data-node="'+dirRoot().id+'">'+(dirRoot()===dxRoot?'全部疾病':'药物分类')+
    '<span>'+sizeText(dirRoot())+'</span></button>'+dirRoot().children.map(branch).join('');
  el.scrollTop=directory.tree||0;
  const active=el.querySelector('[data-node="'+anchor+'"]');
  if(active&&el.clientWidth)active.scrollIntoView({block:'nearest'});
}
function sizeText(n){return n.count&&n.kind!=='topic'?n.count:n.keys.length}
function captionCount(n){return sizeText(n)+(n.count&&n.kind!=='topic'?' 个专题':' 种药物')}
function crumb(n){return '<button data-node="'+n.id+'">'+esc(n.title)+'</button>'}
function drawPath(){
  const n=dirNode(),q=directory.query,chart=directory.chart;
  const path=q?[dirRoot().id]:n.path;
  const last=q?'搜索结果':directory.series?'家族演化图':chart?chartName(n):'';
  $('#crumbs').innerHTML=path.map(i=>i===n.id&&!last?'<strong>'+esc(n.title)+'</strong>':crumb(directories[i]))
    .concat(last?['<strong>'+last+'</strong>']:[]).join('<i>›</i>');
}
function sheetHeading(name,small,actions=''){
  return '<div class="sheetHeading"><h2>'+esc(name)+'</h2><span>'+esc(small)+'</span>'+actions+'</div>';
}
function jumpBtn(n,label=n.title){
  return '<button class="dirLink" data-node="'+n.id+'">'+esc(label)+' <span>›</span></button>';
}
function iconFor(title){
  // Compact line icons are drawn with the current theme's semantic colours.
  const shapes=[
    [/感染|细菌|真菌|病毒/,'M5 6l13 12M6 16l4-4M12 5v3M16 9l2-2M4 12h3M14 19v2M20 13h2M6 5a4 4 0 0 0-1 6l8 8a4 4 0 1 0 6-6l-8-8a4 4 0 0 0-5 0Z'],
    [/心|血液/,'M3 12l9 9 9-9C26 5 17 0 12 7 7 0-2 5 3 12Zm0 0h5l2-3 3 7 2-4h6'],
    [/肿瘤|癌|靶向/,'M6 2c0 10 12 10 12 20M18 2C18 12 6 12 6 22M7 5h10M7 19h10M9 8h6M9 16h6'],
    [/神经|精神/,'M12 5c-2-4-8-2-7 3-4 1-4 7 0 8-1 5 5 7 7 3 2 4 8 2 7-3 4-1 4-7 0-8 1-5-5-7-7-3v14M5 8l3 2m11-2-3 2M5 16l3-2m11 2-3-2'],
    [/呼吸|肺/,'M12 2v9m0-2L7 14m5-5 5 5M9 6C5 4 1 16 3 20c1 2 7 0 7-3V9m5-3c4-2 8 10 6 14-1 2-7 0-7-3V9'],
    [/代谢|分泌|肾|泌尿/,'M12 2C8 8 4 12 4 15a8 8 0 0 0 16 0c0-3-4-7-8-13Zm-4 13q0 4 4 4'],
    [/炎|免疫/,'M12 2 3 6v5q1 8 9 11 8-3 9-11V6L12 2Zm-4 9 3 3 5-6'],
    [/眼/,'M2 12q10-15 20 0-10 15-20 0Zm13 0a3 3 0 1 0-6 0 3 3 0 1 0 6 0'],
    [/消化/,'M9 2v6c0 3 4 4 5 1 4-7 11 2 6 7-4 5-10 0-12 6m-3-1c2-7 7-3 8-7-4 0-8-2-8-6V2']
  ];
  const path=shapes.find(([re])=>re.test(title))?.[1]||'M4 20a5 5 0 0 1 0-7l9-9a5 5 0 1 1 7 7l-9 9a5 5 0 0 1-7 0ZM9 8l7 7';
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
}
function directoryGrid(nodes){
  return '<div class="dirGrid">'+nodes.map(n=>{
    const sub=n.children.slice(0,3).map(c=>c.title).join(' · ');
    const hint=n.topic?n.topic.brief:sub||unique(n.keys.flatMap(k=>profile[k].targets)).slice(0,3).join(' · ');
    const tone=['accent','n','aro','s','polar'][n.parent.children.indexOf(n)%5];
    return '<button class="dirCard" data-node="'+n.id+'" title="'+esc(n.title+(hint?' · '+hint:''))+'">'+
      (n.path.length===2?'<i style="--hue:var(--'+tone+')">'+iconFor(n.title)+'</i>':'')+
      '<span><b>'+esc(n.title)+'</b><small>'+esc(hint||captionCount(n))+'</small></span>'+
      '<em>'+sizeText(n)+'</em><strong>›</strong></button>';
  }).join('')+'</div>';
}
function cartButton(k){
  return '<button class="cartAdd" data-cart="'+k+'" aria-label="加入对比 '+esc(records[k].cn)+'">＋</button>';
}
function tileGrid(keys){
  return '<div class="dirDrugs">'+keys.map(k=>{
    const r=records[k];
    return '<div class="sample"><button data-open="'+k+'" title="查看 '+esc(r.cn)+'">'+
    '<span class="sampleTag">'+esc(profile[k].generation||r.family)+'</span>'+
    '<span class="sampleFigure" data-draw="'+k+'"></span><b>'+esc(r.cn)+'</b><small>'+esc(r.en)+'</small></button>'+cartButton(k)+'</div>';
  }).join('')+'</div>';
}
function chartName(n){
  return featuredSeries[n.title]||n.children.length?'家族演化图':'家族结构图';
}
function seriesPage(){
  const cards=Object.entries(featuredSeries).map(([title,data])=>{
    const n=directories.find(d=>d.kind==='family'&&d.title===title);
    const [a,b,label,directed]=data.link;
    const pair=[a,b].map(i=>n.keys.find(k=>records[k].en.toLowerCase()===data.examples[i][0]));
    return '<button data-chart="'+n.id+'" class="seriesCard"><span>'+esc(title)+' <b>›</b></span>'+
      '<div>'+pair.map(k=>'<span><i data-draw="'+k+'"></i>'+esc(records[k].cn)+'</span>').join('<strong>'+(directed?'→':'· · ·')+'</strong>')+'</div>'+
      '<small>'+esc(label)+'</small></button>';
  });
  return sheetHeading('家族演化图',cards.length+' 个专题')+
    '<div class="seriesGrid">'+cards.join('')+'</div>';
}
function familyActions(n){
  const gens=n.children.filter(c=>c.title!=='未分代').length;
  if(n.keys.length<2)return '';
  return '<div class="batchLine"><button class="primaryDir" data-chart="'+n.id+'">'+chartName(n)+'</button>'+
    (gens?'<button data-batch="gen" title="每代取一例对比">代际对比</button>':'')+
    '<button data-batch="family">同类对比 · '+n.keys.length+'</button></div>';
}
function tagOption(field,name,label){
  return '<button data-lens="'+field+'" data-value="'+esc(name)+'" aria-pressed="'+(directory[field]===name)+'">'+esc(label||name)+'</button>';
}
function spectrumSection(n){
  const tags=unique(n.keys.flatMap(k=>profile[k].spectrum));
  return tags.length?'<div class="pickLine"><b>抗菌谱</b>'+tags.map(t=>tagOption('spectrum',t,t.replace('革兰','革兰氏'))).join('')+'</div>'+
    '<p class="muted scopeNote">仅收录部分敏感菌标签，未标注不代表无活性。请结合具体菌株的药敏结果。</p>':'';
}
function scopedKeys(n){
  return n.keys.filter(k=>(!directory.spectrum||profile[k].spectrum.includes(directory.spectrum))&&
    (!directory.target||profile[k].targets.includes(directory.target)));
}
function studyFamily(n){
  const family=n.kind==='generation'?n.parent:n;
  const buttons=family.children.length?'<div class="pickLine genLine">'+[family,...family.children].map(c=>'<button data-node="'+c.id+'" aria-pressed="'+(c===n)+'">'+(c===family?'全部':esc(c.title))+'</button>').join('')+'</div>':'';
  return sheetHeading(family.title,directory.spectrum?scopedKeys(n).length+' / '+n.keys.length+' 种药物':captionCount(n))+familyActions(family)+buttons+
    spectrumSection(n)+tileGrid(scopedKeys(n).slice().sort((a,b)=>genOrder(a)-genOrder(b)));
}
function studyTopic(n){
  const d=n.topic,note=n.notes;
  const sources=[{url:d.url,title:'疾病资料'},...(note.refs||[])];
  const more='<details class="learn"><summary>疾病分型、发病机制与通路</summary>'+
    rxFields([['分型与情境',note.types],['发病机制',note.mechanism],['相关通路或过程',note.pathway],['药物机制对照',note.compare]])+
    '<div class="learnLinks">'+sources.map(r=>ref(esc(r.url),esc(r.title)+' ↗')).join('')+'</div></details>';
  const targets=d.targets.filter(t=>n.keys.some(k=>profile[k].targets.includes(t)));
  const others=unique(n.keys.flatMap(k=>profile[k].targets)).filter(t=>!targets.includes(t));
  const tags=targets.concat(others);
  const target=tags.length?'<div class="pickLine"><b>靶点</b>'+tags.map(t=>tagOption('target',t)).join('')+'</div>':'';
  const drugs=scopedKeys(n);
  const families=unique(drugs.map(k=>familyNode[k])).sort((a,b)=>b.keys.filter(k=>drugs.includes(k)).length-a.keys.filter(k=>drugs.includes(k)).length);
  return sheetHeading(d.name,captionCount(n))+'<p class="lead">'+esc(d.brief)+'</p>'+more+
    '<p class="muted scopeNote">关联供学习，可能含联合方案成分。具体适应证请核对制剂说明书。</p>'+
    target+families.map(f=>{
      const familyKeys=drugs.filter(k=>familyNode[k]===f);
      return '<div class="setTitle">'+jumpBtn(f)+'<small>'+familyKeys.length+' 种</small>'+
        (familyKeys.length>1?'<button class="fastCompare" data-batch="topic" data-value="'+f.id+'">对比本组</button>':'')+'</div>'+tileGrid(familyKeys);
    }).join('');
}

function directoryPage(n){
  if(directory.series)return seriesPage();
  if(directory.chart)return lineageHTML(n.title,n.keys);
  if(n.kind==='topic')return studyTopic(n);
  if(['family','generation'].includes(n.kind))return studyFamily(n);
  const dx=dirRoot()===dxRoot,root=n===dirRoot();
  let html=(n===rxRoot?inlineDrugIndex():'')+sheetHeading(root?(dx?'按疾病查药':'按类别查药'):n.title,root&&dx?'':captionCount(n));
  if(root){
    const featured=dx?[topicNodes.nsclc,topicNodes.uti,topicNodes.htn,topicNodes.t2dm]:
      ['头孢菌素类','EGFR 酪氨酸激酶抑制剂','他汀类'].map(t=>directories.find(c=>c.title===t));
    html+='<div class="dirShortcuts"><b>直达</b>'+featured.filter(Boolean).map(c=>jumpBtn(c,c.title.replace('EGFR 酪氨酸激酶抑制剂','EGFR 抑制剂'))).join('')+'</div>';
    if(!dx)html+='<div class="quickLinks"><button data-dir="series">家族演化图</button><button data-dir="target">查靶点</button><button data-dir="structure">查结构</button><button data-dir="saved">☆ 我的收藏</button></div>';
  }
  if(['细菌感染','抗细菌药物'].includes(n.title)){
    html+=spectrumSection(n);
    if(directory.spectrum){
      const filtered=scopedKeys(n);
      return html+sheetHeading(directory.spectrum,captionCount({keys:filtered}))+tileGrid(filtered);
    }
  }
  return html+directoryGrid(n.children);
}
function directoryResults(q){
  const s=norm(q).replace('革兰氏','革兰'),hits=hitsFor(s);
  const nodes=directories.filter(n=>n.parent&&n.kind!=='generation'&&
    (norm(n.title).includes(s)||n.topic?.targets.some(t=>norm(t)===s)||norm(n.topic?.id)===s));
  const keys=hits.map(h=>h.k).filter(k=>records[k].kind==='drug');
  const more=hits.map(h=>h.k).filter(k=>records[k].kind!=='drug').slice(0,8);
  const at=nodes.filter(n=>n.path[0]===dirRoot().id),other=nodes.filter(n=>!at.includes(n));
  return sheetHeading('搜索结果',nodes.length+' 项目录 · '+keys.length+' 种药物')+
   (nodes.length?directoryGrid(at.concat(other)):'')+
   (more.length?'<div class="moreLinks">'+linkedEntries(more)+'</div>':'')+
   (keys.length?tileGrid(keys):!nodes.length&&!more.length?'<p>未找到匹配条目。试试疾病名、药物通用名、靶点或官能团。</p>':'');
}
function renderSheet(){
  const el=sheetEl();
  drawPath();sheetObserver?.disconnect();
  el.innerHTML=directory.query?directoryResults(directory.query):directoryPage(dirNode());
  for(const [i,d] of all('#sheet details').entries())if(directory.opened?.[i]!=null)d.open=directory.opened[i];
  el.scrollTop=directory.top||0;
  const names=el.querySelector('.indexRows');
  if(names)names.scrollTop=directory.namesTop||0;
  sheetObserver=new IntersectionObserver(items=>{
    for(const {target,isIntersecting} of items)if(isIntersecting&&target.isConnected){
      target.innerHTML=structure(target.dataset.draw);
      sheetObserver.unobserve(target);
    }
  },{root:el,rootMargin:'300px'});
  for(const fig of el.querySelectorAll('[data-draw]'))sheetObserver.observe(fig);
  syncTray();
}
function directorySearch(){
  if(!directory.query){
    if(!finder.value.trim())return;
    directory.before=directoryState();
  }
  directory.query=finder.value.trim();
  if(!directory.query&&directory.before)directory=directory.before;
  else {directory.top=0;directory.opened=[]}
  $('#goBack').hidden=!trail.length&&!dirNode().parent&&!directory.query;
  renderSheet();
}
function quickDrugs(mode='quick'){
  if(directory||browsing.drug.scope)rememberVisit();
  const k=startCatalog('drug',last.drug);
  if(mode==='saved'){browsing.drug={...blankFilters(),only:true}}
  if(mode==='target'||mode==='structure')browsing.drug={...blankFilters(),route:mode};
  exitDirectory();resetRxPick();finder.value='';
  current=k;trackSelection(k);refilter('drug');
  const pos=tabPositions.drug;
  if(mode==='quick'&&pos?.category===browsing.drug.category)list.scrollTop=pos.top;
}
function directoryDrug(k){
  if(!directory){openEntry(k);return}
  const n=dirNode(),q=directory.query;
  rememberVisit();
  visitDrug(k);
  const pool=q?hitsFor(norm(q).replace('革兰氏','革兰')).map(h=>h.k).filter(i=>records[i].kind==='drug'):scopedKeys(n);
  if(!q&&['family','generation'].includes(n.kind))pool.sort((a,b)=>genOrder(a)-genOrder(b));
  const f=browsing.drug=blankFilters();
  f.scope=pool.includes(k)?pool:null;
  f.caption=q||n.title;f.origin=dirRoot().kind;
  if(n.topic){f.disease=n.topic.id;f.target=directory.target}
  if(directory.spectrum&&!q)f.spectrum=[directory.spectrum];
  if(q||!f.scope){f.disease='';f.target='';f.spectrum=[]}
  dim=2;choose(k,'',false);
  if(q&&Object.values(chemistry.pockets[k]?.hits||{}).some(ids=>ids.includes(q.toUpperCase())))finder.value=q;
  revealSelection();
}
// Only sidebar branches toggle. Breadcrumbs, grid cards and leaves always navigate.
function toggleBranch(n,byName){
  const closing=directory.expanded.includes(n.id);
  const expanded=closing?n.path.slice(0,-1):n.path.slice();
  const hidesPage=closing&&dirNode().path.includes(n.id)&&
    (directory.id!==n.id||directory.chart||directory.spectrum);
  const changesBranch=!closing&&!n.path.includes(directory.id);
  const showLevel=byName
    ? directory.id!==n.id||directory.query||directory.chart||directory.spectrum
    : !directory.query&&(hidesPage||changesBranch);
  if(showLevel){
    openDirectory(n,true,{expanded});
  }else{
    directory.expanded=expanded;
    directory.tree=$('#tree').scrollTop;
    renderTree(n.id);
  }
}
function directoryAction(ds){
  if(ds.cart||ds.cartOp||ds.batch){cartAction(ds);return true}
  if(ds.open){directoryDrug(ds.open);return true}
  if(ds.fold!==undefined){toggleBranch(directories[ds.fold],false);return true}
  if(ds.node!==undefined){
    const n=directories[ds.node];
    if(ds.branch!==undefined)toggleBranch(n,true);
    else openDirectory(n);
    return true;
  }
  if(ds.chart!==undefined){openDirectory(directories[ds.chart],true,{chart:true});return true}
  if(ds.dir==='tree'){
    const hide=document.body.classList.toggle('hideTree');
    pressed($('#treeToggle'),!hide);$('#treeToggle').title=hide?'展开左侧目录':'收起左侧目录';
    if(!hide)$('#tree [aria-current]')?.scrollIntoView({block:'nearest'});
    return true;
  }
  if(ds.dir){
    if(ds.dir==='series')openDirectory(rxRoot,true,{series:true});
    else if(ds.dir==='root')openDirectory(rxRoot);
    else quickDrugs(ds.dir);
    return true;
  }
  if(ds.lens){
    const el=sheetEl();
    const before=el.scrollTop;
    directory=directoryState();
    directory[ds.lens]=directory[ds.lens]===ds.value?'':ds.value;
    renderSheet();el.scrollTop=before;
    return true;
  }
  return false;
}
function directoryBack(){
  if(directory?.query){finder.value='';directorySearch();return}
  if(trail.length){backtrack();return}
  if(dirNode()?.parent)openDirectory(dirNode().parent,false);
}

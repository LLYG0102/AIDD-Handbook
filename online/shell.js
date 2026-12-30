// Browser host for the existing handbook. No service, analytics or account required.
(() => {
  'use strict';
  const body=document.body, desk=$('#workbench'), modal=$('#webPanel'), banner=$('#webToast');
  const labels={aa:'氨基酸',group:'药化手册',drug:'药物图鉴',disease:'疾病索引'};
  const palettes={system:['自动','linear-gradient(90deg,#f7fafc 50%,#21303b 50%)'],light:['瓷白','#f4f8fa'],paper:['暖杏','#f1debc'],mint:['薄荷','#bfead6'],rose:['樱粉','#ffd6e5'],dark:['深青','#233d43'],ocean:['深海','#173e71'],violet:['暮紫','#534375'],graphite:['石墨','#49494d']};
  const valid=k=>typeof k==='string'&&Object.hasOwn(records,k);
  const own=(obj,k)=>Object.hasOwn(obj,k);
  const local='aidd.web.v1';
  let stored={},canSave=true;
  try{stored=JSON.parse(localStorage.getItem(local))||{}}catch{canSave=false}
  let theme=own(palettes,stored.theme)?stored.theme:'dark';
  const validList=a=>Array.isArray(a)?unique(a.filter(valid)):[];
  let visits=validList(stored.visits).slice(0,40);
  let active=false,scheduled=false,inRoute=false,timeout,visibleKey='',lastURL='',lastMain='',loadingAlignment=false;
  const snapshots=new Map();
  let fromDesk=false,typing=false,sequence=0;
  // Reuse the Mac reader's back stack to recover the selected class, scroll
  // position, comparison and pinned contact when using browser navigation.
  function rememberView(view){
    if(!active||inRoute)return;
    if(fromDesk){view.webDesk=true;return}
    if(!history.state?.entry||lastURL!==location.hash)return;
    const id=history.state.entry;
    snapshots.set(id,{url:lastURL,view});
    if(snapshots.size>40)snapshots.delete(snapshots.keys().next().value);
  }
  function returnToList(t){
    if(t?.webDesk)showDesk();
    else if(rxPick.on){const k=rxPick.keys[0];resetRxPick();choose(k)}
    else showDesk();
  }
  function forgetDrug(key){
    visits=visits.filter(k=>key?k!==key:records[k].kind!=='drug');
  }
  const enc=encodeURIComponent;
  const typeOf={aa:'amino-acid',drug:'drug',group:'group'};
  const urls=new Map(),ids=new Map();
  for(const [k,r] of Object.entries(records)){
    const base=r.en.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||enc(k);
    let id=typeOf[r.kind]+'/'+base;
    if(ids.has(id))id+='-'+enc(k);
    ids.set(id,k);urls.set(k,id);
  }
  const slug=k=>urls.get(k).split('/')[1];
  const drugKey=name=>ids.get('drug/'+name);
  function toast(text){
    clearTimeout(timeout);
    banner.textContent=text;banner.hidden=false;timeout=setTimeout(()=>banner.hidden=true,2600);
  }
  function storePrefs(){
    if(!active||!canSave)return;
    try{localStorage.setItem(local,JSON.stringify({prefs:settings(),theme,visits,compare:[...trayKeys]}))}
    catch{canSave=false;toast('浏览器限制了本地存储，本次更改仅在当前页面有效')}
  }
  function receive(topic){if(active&&topic==='settings')queue()}
  function panel(title,html){
    closeDrugLookup();
    $('#webPanelTitle').textContent=title;$('#webPanelBody').innerHTML=html;
    if(!modal.open)modal.showModal();
    modal.scrollTop=0;
  }
  function closePanel(){if(modal.open)modal.close()}
  async function copy(text,message='已复制'){
    try{
      if(!navigator.clipboard?.writeText)throw new Error();
      await navigator.clipboard.writeText(text);
    }catch{
      const box=document.createElement('textarea');
      box.value=text;box.style.position='fixed';box.style.left='-9999px';
      (modal.open?modal:body).append(box);box.select();
      let ok=false;try{ok=document.execCommand('copy')}catch{}
      box.remove();
      if(!ok){
        panel('手动复制','<p>浏览器限制了自动复制，请按 Ctrl / ⌘ + C。</p><input id="manualCopy" readonly aria-label="待复制内容">');
        $('#manualCopy').value=text;$('#manualCopy').select();return;
      }
    }
    closePanel();toast(message);
  }
  function paintSample(){
    const scene=window.aiddViewer,canvas=$('#samplePdb canvas');
    if(!scene||!canvas)return;
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const img=ctx.createImageData(w,h);
    const rib=window.makeRibbon({...scene.data,chain:'A'},scene.data.segments);
    rib.magnify(1.08);
    rib.paint(ctx,{w,h,rgba:img.data,depth:new Float32Array(w*h)},img,2,scene.capsule,true,false,false);
  }
  function modules(){
    const art=k=>chemistry.svg[k].replaceAll('hotspot','preview-site').replace(/tabindex=['"]0['"]/g,'');
    const data=[
      ['aa',groups.aa.length+' 标准 · '+groups.extra.length+' 非天然',art('Y')],
      ['group',groups.group.length+' 种官能团',art('indole')],
      ['drug',groups.drug.length+' 种药物',art(drugKey('imatinib'))],
      ['disease',diseaseList.length+' 个主题',iconFor('心')]
    ];
    $('#wb-modules').innerHTML=data.map(([kind,n,svg])=>'<button class="module-card" data-web="'+kind+'"><span><b>'+labels[kind]+'</b><small>'+n+'</small></span><span class="wb-art" aria-hidden="true">'+svg+'</span></button>').join('');
  }
  const button=(cmd,label,primary=false)=>'<button data-web="'+cmd+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';
  function rows(keys,remove=''){
    return keys.map(k=>{
      const r=records[k];
      return '<div class="web-row"><button class="row-link" data-web-key="'+esc(k)+'"><b>'+esc(r.cn)+'</b><span>'+esc(r.en)+'</span><em>'+({aa:'氨基酸',group:'官能团',drug:'药物'})[r.kind]+'</em></button>'+
        (remove?'<button data-web-remove="'+remove+'" data-id="'+esc(k)+'" aria-label="移除'+esc(r.cn)+'">×</button>':'')+'</div>';
    }).join('');
  }
  function listHTML(keys,kind,homePage=false){
    const examples=kind==='history'?['查过的条目会出现在这里','搜索伊马替尼','ymtn']:['点亮星标，留住常用条目','去看酪氨酸','Tyr'];
    const empty='<div class="wb-empty"><span>'+examples[0]+'</span><button class="wb-link" data-web-query="'+examples[2]+'">'+examples[1]+' ›</button></div>';
    return '<div class="'+(homePage?'wb-box':'web-list')+'">'+(keys.length?rows(homePage?keys.slice(0,4):keys,homePage?'':kind):empty)+'</div>';
  }
  function homeLists(){
    $('#wb-recent').innerHTML=listHTML(visits,'history',true);
    $('#wb-favorites').innerHTML=listHTML([...saved].reverse(),'favorites',true);
  }
  function library(kind){
    const keys=kind==='favorites'?[...saved].reverse():kind==='compare'?[...trayKeys]:visits;
    let text=listHTML(keys,kind);
    if(kind==='compare'){
      text=keys.length?text:'<p>可在药物图鉴或结构搜索结果中点 ＋ 加入药物。选两种或更多即可比较结构和性质。</p>';
      text+='<div class="web-buttons">'+(keys.length?button('clearCompare','清空'):'')+button('drug','浏览药物')+
        (keys.length>=2?button('start','开始对比',true):button('exampleCompare','查看 ABL 示例',true))+'</div>';
    }
    if(kind==='history'&&keys.length)text+='<div class="web-buttons">'+button('clearHistory','清空浏览记录')+'</div>';
    panel(({favorites:'我的收藏',history:'最近查阅',compare:'药物对比'})[kind]+' · '+keys.length,text);
  }
  function showDesk(){
    closePanel();closeDrugLookup();expandFigure(false);
    body.classList.add('at-home');desk.hidden=false;visibleKey='';
    homeLists();desk.scrollTop=0;
    if(!$('#samplePdb').dataset.painted){
      $('#samplePdb').dataset.painted='1';requestAnimationFrame(paintSample);
    }
    queue();
  }
  function enter(){
    closePanel();closeDrugLookup();
    if(!desk.hidden){
      fromDesk=true;trail.length=0;desk.hidden=true;body.classList.remove('at-home');
      resetRxPick();stopComparing();expandFigure(false);
    }
    queue();
  }
  function openItem(k){
    if(!valid(k))return;
    enter();openEntry(k);
  }
  function openDisease(id){
    if(!own(topicNodes,id))return;
    enter();openDirectory(topicNodes[id]);
  }
  function filterDrugs(f,k){
    const old=browsing.drug;
    browsing.drug={...blankFilters(),...f};
    const matches=catalogue('drug');
    if(!matches.length){browsing.drug=old;return false}
    browsing.drug=old;enter();rememberVisit();resetRxPick();
    browsing.drug={...blankFilters(),...f};
    choose(matches.includes(k)?k:matches[0]);revealSelection();return true;
  }
  const openTarget=(name,k)=>byTarget.has(name)&&filterDrugs({route:'target',target:name},k);
  const openList=(q,k)=>filterDrugs({q:norm(q)},k);
  function openComplex(k,pid,options){
    if(!valid(k))return false;
    const i=chemistry.pockets[k]?.models.findIndex(m=>m.pid===pid);
    if(!(i>=0))return false;
    openItem(k);openPocket(i);
    const view=result.querySelector('.pocketScene');
    if(view&&options){
      const state=view.captureComplex(),p=options.get('pair'),chain=options.get('chain');
      if(options.has('pocket'))state.full=false;
      if(options.has('hideLabels'))state.labels=false;
      if(/^[0-3]$/.test(options.get('mode')))state.mode=Number(options.get('mode'));
      if(['all','hbond','hydrophobic','metal'].includes(options.get('filter')))state.filter=options.get('filter');
      if(chain&&/^[A-Za-z0-9]{1,4}$/.test(chain))state.chain=chain;
      if(p&&/^\d{1,4}$/.test(p))state.pair=Number(p);
      view.restoreComplex(state);
    }
    queue();return !!view;
  }
  function addCompare(k){
    if(valid(k)&&records[k].kind==='drug')trayKeys.add(k);
    syncTray(true);queue();
  }
  function startCompare(){
    if(trayKeys.size<2){library('compare');return}
    enter();stopComparing();cartAction({cartOp:'start'});
  }
  function compareKeys(keys){
    if(keys.length<2)return false;
    if(keys.every(k=>records[k].kind==='aa')){
      openItem(keys[0]);Object.assign(comparison,{enabled:true,keys,page:pageFor(keys[0]),wide:true});refreshComparison();
    }else if(keys.every(k=>records[k].kind==='drug')){
      // A shared example must not replace a visitor's personal comparison list.
      enter();rememberVisit();expandFigure(false);exitDirectory();stopComparing();
      Object.assign(rxPick,{on:true,wide:true,keys,batch:'药物对比',mode:keys.length>5?'table':rxUI.compare});
      current=keys[0];result.hidden=false;$('#miss').hidden=true;home();renderRxCompare();result.scrollTop=0;
    }else return false;
    return true;
  }
  function ensureAligned(){
    if(loadingAlignment||chemistry.scaffolds.length)return;
    loadingAlignment=true;
    const script=document.createElement('script');script.src='aligned.js';
    script.onload=()=>{
      if(!desk.hidden)return;
      if(rxPick.on){const y=result.scrollTop,x=$('.rxTable')?.scrollLeft;renderRxCompare();result.scrollTop=y;if(x&&$('.rxTable'))$('.rxTable').scrollLeft=x}
      if(directory?.chart)renderSheet();
    };
    script.onerror=()=>{loadingAlignment=false;toast('对齐图加载失败，仍可查看原结构')};
    document.head.append(script);
  }
  // Fragment URLs also work in a GitHub Pages subdirectory and a downloaded ZIP.
  function address(){
    if(!desk.hidden)return '#/workbench';
    const args=new URLSearchParams();
    let path=urls.get(current);
    if(directory){
      const n=dirNode();
      if(directory.series)path='families';
      else if(n.topic)path='disease/'+enc(n.topic.id);
      else if(n===rxRoot)path='drugs';
      else if(n===dxRoot)path='diseases';
      else path='class/'+n.path.slice(1).map(i=>enc(directories[i].title)).join('/')+'?root='+dirRoot().kind;
      if(directory.chart)args.set('chart','1');
    }else if(rxPick.on||comparison.enabled&&comparison.keys.length>=2){
      const keys=rxPick.on?rxPick.keys:comparison.keys;
      path='compare/'+(rxPick.on?'drugs/':'amino-acids/')+keys.map(slug).join(',');
    }else{
      const view=result.querySelector('.pocketScene');
      if(view?.captureComplex&&view.model){
        const s=view.captureComplex();
        path='complex/'+view.model.pid;
        args.set('drug',slug(current));
        if(!s.full)args.set('pocket','1');
        if(s.mode!==3)args.set('mode',s.mode);
        if(!s.labels)args.set('hideLabels','1');
        if(s.filter!=='all')args.set('filter',s.filter);
        if(s.chain)args.set('chain',s.chain);
        if(s.pair>=0)args.set('pair',s.pair);
      }else if(records[current].kind==='drug'){
        const f=browsing.drug;
        if(f.target&&byTarget.has(f.target)){
          path='target/'+enc(f.target);args.set('drug',slug(current));
        }else if(f.q&&/^(mw|clogp|logp|tpsa|hbd|hba)\s*[=<>]/i.test(f.q)){
          path='properties';args.set('q',f.q);args.set('drug',slug(current));
        }
      }
    }
    return '#/'+path+(args.size?(path.includes('?')?'&':'?')+args:'');
  }
  function restorePath(hash){
    const [path,query]=hash.replace(/^#\/?/,'').split('?'),args=new URLSearchParams(query);
    const parts=path.split('/'),[kind,name]=parts;
    if(!path){
      // Start on the standard amino-acid table without recording a lookup.
      layout='codes';
      if(lastURL)openItem('H');
      visibleKey=current;
      return true;
    }
    if(path==='workbench'){showDesk();return true}
    if(ids.has(path)){openItem(ids.get(path));return true}
    if(kind==='complex'){
      const k=drugKey(args.get('drug'))||groups.drug.find(k=>chemistry.pockets[k]?.models.some(m=>m.pid===name));
      return openComplex(k,name,args);
    }
    if(kind==='target')return openTarget(decodeURIComponent(name),drugKey(args.get('drug')));
    if(kind==='properties'){
      const q=args.get('q')||'';
      if(/^(mw|clogp|logp|tpsa|hbd|hba)\s*[=<>]=?\s*-?\d+(\.\d+)?$/i.test(q))return openList(q,drugKey(args.get('drug')));
    }
    if(kind==='disease'&&own(topicNodes,decodeURIComponent(name))){openDisease(decodeURIComponent(name));return true}
    if(kind==='compare'&&['drugs','amino-acids'].includes(name)){
      const keys=unique((parts[2]||'').split(',').map(s=>ids.get((name==='drugs'?'drug/':'amino-acid/')+s)));
      return keys.every(valid)&&compareKeys(keys);
    }
    if(['drugs','diseases','families','class'].includes(kind)){
      let n=kind==='diseases'||args.get('root')==='disease'?dxRoot:rxRoot;
      if(kind==='class')for(const part of parts.slice(1)){
        n=n.children.find(node=>node.title===decodeURIComponent(part));
        if(!n)return false;
      }
      enter();openDirectory(n,false,{series:kind==='families',chart:args.has('chart')&&n.kind==='family'});return true;
    }
    return false;
  }
  function navigate(){
    if(!active||location.hash===lastURL&&lastURL)return;
    inRoute=true;
    for(const d of all('dialog[open]'))d.close();
    let ok=false;
    const previous=snapshots.get(history.state?.entry);
    try{
      if(previous&&previous.url===location.hash){
        enter();trail.length=0;trail.push(structuredClone(previous.view));backtrack();ok=true;
      }else ok=restorePath(location.hash);
    }catch(error){console.warn('页面链接无法解析',error)}
    if(!ok){showDesk();toast('未收录此链接对应的条目，已回到工作台')}
    trail.length=0;
    $('#goBack').hidden=!directory||!dirNode().parent;
    if(directory?.series)$('#goBack').hidden=false;
    sync();inRoute=false;
  }
  function sync(){
    scheduled=false;
    if(!active)return;
    const homePage=!desk.hidden;
    fromDesk=false;
    const aa=!homePage&&!directory&&!rxPick.on&&!comparison.enabled&&records[current].kind==='aa';
    $('#aaMark').hidden=!aa;$('#aaMark').setAttribute('aria-pressed',String(saved.has(current)));
    $('#aaMark span').textContent=saved.has(current)?'已收藏':'收藏';
    $('#webExport').hidden=homePage||!window.onlineExport?.available();
    $('#webCount').textContent=trayKeys.size;
    const url=address(),main=url.split('?')[0];
    const direct=!homePage&&!directory&&!rxPick.on&&!comparison.enabled&&!result.hidden;
    const preview=typing&&document.activeElement===finder&&!!finder.value;
    if(direct&&!preview&&visibleKey!==current){
      visibleKey=current;visits=unique([current,...visits]).slice(0,40);
      if(records[current].kind==='drug')visitDrug(current);
    }
    if(!direct)visibleKey='';
    const title=homePage?'分子速查':directory?dirNode().title:rxPick.on?'药物对比':comparison.enabled?'氨基酸对比':records[current].cn;
    if(inRoute||!preview&&lastURL!==url){
      const previous=history.state?.aidd||0;
      const push=!inRoute&&!!lastURL&&main!==lastMain;
      const entry=!push&&history.state?.entry||Date.now().toString(36)+'-'+(++sequence);
      history[push?'pushState':'replaceState']({aidd:previous+Number(push),entry},'',url);
      lastURL=location.hash;lastMain=main;
      document.title=title+' · AIDD 手册';
    }
    if(rxPick.on||trayKeys.size||directory?.series||directory?.chart)ensureAligned();
    storePrefs();
  }
  function queue(){
    if(!scheduled&&active){scheduled=true;requestAnimationFrame(sync)}
  }
  function share(){
    sync();
    if(location.protocol==='file:'){
      panel('分享条目','<p>当前为本地预览。下面的相对地址适用于同一份网站文件，部署后将自动使用完整网址。</p><input id="shareField" aria-label="相对地址" readonly><div class="web-buttons">'+button('copyShare','复制相对地址',true)+'</div>');
      $('#shareField').value='app/index.html'+lastURL;$('#shareField').select();
    }else copy(location.href,'已复制当前页面链接');
  }
  function useTheme(id){
    theme=id;document.documentElement.dataset.theme=id;
    for(const el of all('mol-ball-view'))el.refresh?.();
    closePanel();storePrefs();
  }
  function showTheme(){
    panel('主题','<div class="web-chips">'+Object.entries(palettes).map(([k,[label,c]])=>'<button data-web-theme="'+k+'" aria-pressed="'+(theme===k)+'"><i style="background:'+c+'"></i>'+label+'</button>').join('')+'</div>');
  }
  function dispatch(cmd){
    switch(cmd){
      case 'desk':showDesk();break;
      case 'back':if(history.state?.aidd)history.back();else showDesk();break;
      case 'drug':case 'disease':case 'aa':case 'group':enter();openTab(cmd);break;
      case 'names':enter();openDirectory(rxRoot,false);showDrugLookup('all');break;
      case 'series':enter();openDirectory(rxRoot,false,{series:true});break;
      case 'pdb':openComplex(drugKey('imatinib'),'2HYY');break;
      case 'exampleCompare':compareKeys(['imatinib','dasatinib','nilotinib','ponatinib'].map(drugKey).filter(valid));break;
      case 'targets':window.onlineFinder.openTargets();break;
      case 'find':window.onlineFinder.open();break;
      case 'structure':{
        const k=desk.hidden&&!directory&&!rxPick.on&&records[current].kind==='drug'?current:null;
        if(k)window.structureSearch.open(records[k].smiles,'similarity');else window.structureSearch.open();
        break;
      }
      case 'mark':
        if(saved.has(current))saved.delete(current);else saved.add(current);
        toast(saved.has(current)?'已添加到我的收藏':'已取消收藏');break;
      case 'history':case 'favorites':case 'compare':library(cmd);break;
      case 'start':startCompare();break;
      case 'clearCompare':trayKeys.clear();syncTray();library('compare');break;
      case 'clearHistory':panel('清空浏览记录','<p>将清除本浏览器的查阅记录和药物历史，保留收藏与对比清单。</p><div class="web-buttons">'+button('history','取消')+button('confirmClear','确认清空',true)+'</div>');break;
      case 'confirmClear':visits=[];recentDrugs=[];homeLists();closePanel();break;
      case 'share':share();break;
      case 'copyShare':copy($('#shareField').value);break;
      case 'theme':showTheme();break;
      case 'export':window.onlineExport?.open();break;
      case 'close':closePanel();break;
    }
  }
  function remove(kind,k){
    if(kind==='compare'){trayKeys.delete(k);syncTray()}
    if(kind==='history'){visits=visits.filter(id=>id!==k);recentDrugs=recentDrugs.filter(id=>id!==k)}
    if(kind==='favorites')saved.delete(k);
    homeLists();library(kind);
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b){
      if(e.target===modal){
        const r=modal.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();
      }
      return;
    }
    typing=false;
    const ds=b.dataset;
    if(ds.web)dispatch(ds.web);
    if(ds.webKey)openItem(ds.webKey);
    if(ds.webTheme)useTheme(ds.webTheme);
    if(ds.webRemove)remove(ds.webRemove,ds.id);
    if(ds.webQuery)window.onlineFinder.open(ds.webQuery);
    queue();
  });
  finder.addEventListener('input',()=>{typing=true});
  finder.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){typing=false;queue()}});
  for(const type of ['input','change','pocketupdate'])document.addEventListener(type,queue,true);
  document.addEventListener('keydown',e=>{
    if(e.isComposing||$('dialog[open]'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'||e.key==='/'&&!e.target.closest('input,textarea,select')){
      e.preventDefault();e.stopImmediatePropagation();closeDrugLookup();window.onlineFinder.open();
    }else if(e.key==='Escape'&&desk.hidden&&!document.fullscreenElement){
      if(window.onlineReader?.closeExpanded()||aiddHandbook.collapseFigure()){e.stopImmediatePropagation();e.preventDefault();queue()}
    }
  },true);
  window.addEventListener('hashchange',navigate);window.addEventListener('popstate',navigate);
  window.addEventListener('pagehide',storePrefs);
  window.onlineApp={openItem,openComplex,openDisease,openTarget,openList,addCompare,startCompare,panel,closePanel,toast,copy,receive,rememberView,returnToList,forgetDrug};
  if(/Mac|iPhone|iPad/.test(navigator.platform))for(const k of all('.keytip'))k.textContent='⌘ K';
  useTheme(theme);
  const prefs=stored.prefs||{};
  aiddHandbook.restore({...prefs,current:'H',layout:'codes',directory:'',dim:2});
  for(const k of validList(prefs.saved))saved.add(k);
  for(const k of validList(stored.compare))if(records[k].kind==='drug')trayKeys.add(k);
  aiddHandbook.display(true);
  modules();body.classList.remove('web-startup');
  active=true;navigate();
  if(!canSave)toast('本地存储不可用，收藏与历史仅在本次打开时保留');
})();

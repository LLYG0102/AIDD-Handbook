'use strict';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const topicById=Object.fromEntries(diseaseList.map(d=>[d.id,d]));
const profile={}, briefs={}, byFamily=new Map(), byTarget=new Map();
const dailyMedQuery='https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=';
const countIn=(map,k)=>map.set(k,(map.get(k)||0)+1);
const rxUI={layout:'sections',section:'概览',compare:'cards',changes:false,align:true};
const rxPick={on:false,keys:[],wide:false,batch:'',mode:'cards'};
function resetRxPick(){
  rxPick.on=false;rxPick.keys=[];rxPick.wide=false;rxPick.batch='';
  document.body.classList.remove('rxWide');
}
function initRx(r){
  const k=r.key,name=r.en.trim(),p=profile[k]=drugProfile(r);
  // A profile may refer to a parent ingredient. Use the displayed compound for
  // label searches and only attach a study card under its exact English name.
  briefs[k]=clinicalData[name.toLowerCase()];
  p.labelSearch=dailyMedQuery+encodeURIComponent(name);
  const search=p.sources.find(s=>s.url.startsWith(dailyMedQuery));
  if(search)search.url=p.labelSearch;
  countIn(byFamily,r.family);
  for(const t of p.targets)countIn(byTarget,t);

  if(k==='rx9852981'){
    p.mechanism='图示为含磷酸基的前药，转化为头孢洛林后发挥抗菌作用。'+p.mechanism;
  }
  return [...p.targets,...p.diseases.map(id=>topicById[id]?.name),p.generation,...p.spectrum,
    briefs[k]?.metabolism,briefs[k]?.product].filter(Boolean);
}
function rxFilters(){
  return {route:'drug',family:'',disease:'',target:'',generation:'',spectrum:[],order:false,advanced:false,withPocket:false,scope:null};
}
function rxMatches(k,f){
  const r=records[k],p=profile[k];
  return (!f.scope||f.scope.includes(k))&&(!f.family||r.family===f.family)&&(!f.disease||p.diseases.includes(f.disease))
    &&(!f.target||p.targets.includes(f.target))&&(!f.generation||p.generation===f.generation)
    &&(!f.spectrum.length||f.spectrum.every(tag=>p.spectrum.includes(tag)))
    &&(!f.withPocket||chemistry.pockets[k]?.models.length);
}
function rxHasFilter(f){
  return !!(f.scope||f.family||f.disease||f.target||f.generation||f.spectrum.length||f.withPocket||f.order);
}
function genOrder(k){return '一二三四五六七八九'.indexOf(profile[k].generation?.replace(/[第代]/g,'')||'无')+1||99}
function pressed(el,val){el.setAttribute('aria-pressed',String(!!val))}
const sorter=(a,b)=>a.localeCompare(b,'zh-Hans-CN');
const rxKeys=()=>groups.drug;
function updateRxControls(f){
  const {route,advanced}=f;
  selectButtons('route',route);
  const familyKeys=rxKeys().filter(k=>!f.category||records[k].category===f.category);
  const available=new Set(familyKeys.map(k=>records[k].family));
  const names=[...available].sort(sorter);
  configureSelect($('#rxFamily'),names.map(n=>[n,n]),'全部家族',f.family);
  $('#rxFacet').hidden=route==='drug';
  $('#motif').hidden=route!=='structure';
  $('#target').hidden=route!=='target';
  if(route==='target')configureSelect($('#target'),[...byTarget].sort(([a],[b])=>sorter(a,b)).map(([v,n])=>[v,esc(v)+' · '+n]),'全部靶点',f.target);
  const more=$('#moreFilters');
  more.setAttribute('aria-expanded',String(advanced));
  pressed(more,advanced||f.withPocket||f.spectrum.length||f.order||f.generation);
  $('#rxAdvanced').hidden=!advanced;
  if(!advanced)return;
  const candidates=familyKeys.filter(k=>(!f.family||records[k].family===f.family)&&(!f.disease||profile[k].diseases.includes(f.disease))&&(!f.target||profile[k].targets.includes(f.target)));
  const gens=[...new Set(candidates.slice().sort((a,b)=>genOrder(a)-genOrder(b)).map(k=>profile[k].generation).filter(Boolean))];
  const tags=[...new Set(candidates.flatMap(k=>profile[k].spectrum))];
  const gen=$('#generation');
  const scoped=f.category||f.disease||f.target||f.family;
  if(!scoped){gens.length=0;tags.length=0}
  configureSelect(gen,gens.map(g=>[g,g]),'全部代际',f.generation);
  gen.hidden=$('#rxOrder').hidden=!gens.length&&!f.generation;
  pressed($('#rxOrder'),f.order);pressed($('#hasPocket'),f.withPocket);
  $('#spectrum').hidden=!tags.length&&!f.spectrum.length;
  $('#spectrum').innerHTML=[...new Set([...tags,...f.spectrum])].map(t=>'<button data-spectrum="'+esc(t)+'" aria-pressed="'+f.spectrum.includes(t)+'">'+esc(t)+'</button>').join('')+
    '<small>抗菌谱仅指部分敏感菌，不能替代药敏结果。</small>';
}
function bindRx(){
  for(const id of ['rxFamily','target','generation']){
    $('#'+id).addEventListener('change',e=>{
      const f=browsing.drug;
      if(id!=='generation'){f.generation='';f.spectrum=[];f.order=false}
      f[id==='rxFamily'?'family':id]=e.target.value;

      refilter('drug');
    });
  }
}
function routeRx(route,value='',fromDetail=false){
  const f=browsing.drug;
  if(route==='disease'){openDirectory(topicNodes[value]);return}
  if(route==='drug'&&value&&fromDetail){openDirectory(familyNode[current]);return}
  if(fromDetail){
    rememberVisit();
    Object.assign(f,blankFilters());finder.value='';
  }
  f.route=route;f.motif='';f.disease='';f.target='';
  f.generation='';f.spectrum=[];f.order=false;

  if(route==='target')f.target=value;
  if(route==='structure')f.motif=value;
  refilter('drug');
}
function rxAction(ds){
  const f=browsing.drug;

  if(ds.route){routeRx(ds.route);return}
  if(ds.facet){routeRx(ds.facet,ds.value,true);return}
  if(ds.spectrum){
    const t=ds.spectrum;
    if(f.spectrum.includes(t))f.spectrum=f.spectrum.filter(s=>s!==t);
    else f.spectrum.push(t);
    refilter('drug');return;
  }
  const op=ds.rx;
  if(op==='filters'){
    f.advanced=!f.advanced;updateRxControls(f);return;
  }
  if(['order','withPocket'].includes(op)){
    f[op]=!f[op];refilter('drug');
    if(op==='order'&&f.order)list.scrollTop=0;
    return
  }
  if(ds.rxPick||op==='toggle'){rxCompareAction(ds.rxPick||'toggle',ds.value);return}
  if(ds.rxSection||ds.pocket!==undefined)visitDrug(current);
  if(ds.rxSection){rxUI.section=ds.rxSection;rxUI.layout='sections'}
  if(op==='layout')rxUI.layout=rxUI.layout==='long'?'sections':'long';
  if(ds.pocket!==undefined){openPocket(+ds.pocket);remember();return}

  if(ds.pdbPage!==undefined){
    const ids=chemistry.pockets[current]?.hits[ds.pdbPage]||[];
    const node=$('#pdbEntries');
    node.innerHTML=ids.map(pid=>ref('https://www.rcsb.org/structure/'+pid,pid)).join(' ');
    node.hidden=!node.hidden&&node.dataset.lig===ds.pdbPage;node.dataset.lig=ds.pdbPage;
    return;
  }
  expandFigure(false);detail();remember();result.scrollTop=0;
}
function facetLink(key,value,title=value){
  return '<button class="facetLink" data-facet="'+key+'" data-value="'+esc(value)+'">'+esc(title)+'</button>';
}

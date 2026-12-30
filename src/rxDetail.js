'use strict';
const rxSections=['概览','药代','临床','结构'];
function rxField(name,text){
  return text&&text!=='—'?'<div><dt>'+name+'</dt><dd>'+esc(text)+'</dd></div>':'';
}
function rxFields(rows){return '<dl class="rxFields">'+rows.map(x=>rxField(...x)).join('')+'</dl>'}
const labelNotice='仅适用于所列美国制剂。中文摘要未经专业审校，仅供学习，不用于用药决策。';
const dataCredit='<p class="muted">结构来源为 wwPDB CCD 或 ChEBI 258。PubChem、DailyMed 为外部检索链接。离线内容可能过时或有误，美国国家医学图书馆（NLM）未为本项目背书。</p>';
function structureLink(r){
  const [source,id]=r.source.split(':');
  const address=source==='CCD'?'https://www.rcsb.org/ligand/'+id:'https://www.ebi.ac.uk/chebi/CHEBI:'+id;
  return ref(address,(source==='CCD'?'wwPDB CCD ':'ChEBI ')+id+' ↗')+
    (r.sourceStatus==='SUBMITTED'?'<small>来源状态为已提交，待核对</small>':'');
}
function labelLink(k){
  const card=briefs[k];
  return card?ref(esc(card.url),'制剂说明书 ↗'):ref(esc(profile[k].labelSearch),'DailyMed 检索 ↗');
}
function labelSource(k){
  const card=briefs[k];
  const title=card?'说明书示例 · '+card.product:'按英文成分检索 · '+records[k].en;
  const note=card?'原文生效日期 '+card.date+'。'+labelNotice:'请在美国药品标签中核对成分、剂型和给药途径。';
  return '<div class="labelSource"><div>'+esc(title)+'</div>'+
    '<div class="labelTitle">'+esc(note)+'</div>'+
    '<div>'+labelLink(k)+
    (card?.doseUrl?'　'+ref(esc(card.doseUrl),'用法用量原文 ↗'):'')+'</div></div>';
}
function evidence(p){
  const sources=p.sources||[];
  return sources.length?refBlock('分类与机制参考',sources.map(s=>ref(esc(s.url),esc(s.title)+' ↗')).join('<br>')):'';
}
function pdbLinks(r){
  const c=chemistry.pockets[r.key];
  if(!c)return '<div class="muted">当前本地索引未收录精确匹配的实验复合物。</div>';
  const items=Object.entries(c.hits).map(([lig,ids])=>
    '<div class="pdbRow">'+ref('https://www.rcsb.org/ligand/'+lig,'配体 '+lig+' ↗')+
    '<button data-pdb-page="'+lig+'">查看 '+ids.length+' 条 PDB 记录</button></div>').join('');
  return '<section class="pdbBox"><h3>实验结构</h3>'+items+'<div id="pdbEntries" hidden></div>'+
    '<div class="muted">按完整 InChIKey 匹配配体。结合蛋白可能与药理靶点不同。</div></section>';
}
function rxDetail(r,heading,graphic,links,chemical){
  const k=r.key,p=profile[k],c=briefs[k],complex=chemistry.pockets[k];
  const long=rxUI.layout==='long';
  const presentation='<button data-rx="layout" id="layoutSwitcher" title="切换长页或分栏" aria-label="切换详情布局">'+(long?'分栏':'长页')+'</button>';
  const bar='<div class="rxSections">'+(long?'<strong>完整资料</strong>':'<div class="tabs">'+rxSections.map(t=>'<button data-rx-section="'+t+'" aria-pressed="'+(t===rxUI.section)+'">'+t+'</button>').join('')+'</div>')+presentation+'</div>';
  const hasPocket=complex?.models.length;
  const pocketIndex=Math.max(0,complex?.models.findIndex(m=>m.pid===finder.value.trim().toUpperCase())??0);
  const pocketButton=hasPocket?'<button class="pocketToggle" data-pocket="'+pocketIndex+'" aria-pressed="false" title="查看实验结构中的完整蛋白、配体和结合口袋">复合物</button>':'';
  const stats=chemistry.info[k];
  const common='<div class="rxQuick"><span>MW <b>'+stats[1]+'</b></span><span>cLogP <b>'+stats[2]+'</b></span><span>TPSA <b>'+stats[3]+'</b></span></div>';
  const topics=p.diseases.map(id=>facetLink('disease',id,topicById[id].name)).join('');
  const targets=p.targets.map(t=>facetLink('target',t)).join('');
  const about=(targets?'<div class="tagLine"><strong>靶点</strong>'+targets+'</div>':'')+
    (p.mechanism?'<p class="rxText">'+esc(p.mechanism)+'</p>':'')+
    (topics?'<div class="tagLine"><strong>相关疾病</strong>'+topics+'</div><div class="muted">疾病关联仅作学习索引，适应证请核对具体制剂。</div>':'')+
    rxFields([['代际',p.generation],['抗菌谱索引',p.spectrum.join('、')]])+
    (p.spectrum.length?'<div class="muted">仅部分敏感菌。体外活性不等于临床适应证。</div>':'')+
    '<div class="tagLine">'+facetLink('drug',r.family,'同类 · '+familyNode[k].keys.length+' 种 ›')+
    (complex&&!hasPocket?ref('https://www.rcsb.org/ligand/'+Object.keys(complex.hits)[0],'PDB 配体 ↗'):'')+
    structureLink(r)+ref('https://pubchem.ncbi.nlm.nih.gov/compound/'+r.cid,'PubChem ↗')+'</div>'+
    evidence(p);
  const overview=common+about+(c?labelSource(k)+rxFields([['适应证摘录',c.uses],['主要代谢',c.metabolism],['半衰期',c.halfLife]]):'');
  const pkRows=c?rxFields([['代谢',c.metabolism],['消除半衰期',c.halfLife],['排泄',c.excretion],['生物利用度',c.availability],['蛋白结合',c.binding],['达峰时间',c.tmax]]):'';
  const pk=pkRows.includes('<dt>')?pkRows:'<p class="rxText">在具体制剂的说明书中查找 Clinical Pharmacology → Pharmacokinetics，核对代谢途径、消除半衰期及研究人群。</p>';
  const clinical=(c?rxFields([['适应证摘录',c.uses],['给药途径',c.route]])+
    (c.dose?refBlock('用法用量摘录（未经审校）','请先核对原文、适应证和适用人群。<br>'+esc(c.dose)):'')+
    (c.effects?.length?'<h3>不良反应举例</h3><div class="effectTags">'+c.effects.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'')+
    (c.warnings?'<div class="riskNote"><b>重要提醒</b>　'+esc(c.warnings)+'</div>':''):
    '<p class="rxText">请查阅美国制剂说明书原文。适应证见 Indications and Usage，用法用量见 Dosage and Administration，不良反应见 Adverse Reactions。</p>')+
    '<div class="muted">请核对地区、剂型、适应证、人群和最新原文。</div>';
  const sections=[overview,pk,clinical,pdbLinks(r)+chemical];
  const content=rxSections.map((title,i)=>{
    const source=i===1||i===2;
    return '<section class="rxSection" '+(!long&&title!==rxUI.section?'hidden':'')+'>'+
      (long?'<h3 class="sectionTitle">'+title+'</h3>':'')+
      (source?labelSource(k):'')+sections[i]+(!long||i===0?dataCredit:'')+'</section>';
  }).join('');
  const read=!long&&['临床','药代'].includes(rxUI.section);
  const buttons=familyActions(familyNode[k]);
  const shortcuts='<div class="detailShortcuts">'+cartButton(k)+'<span>对比</span>'+buttons+'</div>';
  return heading.replace('<button id="expandFigure"',pocketButton+'<button id="expandFigure"')+bar+shortcuts+
    '<div class="rxMolecule"'+(read?' hidden':'')+'>'+graphic+links+'</div>'+content;
}
function openPocket(i){
  const box=$('.plate .structure'),models=chemistry.pockets[current]?.models,model=models?.[i];
  if(!model||!box)return;
  if(box.dataset.view==='pocket:'+i){expandFigure(false);renderMolecule();return}
  $('.rxMolecule').hidden=false;
  box.dataset.view='pocket:'+i;
  box.setAttribute('role','group');
  drawBallModel(box,model);
  selectButtons('dim','pocket');
  $('.pocketToggle').dataset.pocket=String(i);
  pressed($('.pocketToggle'),true);
  const caption=$('.plate .caption');
  caption.innerHTML=esc(model.pid+' · '+model.lig+' · '+model.res+' Å')+'<small>左键旋转 · 右键平移 · 滚轮缩放 · 双击复位</small>';
  result.querySelector('.pocketInfo')?.remove();
  const modelsNav=models.map((m,j)=>'<button data-pocket="'+j+'" aria-pressed="'+(j===i)+'"'+(j===i?' disabled':'')+'>'+esc(m.pid)+'</button>').join('');
  const residues=model.residues.map(([name,chain,key,d],j)=>{
    const link=key?' data-site-number="'+esc(name.slice(3))+'" data-jump="'+esc(key)+'"':'';
    const title=(key?'查看氨基酸 · ':'锌离子 · ')+'最近重原子距离 '+d.toFixed(2)+' Å';
    return '<button data-contact="'+j+'"'+link+' title="'+title+'">'+esc(name)+'<small>'+esc(chain)+
      '</small><span class="pocketDistance">'+d.toFixed(1)+' Å</span></button>';
  }).join('');
  const info=document.createElement('section');info.className='pocketInfo';
  const method=({'X-RAY DIFFRACTION':'X 射线衍射','NEUTRON DIFFRACTION':'中子衍射'})[model.method]||model.method;
  info.innerHTML='<div class="pdbRow">'+modelsNav+ref('https://www.rcsb.org/structure/'+model.pid,'RCSB ↗')+'</div>'+
    '<div class="pocketMeta"><b>配体 '+esc(model.lig)+'</b><span>'+esc(model.chain+model.num)+' · '+esc(method)+' · '+esc(model.res)+' Å</span></div>'+
    '<details><summary>'+esc(model.organisms||'PDB')+' · 结构详情</summary><p>'+esc(model.title)+'</p>'+
    '<p>全景展示首个实验模型内已解析的蛋白链，断点留空。配体优先显示。口袋只收录所选配体周围 4.2 Å 内的常规氨基酸与锌。表面为局部范德华球面示意。</p></details>'+
    '<div class="chainSummary"></div>'+
    '<div class="neighborTitle"><strong class="contactSummary"></strong><span>点选定位原子对</span></div>'+
    '<div class="typeFilters" role="group" aria-label="筛选相互作用"></div>'+
    '<div class="pairs"></div>'+
    '<details class="pairNotes"><summary>如何判断相互作用</summary><p>候选氢键按 N/O 供受体、2.3–3.5 Å 和两端相邻重原子夹角至少 90° 筛选。疏水接触为仅连接碳或氢的碳对，距离 3.2–4.0 Å。锌近邻按 N/O/S 与 Zn 相距 1.7–2.8 Å 筛选。</p>'+
    '<p>列出配体原子、邻近原子及距离。每个残基每类只取最近的合格原子对。氢位置、质子化状态及水桥未建模。候选不代表实验确认的键型或结合强度。</p></details>'+
    '<details class="allNeighbors"><summary>全部近邻 · '+model.residues.length+'　查氨基酸</summary>'+
    '<div class="residueContacts">'+residues+'</div>'+
    '<p class="pocketHint">最近重原子距离。进入局部口袋后悬停定位，点残基查氨基酸。</p></details>';
  $('.plate').after(info);
  expandFigure(true);
  result.scrollTop=0;
  const view=box.firstElementChild;
  const rows=[...info.querySelectorAll('[data-contact]')];
  view.addEventListener('pocketupdate',({detail:{selected,mode,focus}})=>{
    rows.forEach((b,j)=>{
      b.classList.toggle('inView',mode===1||focus.includes(j)||j===selected);
      b.classList.toggle('nearby',j===selected);
    });
  });
  view.mountContacts(info);
  info.querySelector('.allNeighbors').addEventListener('toggle',e=>{
    if(e.currentTarget.dataset.restore){delete e.currentTarget.dataset.restore;return}
    if(e.currentTarget.open)view.selectRange(false,0);
  });
  for(const b of rows){
    for(const event of ['pointerenter','focus'])b.addEventListener(event,()=>view.highlight(+b.dataset.contact));
    for(const event of ['pointerleave','blur'])b.addEventListener(event,()=>view.highlight(-1));
  }
}

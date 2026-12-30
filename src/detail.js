'use strict';
const pkaFmt=r=>r.pka===null?'—':r.pka.toFixed(r.key==='R'?1:2);
const kdFmt=r=>r.kd===null?'—':(r.kd>0?'+':'')+r.kd.toFixed(1).replace('-','−');
const related=r=>'<div class="links">'+r.related.split(' ').filter(k=>!chemistry.groupsByResidue[r.key]?.includes(k)).map(k=>'<button type="button" data-jump="'+k+'">'+(records[k].kind==='aa'?records[k].tri+' · '+records[k].cn:records[k].cn)+'</button>').join('')+'</div>';
const ref=(url,txt)=>'<a rel="noopener noreferrer" target="_blank" href="'+url+'">'+txt+'</a>';
const refBlock=(title,txt)=>'<details class="refs"><summary>'+title+'</summary><div>'+txt+'</div></details>';
const toPMC=(id,label)=>ref('https://pmc.ncbi.nlm.nih.gov/articles/PMC'+id+'/',label);
const azmref=toPMC('6154725','中子晶体学综述')+' · '+toPMC('4066895','锌配位');
function phControls(label){
  return '<output>pH '+ph.toFixed(1)+'</output>'+
    '<input type="range" min="2" max="12" step="0.1" value="'+ph+'" aria-label="'+label+'">'+
    '<button type="button" data-ph-lock aria-label="锁定 pH">'+
    '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">'+
    '<path class="shackle"/><rect x="3.5" y="8.7" width="13" height="9.3" rx="2.3"/><path d="M10 12.2v2.4"/></svg>'+
    '<span></span></button>';
}
function detail(){
if(directory)return;
if(rxPick.on){renderRxCompare();return}
if(comparison.enabled){renderComparison();return}
const r=records[current],k=r.key;
const h='<div class="dtitle">'+(r.tri&&!r.nonstandard?'<span class="letter" data-type="'+r.type+'">'+k+'</span>':'')+'<div><h2>'+r.cn+(r.tri?'<span>'+r.tri+number+'</span>':'')+'</h2><div class="muted">'+r.en+(r.feature?' · '+r.feature:'')+(r.lig?' · '+r.lig:'')+'</div></div></div>';
const pic=(name,style='')=>'<div class="structure '+style+'" role="img" aria-label="'+r.cn+'结构示意"></div>';
if(r.nonstandard){
const free=chemistry.free[k],parent=records[r.parent];
const formula=free.formula.replace(/[0-9]+/g,d=>'<sub>'+d+'</sub>');
result.innerHTML=h+pic(k)+
  '<div class="stats extra-stats"><div><span>游离分子式</span><b>'+formula+'</b></div><div><span>M (g/mol)</span><b>'+free.mass+'</b></div><div><span>构型</span><b>'+r.stereo+'</b></div></div>'+
  '<div class="links"><button data-compare="parent" data-item="'+k+'">与 '+parent.tri+' 对比</button>'+
  '<button data-jump="'+r.parent+'">'+parent.tri+' · '+parent.cn+'</button></div>'+
  '<div class="note">未收录同一口径的侧链 pKa 和 KD 疏水性指数。</div>'+
  '<div class="muted">'+ref('https://pubchem.ncbi.nlm.nih.gov/compound/'+r.cid,'PubChem CID '+r.cid)+' · 游离形式数据由 RDKit 计算</div>';
}else if(r.kind==='aa'){
const sign=r.type==='base'?'正':'负';
const row='<div class="stats"><div><span>侧链 pKa</span><b>'+pkaFmt(r)+'</b></div><div><span>疏水性 KD</span><b>'+kdFmt(r)+'</b></div>'+(r.pka?'<div><span>带'+sign+'电比例</span><b class="fraction"></b></div>':'')+'</div>';
const charge='<div class="valuebar" role="group" aria-label="溶液 pH">'+phControls('溶液 pH')+'</div><div class="note formstate"></div><div class="muted">按模型侧链估算，具体位点的 pKa 可能不同。</div>';
const source=(k==='R'?toPMC('4420524','Fitch 等（2015）')+' 测得胍基参考值 13.8，其他表可能使用不同数值。':toPMC('2242523','Thurlkill 等（2006）')+' 的封端五肽数据，25 °C、0.1 M KCl。')+' 带电比例按单一位点酸碱平衡估算。主链两端的星号表示肽链连接处，横线表示此表未收录。'+ref('https://web.expasy.org/protscale/pscale/Hphob.Doolittle.html','Kyte–Doolittle 指数')+' 越大越疏水。';
result.innerHTML=h+pic(k)+row+(r.pka?charge:'<div class="note">'+classes[r.type]+' · '+r.feature+'</div><div class="muted">常用七种可电离侧链表未列出该项。</div>')+related(r)+refBlock('数据来源与说明',source);

 }else{
  const plate='<div class="plate"><button class="close-figure" data-browse="expand" aria-label="收起大图">×</button>'+pic(k,r.kind==='drug'?'drug':'guide')+'</div>';
  result.innerHTML=referenceDetail(r,plate);
  expandFigure(inspecting);
}
renderMolecule();
if(r.kind==='drug')syncTray();
}

function siteRank(g){
  return g==='alkane'?3:g==='phenyl'?2:g==='amd'?1:0;
}
function motifLink(g){
  const active=records[current].kind==='drug'&&browsing.drug.motif===g;
  return '<button class="motif'+(active?' active':'')+'" data-jump="'+g+'" data-mark="'+g+'">'+records[g].cn+'</button>';
}
function linkedEntries(keys){
  return '<div class="links">'+keys.map(k=>'<button data-jump="'+k+'">'+(records[k].tri||records[k].cn)+'</button>').join('')+'</div>';
}
function referenceDetail(r,graphic){
  const k=r.key,guide=r.kind==='group';
  const heading='<div class="dtitle book-title"><div><div class="eyebrow">'+(guide?'药化手册　/　'+r.className:r.category+'　/　'+r.family)+
    '</div><h2>'+r.cn+'</h2><div class="muted">'+r.en+(r.lig?' · '+r.lig:'')+'</div></div><button id="expandFigure" data-browse="expand" aria-pressed="false">放大图</button>'+starButton(k)+'</div>';
  if(guide){
    const i=alt?1:0;
    const variants=r.models?'<div class="tabs twin" role="group" aria-label="比较结构">'+r.models.map((v,j)=>'<button type="button" data-form="'+j+'" aria-pressed="'+(i===j)+'">'+v+'</button>').join('')+'</div>':'';
    const drugs=examplesFor(k);
    const shortList=drugs.slice(0,3).map(d=>'<button data-examples="'+k+'" data-item="'+d+'">'+records[d].cn+'</button>').join('');
    const aa=[...groups.aa,...groups.extra].filter(a=>chemistry.groupsByResidue[a].includes(k));
    const aaLinks=k==='amd'?'<div class="muted">肽链主链含酰胺键。Asn 和 Gln 的侧链也含酰胺基。</div>'+linkedEntries(['N','Q']):
      !aa.length?'':aa.length>8?'<details class="refs"><summary>相关氨基酸 · '+aa.length+'</summary>'+linkedEntries(aa)+'</details>':'<h3>相关氨基酸</h3>'+linkedEntries(aa);
    const guidance=r.texts?r.texts[i]:r.text;
    const cue=i?({coo:'羧酸根 · 两个 C–O 键等价',amn:'质子化的叔胺 · R₃NH⁺',amd:'氮上无氢的酰胺',imi:'咪唑鎓 · 两个环氮都带氢',pyr:'吡啶鎓 · 环氮带正电',sul:'去质子化的磺酰胺'})[k]:r.feature;
    const src=ref(r.source,'参考资料 ↗')+(k==='sul'?' · '+azmref:'');
    return heading+variants+graphic+
      '<section class="cue"><strong>'+cue+'</strong><p>'+guidance+'</p></section>'+
      '<div class="neighbors"><h3>药物实例</h3><button data-examples="'+k+'">查看全部 '+drugs.length+' 种 ›</button></div><div class="links">'+shortList+'</div>'+
      aaLinks+'<h3>相近基团</h3>'+linkedEntries(r.related)+
      '<div class="source">'+src+'</div>'+refBlock('如何识别这些结构',(r.texts?r.text+'<br>':'')+'按图中结构用 SMARTS 匹配，也会命中稠环中的局部片段。不同取代、芳香性或电荷表示会影响匹配结果。<br><code>'+r.smarts.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</code>');
  }
  const [formula,mw,logp,tpsa,hbd,hba]=chemistry.info[k];
  const subs=formula.replace(/[0-9]+/g,d=>'<sub>'+d+'</sub>').replace(/([+-])$/,c=>'<sup>'+c+'</sup>');
  const stats='<div class="stats"><div><span>MW · g/mol</span><b>'+mw+'</b></div><div><span>cLogP</span><b>'+logp+'</b></div><div><span>TPSA · Å²</span><b>'+tpsa+'</b></div></div>';
  const motifs=[...r.groups].sort((a,b)=>siteRank(a)-siteRank(b));
  const links='<div class="site-links drug-links">'+motifs.map(motifLink).join('')+'</div>';
  const protein=r.pdb?'<section class="cue binding"><strong>'+r.target+' · '+r.pdb+'</strong><p>'+r.note+'</p>'+
    ref('https://www.rcsb.org/structure/'+r.pdb,'RCSB PDB · '+r.pdb)+' · '+ref('https://www.rcsb.org/ligand/'+r.lig,'配体 '+r.lig)+(k==='azm'?' · '+azmref:'')+
    '</section>'+linkedEntries(r.related.split(' ').filter(q=>records[q].kind==='aa')):'';
  const others=familyNode[k].keys.filter(d=>d!==k);
  const peers=others.length?'<h3>同类药物</h3>'+linkedEntries(others):'';
  const info='RDKit '+chemistry.ver+' 根据所示结构计算。cLogP 使用 Wildman–Crippen 方法，TPSA 为默认 N/O 口径。HBD、HBA 分别是氢键供体和受体数。分类用于结构检索。';
  const chemical='<div class="formula">'+subs+'<span>HBD '+hbd+'　HBA '+hba+'</span></div>'+stats+
    '<div class="neighbors source">'+ref('https://pubchem.ncbi.nlm.nih.gov/compound/'+r.cid,'PubChem · '+r.cid+' ↗')+'<button data-copy="'+k+'">复制 SMILES</button></div>'+
    (r.unspecified?'<div class="muted stereo-warning">原记录有未指定的手性中心，3D 仅作示意。</div>':'')+
    protein+peers+refBlock('计算方法与结构标识',info+'<br>SMILES　<code>'+r.smiles+'</code><br>InChIKey　<code>'+r.inchikey+'</code>');
  return rxDetail(r,heading,graphic,links,chemical);
}

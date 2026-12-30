'use strict';
function renderRxCompare(){
  const keys=rxPick.keys;
  const any=k=>keys.some(k);
  const scaffold=keys.length>1?chemistry.scaffolds.find(g=>keys.every(k=>g.images[k])):null;
  const aligned=rxUI.align&&scaffold,table=rxPick.mode==='table';
  const button=(op,text,on,disabled=false)=>'<button data-rx-pick="'+op+'" aria-pressed="'+!!on+'" '+(disabled?'disabled':'')+'>'+text+'</button>';
  const bar='<div class="rxCompareBar"><b>已选 '+keys.length+'</b>'+button('cards','卡片',!table)+button('table','表格',table)+
    button('changes','只看差异',rxUI.changes,keys.length<2)+button('align','对齐结构',aligned,!scaffold)+
    (rxPick.batch?'':button('clear','清空',false,!keys.length))+'</div>';
  const tips=keys.length<2?'返回后点其他药物上的 ＋，可跨类别加入对比。':
    aligned?'按 '+scaffold.size+' 个共同重原子对齐。金色标出共同骨架外的取代部分。':
    scaffold?'可对齐这组药物的共同骨架。':'当前组合暂无共同骨架模板，保留各自结构方向。';
  const anti=any(k=>records[k].category==='抗菌');
  const info='<p class="muted rxExplain">'+tips+(anti?' 抗菌谱为部分敏感菌的学习标签，不能替代药敏结果。':'')+
    (any(k=>briefs[k])?' '+labelNotice:'')+'</p>';
  if(!keys.length){result.innerHTML=bar+info;return}
  const rows=[
    ['药物家族',k=>records[k].family],['代际',k=>profile[k].generation],
    ['靶点',k=>profile[k].targets.join('、')],['抗菌谱',k=>profile[k].spectrum.join('、')],
    ['作用机制',k=>profile[k].mechanism],['结构基团',k=>records[k].groups.map(g=>records[g].cn).join('、')],['疾病关联',k=>profile[k].diseases.map(id=>topicById[id].name).join('、')],
    ['分子式',k=>chemistry.info[k][0]],['MW',k=>chemistry.info[k][1]],['cLogP',k=>chemistry.info[k][2]],
    ['TPSA · Å²',k=>chemistry.info[k][3]],['HBD / HBA',k=>chemistry.info[k].slice(4).join(' / ')],
    ['实验口袋',k=>chemistry.pockets[k]?.models.map(m=>m.pid).join('、')],
    ['制剂示例',k=>briefs[k]?.product],['原文生效日期',k=>briefs[k]?.date],['适应证摘录',k=>briefs[k]?.uses],['给药途径',k=>briefs[k]?.route],
    ['半衰期',k=>briefs[k]?.halfLife],['代谢',k=>briefs[k]?.metabolism],['排泄',k=>briefs[k]?.excretion],
    ['不良反应举例',k=>briefs[k]?.effects?.join('、')]
  ].map(([name,read])=>[name,keys.map(k=>read(k)||'—')])
    .filter(([,values])=>values.some(v=>v!=='—')&&(!rxUI.changes||keys.length<2||new Set(values).size>1));
  const priority=anti?['代际','抗菌谱','给药途径','半衰期','靶点','作用机制']:
    keys.every(k=>records[k].category==='激酶与信号')?['靶点','代际','作用机制','疾病关联','结构基团']:
    ['药物家族','作用机制','靶点','适应证摘录','半衰期','代际'];
  const order=r=>priority.includes(r[0])?priority.indexOf(r[0]):99;
  rows.sort((a,b)=>order(a)-order(b));
  const head=k=>'<div class="rxCardHead"><button data-rx-pick="visit" data-value="'+k+'">'+esc(records[k].cn)+'</button>'+
    (rxPick.batch?cartButton(k):'')+'<button data-rx-pick="remove" data-value="'+k+'" aria-label="移除'+esc(records[k].cn)+'">×</button></div>'+
    '<div class="rxCmpDiagram">'+(aligned?scaffold.images[k]:chemistry.svg[k])+'</div>';
  const source=k=>structureLink(records[k])+'<br>'+labelLink(k)+'<br>'+ref('https://pubchem.ncbi.nlm.nih.gov/compound/'+records[k].cid,'PubChem ↗');
  const body=table?'<div class="rxTable"><table><thead><tr><th>项目</th>'+keys.map(k=>'<th>'+head(k)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(([name,values])=>'<tr><th>'+name+'</th>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+
    '<tr><th>来源</th>'+keys.map(k=>'<td>'+source(k)+'</td>').join('')+'</tr></tbody></table></div>':
    '<div class="rxCards">'+keys.map((k,i)=>'<div class="rxCompareCard">'+head(k)+'<dl class="rxFields">'+rows.map(([name,values])=>'<div><dt>'+name+'</dt><dd>'+esc(values[i])+'</dd></div>').join('')+'</dl>'+source(k)+'</div>').join('')+'</div>';
  result.innerHTML=bar+info+body+'<p class="muted">— 表示本库没有摘要。点药名查看原始资料和适用条件。</p>';syncTray();
}

// Keep the manual selection alive across navigation. Batch comparisons are transient
// views, so inspecting a family never overwrites the user's hand-picked list.
const trayKeys=new Set();
function syncTray(scroll=false){
  const visible=lifted&&!rxPick.on&&!comparison.enabled&&!!trayKeys.size&&records[current].kind==='drug';
  $('#tray').hidden=!visible;document.body.classList.toggle('withTray',visible);
  if(visible){
    const bar=$('#trayItems'),x=bar.scrollLeft;
    $('#trayCount').textContent='已选 '+trayKeys.size+' 种';
    bar.innerHTML=[...trayKeys].map(k=>'<div><button data-open="'+k+'">'+esc(records[k].cn)+'</button>'+
      '<button data-cart="'+k+'" aria-label="移除'+esc(records[k].cn)+'">×</button></div>').join('');
    bar.scrollLeft=scroll?bar.scrollWidth:x;
    const start=$('[data-cart-op=start]');
    start.disabled=trayKeys.size<2;
    start.textContent=start.disabled?'再选一种':'开始对比';
  }
  for(const b of all('.cartAdd')){
    const picked=trayKeys.has(b.dataset.cart);
    if(b.getAttribute('aria-pressed')===String(picked))continue;
    const text=(picked?'从对比移除':'加入对比')+' '+records[b.dataset.cart].cn;
    b.setAttribute('aria-label',text);b.title=text;pressed(b,picked);b.textContent=picked?'✓':'＋';
  }
}
function syncRxTools(section){
  const rx=section==='drug',on=rx&&rxPick.on;
  $('#compareButton').hidden=section==='group'||rx;
  document.body.classList.toggle('rxWide',!!on);
  $('.tools .switch').hidden=!!on;
  $('#rxControls').hidden=!on;
  if(on){
    $('.search').hidden=true;
    $('#rxControls').innerHTML='<button data-rx-pick="toggle">‹ 返回浏览</button>'+
      '<b class="rxWideTitle">'+esc(rxPick.batch||'自选药物对比')+'</b>';
    $('#goBack').hidden=true;
  }
  toolbarMode(rx);syncTray();
}
function rxToggle(k,command=false){
  if(command&&current!==k&&records[current].kind==='drug'&&!directory)trayKeys.add(current);
  if(trayKeys.has(k))trayKeys.delete(k);else trayKeys.add(k);
  syncTray(trayKeys.has(k));
}
function cartAction(ds){
  if(ds.cart){rxToggle(ds.cart);return}
  if(ds.cartOp==='clear'){trayKeys.clear();syncTray();return}
  let keys=[...trayKeys],label='';
  if(ds.batch){
    const node=dirNode();
    const n=ds.batch==='topic'?directories[ds.value]:node?.kind==='generation'?node.parent:node||familyNode[current];
    if(!n||n.kind!=='family')return;
    keys=n.keys.slice().sort((a,b)=>genOrder(a)-genOrder(b));
    if(ds.batch==='gen'){
      const names=featuredSeries[n.title]?.examples.map(row=>row[0])||[];
      keys=n.children.filter(c=>c.title!=='未分代').map(c=>names.map(name=>c.keys.find(k=>records[k].en.toLowerCase()===name)).find(Boolean)||c.keys[0]);
    }else if(ds.batch==='topic')keys=keys.filter(k=>scopedKeys(node).includes(k));
    label=n.title+(ds.batch==='gen'?' · 每代一例':ds.batch==='topic'?' · '+node.title:' · 同类对比');
  }
  if(keys.length<2)return;
  rememberVisit();expandFigure(false);exitDirectory();
  Object.assign(rxPick,{on:true,wide:true,keys,batch:label,mode:keys.length>5?'table':rxUI.compare});
  current=keys[0];result.hidden=false;$('#miss').hidden=true;home();renderRxCompare();result.scrollTop=0;
}
function rxCompareAction(op,key){
  if(op==='toggle'||op==='wide'){backtrack();return}
  if(op==='clear'){trayKeys.clear();backtrack();return}
  if(op==='visit'){openEntry(key);return}
  if(op==='remove'){
    rxPick.keys=rxPick.keys.filter(k=>k!==key);
    if(!rxPick.batch)trayKeys.delete(key);
    if(rxPick.keys.length<2){backtrack();return}
  }
  if(op==='cards'||op==='table'){rxPick.mode=rxUI.compare=op;remember()}
  if(op==='changes'||op==='align')rxUI[op]=!rxUI[op];
  const left=$('.rxTable')?.scrollLeft||0;
  renderRxCompare();
  if($('.rxTable'))$('.rxTable').scrollLeft=left;
}

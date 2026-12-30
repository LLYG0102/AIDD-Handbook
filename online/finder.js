// Global lookup shares the same records, target counts and property rules as the Mac app.
(() => {
  'use strict';
  const labels = {all:'全部', aa:'氨基酸', group:'官能团', drug:'药物', disease:'疾病', target:'靶点', pdb:'复合物'};
  const icons = {
    aa:'M4 17 12 3l8 14M7 12h10',
    group:'M12 2 21 7v10l-9 5-9-5V7zM7 9l5-3 5 3',
    drug:'M4.5 11.5 11.5 4.5a5.65 5.65 0 0 1 8 8l-7 7a5.65 5.65 0 1 1-8-8zM8 8l8 8',
    target:'M21 12a9 9 0 1 1-9-9M16 12a4 4 0 1 1-4-4m0 4 9-9m-4 0v4h4',
    pdb:'M12 2 21 7v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
    disease:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
    filter:'M3 5h18l-7 8v6l-4 2v-8z',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
    clear:'M6 6l12 12M6 18 18 6',
    go:'M4 12h16m-6-6 6 6-6 6'
  };
  const icon = key => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
  const dialog=document.createElement('dialog');
  dialog.id='onlineFinder';
  dialog.setAttribute('aria-label','全局搜索');
  dialog.innerHTML=`
    <div class="fd-top">
      ${icon('search')}
      <input id="onlineQuery" type="text" role="combobox" aria-label="全局搜索"
        aria-autocomplete="list" aria-controls="fdList" aria-expanded="true"
        placeholder="查药名、氨基酸、官能团、靶点、疾病或 PDB 编号"
        autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="180" enterkeyhint="search">
      <button type="button" class="fd-clear" aria-label="清空搜索" hidden>${icon('clear')}</button>
      <button type="button" class="fd-close" aria-label="关闭搜索">取消</button>
    </div>
    <div class="fd-tabs" role="group" aria-label="筛选结果类型"></div>
    <div class="fd-samples"></div>
    <div id="fdList" role="listbox" aria-label="搜索结果"></div>
    <div class="fd-foot">
      <span class="fd-state" role="status"></span>
      <span class="fd-key"><kbd>↑</kbd><kbd>↓</kbd> 选择 <kbd>↵</kbd> 打开 <kbd>Esc</kbd> 关闭</span>
    </div>`;
  document.body.appendChild(dialog);
  const find = selector=>dialog.querySelector(selector);
  const input=find('#onlineQuery'), tabs=find('.fd-tabs'), list=find('#fdList');
  const samples=find('.fd-samples'), state=find('.fd-state'), clear=find('.fd-clear');
  const tidy=s=>norm(String(s).normalize('NFKC')).replace(/\s+/g,' ');
  const compact=s=>tidy(s).replace(/[\s-]/g,'');
  const wordRank=(word,q)=>word===q?0:word.startsWith(q)?2:word.includes(q)?3:Infinity;
  const rank=(values,q)=>Math.min(...values.map(v=>wordRank(v,q)));
  const sampleTerms=['Tyr','ymtn','吲哚','CML','EGFR','2HYY','MW < 300'];
  const propertyColumns={mw:1,logp:2,clogp:2,tpsa:3,hbd:4,hba:5};
  const properties=['','MW','cLogP','TPSA','HBD','HBA'];
  const targets=[...byTarget.keys()].sort(sorter);
  const compounds=[...groups.aa,...groups.extra,...groups.group,...groups.drug].map(k=>{
    const r=records[k];
    const names=[r.cn,r.en,r.tri,r.kind==='aa'&&k,r.kind==='drug'&&r.lig,r.cid,r.cid&&'CID '+r.cid,r.inchikey];
    const other=[r.feature,categoryOf(r),r.kind==='drug'&&r.family,r.target];
    const aliases=[...(r.extra||'').split(' '),r.extra];
    return {k,r,names:names.filter(Boolean).map(tidy),other:other.filter(Boolean).map(tidy),
      aliases:aliases.filter(Boolean).map(tidy)};
  });
  const complexes=[];
  for(const [k,group] of Object.entries(chemistry.pockets)){
    for(const model of group.models)complexes.push({k,model});
  }
  complexes.sort((a,b)=>a.model.pid.localeCompare(b.model.pid));
  const item=(k,score=0,note='')=>{
    const r=records[k];
    if(!note){
      if(r.kind==='aa')note=r.pka!=null?'pKa '+r.pka:r.nonstandard?'扩展氨基酸':r.feature;
      if(r.kind==='group')note=r.className+' · '+r.examples.length+' 种药物';
      if(r.kind==='drug')note='MW '+chemistry.info[k][1];
    }
    return {kind:r.kind,title:r.cn,subtitle:[r.tri,r.en].filter(Boolean).join(' · '),note,score,
      open:()=>window.onlineApp.openItem(k)};
  };
  const disease=(d,score=0)=>({kind:'disease',title:d.name,subtitle:d.section+' · '+topicNodes[d.id].notes.branch,
    note:topicNodes[d.id].keys.length+' 种药物',score,open:()=>window.onlineApp.openDisease(d.id)});
  const target=(key,score=0)=>({kind:'target',title:key,subtitle:'关联药物',note:byTarget.get(key)+' 种药物',score,
    open:()=>window.onlineApp.openTarget(key)});
  const complex=({k,model},score=0)=>({kind:'pdb',title:model.pid,subtitle:records[k].cn+' · '+model.lig,
    note:model.res?model.res+' Å':'实验结构',score,open:()=>window.onlineApp.openComplex(k,model.pid)});
  const normalizeQuery=q=>tidy(q).replace(/≤/g,'<=').replace(/≥/g,'>=')
    .replace(/^pdb[\s:]+([0-9a-z]{1,4})$/,'$1').replace(/^cid[\s:]*(\d+)$/,'cid $1');
  function propertyResults(q,column){
    const matches=hitsFor(q);
    if(!matches.length)return [];
    return [{kind:'drug',icon:'filter',title:'查看全部 '+matches.length+' 种药物',subtitle:q,score:-2,
      open:()=>window.onlineApp.openList(q)},
      ...matches.map(({k})=>item(k,1,properties[column]+' '+chemistry.info[k][column]))];
  }
  // Membership rows have lower priority than a direct match. For example,
  // "吲哚" opens the handbook first, followed by drugs that contain this group.
  function search(q){
    const metric=q.match(/^(mw|clogp|logp|tpsa|hbd|hba)\s*(?:[<>]=?|=)\s*-?\d+(?:\.\d+)?$/);
    if(metric)return propertyResults(q,propertyColumns[metric[1]]);
    const flat=compact(q);
    const out=[],associated=new Map(),matchedDrugs=new Set();
    const targetMatches=targets.map(t=>[t,Math.min(wordRank(tidy(t),q),flat?wordRank(compact(t),flat):Infinity)]);
    const exactTarget=targetMatches.find(([,score])=>score===0)?.[0];
    for(const [t,score] of targetMatches){
      if(Number.isFinite(score)&&(!exactTarget||exactTarget===t)){
        const exactWeight=input.value.trim()===t?-1:.5;
        out.push(target(t,score===0?exactWeight:score));
      }
    }
    for(const d of diseaseList){
      const score=rank([tidy(d.name),tidy(d.id)],q);
      const adjacent=exactTarget&&d.targets.includes(exactTarget);
      if(Number.isFinite(score)||adjacent||[d.section,topicNodes[d.id].notes.branch].some(s=>s.includes(q))){
        out.push(disease(d,Number.isFinite(score)?score:4));
      }
      if(score===0)for(const k of topicNodes[d.id].keys)associated.set(k,d.name);
    }
    for(const {k,r,names,aliases,other} of compounds){
      let score=rank(names,q);
      if(score>0){
        const alias=rank(aliases,q);
        if(Number.isFinite(alias))score=Math.min(score,alias===0?1:alias);
      }
      if(r.kind==='drug'&&flat.length>1){
        for(const value of [r.pinyin,r.initials]){
          if(value===flat)score=Math.min(score,1);
          else if(value?.startsWith(flat))score=Math.min(score,2);
        }
      }
      if(r.kind==='group'&&score<=1)for(const drug of r.examples)associated.set(drug,r.cn);
      if(r.kind==='drug'&&score<=1)matchedDrugs.add(k);
      let note='';
      if(score>1&&r.kind==='drug'){
        const t=profile[k].targets.find(t=>exactTarget?t===exactTarget:tidy(t).includes(q));
        if(t){score=Math.min(score,exactTarget?2:4);note=t}
        if(associated.has(k)){score=Math.min(score,3);note=associated.get(k)}
      }
      if(!Number.isFinite(score)&&q.length>=2&&!exactTarget){
        const field=other.find(v=>v.includes(q));
        if(field){score=4;note=[r.feature,categoryOf(r),r.family,r.target].find(v=>v&&tidy(v)===field)}
      }
      if(Number.isFinite(score))out.push(item(k,score,note));
    }
    for(const pair of complexes){
      const {model,k}=pair;
      const pid=tidy(model.pid);
      const score=q===pid?-2:q.length>=2&&pid.startsWith(q)?2:
        matchedDrugs.has(k)||tidy(model.lig)===q?4:Infinity;
      if(Number.isFinite(score))out.push(complex(pair,score));
    }
    return out.sort((a,b)=>a.score-b.score);
  }

  function catalog(kind){
    switch(kind){
      case 'target':return targets.map(t=>target(t));
      case 'disease':return diseaseList.map(d=>disease(d));
      case 'pdb':return complexes.map(t=>complex(t));
      case 'aa':return [...groups.aa,...groups.extra].map(k=>item(k));
      case 'group':return groups.group.map(k=>item(k));
      case 'drug':return drugNameList().map(({k})=>item(k));
    }
    return [];
  }
  function defaults(){
    const recent=recentDrugs.slice(0,4).map(k=>item(k));
    const samples=[item('Y'),item('indole'),item('sti'),target('EGFR'),disease(topicById.cml),
      complex(complexes.find(t=>t.model.pid==='2HYY'&&t.k==='sti'))];
    return [['最近查看',recent],['快速打开',samples.filter(a=>!recent.some(b=>b.title===a.title))]];
  }

  let scope='all',options=[],active=-1,query='',matches=[];
  const tabKeys=Object.keys(labels);
  tabs.innerHTML=tabKeys.map(key=>'<button type="button" data-fd-scope="'+key+'">'+labels[key]+'</button>').join('');
  samples.innerHTML='<span>试试</span>'+sampleTerms.map((q,i)=>'<button type="button" data-fd-example="'+i+'">'+esc(q)+'</button>').join('');
  function select(index,scroll=true){
    if(active>=0)document.getElementById('fdOption'+active)?.setAttribute('aria-selected','false');
    active=index;
    const option=document.getElementById('fdOption'+index);
    if(option){
      option.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',option.id);
      if(scroll)option.scrollIntoView({block:'nearest'});
    }else input.removeAttribute('aria-activedescendant');
  }
  function rows(title,entries,allCount=entries.length){
    if(!entries.length)return '';
    const heading=esc(title)+' <small>'+allCount+'</small>';
    const links=entries.map(entry=>{
      const index=options.push(entry)-1;
      return '<div role="option" class="fd-option" aria-selected="false" id="fdOption'+index+'" data-fd-index="'+index+'">'+
        '<span class="fd-mark fd-'+entry.kind+'">'+icon(entry.icon||entry.kind)+'</span>'+
        '<span class="fd-name"><b>'+esc(entry.title)+'</b><span>'+esc(entry.subtitle)+'</span></span>'+
        '<span class="fd-note">'+esc(entry.note)+'</span>'+icon('go')+'</div>';
    }).join('');
    return '<div role="group" aria-label="'+esc(title)+'"><div class="fd-group">'+heading+'</div>'+links+'</div>';
  }
  function render(){
    const q=normalizeQuery(input.value);
    // Case can distinguish MET, the target, from Met, the amino acid.
    if(input.value!==query){query=input.value;matches=q?search(q):[]}
    clear.hidden=!q;
    input.placeholder=scope==='target'?'输入靶点名称，如 EGFR、BCR-ABL、COX-2':
      scope==='pdb'?'输入 PDB 编号、配体代号或药名':
      scope==='drug'?'药名、拼音首字母、CID 或 MW < 300':
      '查药名、氨基酸、官能团、靶点、疾病或 PDB 编号';
    for(const tab of tabs.children){
      const kind=tab.dataset.fdScope;
      tab.setAttribute('aria-pressed',kind===scope);
      const count=kind==='all'?matches.length:matches.filter(row=>row.kind===kind&&!row.icon).length;
      tab.disabled=!!q&&scope!==kind&&kind!=='all'&&!count;
      tab.title=q?labels[kind]+' · '+count+' 项':labels[kind];
    }
    samples.hidden=!!q||scope!=='all';
    active=-1;options=[];
    let html='',count=0;
    if(!q&&scope==='all'){
      for(const [title,entries] of defaults())html+=rows(title,entries);
      state.textContent='支持拼音首字母与属性筛选';
    }else{
      const data=q?matches.filter(row=>scope==='all'||row.kind===scope):catalog(scope);
      const sections=new Map();
      for(const row of data){
        if(!sections.has(row.kind))sections.set(row.kind,[]);
        sections.get(row.kind).push(row);
      }
      for(const [kind,entries] of sections){
        const total=entries.filter(e=>!e.icon).length;
        count+=total;
        if(sections.size>1&&entries.length>6){
          const preview=entries.slice(0,5);
          preview.push({kind,icon:'search',title:'查看全部 '+total+' 项'+labels[kind],subtitle:'',note:'',
            expand:kind});
          html+=rows(labels[kind],preview,total);
        }else html+=rows(labels[kind],entries,total);
      }
      state.textContent=count+' 项结果';
    }
    list.innerHTML=html||'<div class="fd-empty"><b>没有匹配的'+(scope==='all'?'条目':labels[scope])+'</b>'+
      '<p>'+(scope!=='all'?'切换到「全部」可跨类别查找。':'试试通用名、拼音首字母或 PDB 编号。')+'</p></div>';
    list.scrollTop=0;
    select(options.length?0:-1,false);
  }
  function close(){
    if(dialog.open)dialog.close();
    input.value='';query='';matches=[];options=[];active=-1;
    list.replaceChildren();
  }
  function activate(i){
    const choice=options[i];
    if(!choice)return;
    if(choice.expand){
      scope=choice.expand;render();input.focus({preventScroll:true});return;
    }
    close();choice.open();
  }
  function open(value='',kind='all'){
    scope=kind;
    input.value=String(value||'').slice(0,input.maxLength);
    if(!dialog.open)dialog.showModal();
    render();input.focus({preventScroll:true});
    input.setSelectionRange(input.value.length,input.value.length);
    tabs.scrollLeft=0;
  }
  input.addEventListener('input',e=>{if(!e.isComposing)render()});
  input.addEventListener('compositionend',render);
  dialog.addEventListener('keydown',e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
    if(e.target!==input)return;
    if(e.key==='Enter'){e.preventDefault();e.stopPropagation();activate(active);return}
    if(!options.length||!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    select((active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length);
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  list.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    const option=e.target.closest('[data-fd-index]');
    if(option&&+option.dataset.fdIndex!==active)select(+option.dataset.fdIndex,false);
  });
  dialog.addEventListener('click',e=>{
    e.stopPropagation();
    if(e.target===dialog){
      const b=dialog.getBoundingClientRect();
      if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
      return;
    }
    const node=e.target.closest('button,[role=option]');
    if(!node)return;
    const {fdScope,fdExample,fdIndex}=node.dataset;
    if(fdIndex!==undefined){activate(+fdIndex);return}
    if(node.classList.contains('fd-close')){close();return}
    if(node.classList.contains('fd-clear'))input.value='';
    else if(fdScope)scope=fdScope;
    else if(fdExample!==undefined)input.value=sampleTerms[+fdExample];
    render();input.focus({preventScroll:true});
  });
  window.onlineFinder={open,openTargets:()=>open('','target'),close,isOpen:()=>dialog.open};
})();

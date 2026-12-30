// State is scoped to one PDB model. Switching views preserves both cameras.
(() => {
  'use strict';
  const types={
    hbond:{label:'氢键',name:'候选氢键',ink:['#75e6ff','#006d97']},
    hydrophobic:{label:'疏水',name:'疏水接触',ink:['#ffd07b','#905716']},
    metal:{label:'锌',name:'锌近邻',ink:['#d4aaff','#8245ba']}
  };
  const button=(title,data)=>{
    const el=document.createElement('button');
    el.type='button';el.textContent=title;Object.assign(el.dataset,data);return el;
  };
  const active=(el,on)=>el.setAttribute('aria-pressed',String(on));
  const symbol=(model,idx)=>model.residues[idx][0]+' '+model.residues[idx][1];

  window.complexView=(view,canvas,model,geometry)=>{
    const id=[model.pid,model.lig,model.chain,model.num].join(':');
    const contacts=chemistry.contacts[id]||[];
    const top=document.createElement('div'),foot=document.createElement('div');
    top.className='pocketTools';
    top.innerHTML='<div class="pocketModes" role="group" aria-label="观察范围">'+
      '<button data-overview="1">完整蛋白</button><button data-overview="0">局部口袋</button></div>'+
      '<button data-labels aria-pressed="true" title="显示或隐藏标注">标注</button>'+
      '<button data-reset-camera title="复位视角和缩放" aria-label="复位视角和缩放">↺</button>';
    foot.className='complexFooter';
    view.prepend(top);view.append(foot);
    const key=document.createElement('div'),modes=document.createElement('div'),chainList=document.createElement('div');
    key.className='complexKey';modes.className='pocketModes';chainList.className='chainList';
    modes.setAttribute('role','group');modes.setAttribute('aria-label','口袋显示方式');
    ['近邻','全部','表面','相互作用'].forEach((text,i)=>{
      const b=button(text,{scene:i});
      b.title=['显示少量分散的邻近残基','显示全部已收录的邻近残基','局部范德华球面','根据重原子类型与几何筛选的相互作用候选'][i];
      if(i===3&&!contacts.length){b.disabled=true;b.title='该模型没有满足当前规则的候选'}
      modes.append(b);
    });
    foot.append(key,modes,chainList);
    const state={full:true,mode:contacts.length?3:0,filter:'all',selected:-1,labels:true,
      contacts,types,ribbon:null,rows:[],pin:null,hot:null,contactByIndex:new Map(),focus:geometry.focus,failed:false};
    let disposed=false,side=null;
    let savedChain=null;
    const buttons=Array.from(modes.children);
    const options=()=>contacts.filter(c=>state.filter==='all'||state.filter===c[0]);
    const update=()=>{
      view.dataset.range=state.full?'full':'local';
      const {full,mode,ribbon,filter,labels,hot,pin}=state;
      active(top.querySelector('[data-labels]'),labels);
      for(const el of top.querySelectorAll('[data-overview]'))active(el,!!Number(el.dataset.overview)===full);
      buttons.forEach((el,i)=>active(el,i===mode));
      modes.hidden=full;chainList.hidden=!full;
      for(const el of chainList.querySelectorAll('button'))active(el,el.dataset.chain===String(ribbon?.chain));
      state.contactByIndex.clear();
      let candidates=options();
      if(mode===3){
        const picked=hot||pin;
        if(picked)candidates=[picked,...candidates];
        const map=state.contactByIndex;
        // Show at most five labelled atom pairs at once, using different
        // residues for the first examples when several types are present.
        if(picked)map.set(picked[1],picked);
        const polar=new Set(candidates.filter(c=>c[0]!=='hydrophobic').map(c=>c[1]));
        for(const kind of ['metal','hbond','hydrophobic']){
          const matching=candidates.filter(c=>c[0]===kind&&!map.has(c[1]));
          const pair=matching.find(c=>!polar.has(c[1]))||matching[0];
          if(pair)map.set(pair[1],pair);
        }
        for(const c of candidates)if(!map.has(c[1])&&map.size<5)map.set(c[1],c);
        if(state.selected>=0&&!map.has(state.selected)){
          const c=candidates.find(c=>c[1]===state.selected);
          if(c)map.set(state.selected,c);
        }
      }
      state.focus=mode===3?[...state.contactByIndex.keys()]:geometry.focus;
      key.replaceChildren();
      if(full){
        key.textContent=!ribbon?'正在读取本地坐标…':
          ribbon.chain!==null&&!ribbon.binding.includes(ribbon.chain)?'此链不在所选配体的近邻范围内':
          '配体 '+model.lig+(labels?' · 点击金色标签进入口袋':' · 点击金色配体进入口袋');
      }else if(mode!==3){
        key.textContent='青色配体碳 · 灰蓝残基碳 · 最近重原子间距';
      }else{
        for(const type of Object.keys(types))if(candidates.some(c=>c[0]===type)){
          const el=document.createElement('span');el.className=type;el.textContent=types[type].name;key.append(el);
        }
      }
      if(side){
        const summary=side.querySelector('.chainSummary');
        summary.textContent=ribbon?ribbon.chains.length+' 条链 · '+ribbon.total.toLocaleString('en-US')+' 个残基':
          state.failed?'蛋白坐标读取失败，可查阅局部口袋':'';
        side.querySelector('.contactSummary').textContent=contacts.length?'相互作用候选 · '+contacts.length:'相互作用候选';
        for(const b of side.querySelectorAll('[data-type]'))active(b,b.dataset.type===filter);
        for(const b of side.querySelectorAll('[data-pair]')){
          const c=contacts[+b.dataset.pair];
          b.hidden=filter!=='all'&&c[0]!==filter;
          b.classList.toggle('pinned',!full&&mode===3&&c===pin);
          b.classList.toggle('lit',!full&&mode===3&&(c===hot||state.contactByIndex.get(c[1])===c&&c[1]===state.selected));
          b.classList.toggle('shown',!full&&mode===3&&state.contactByIndex.get(c[1])===c);
          active(b,!full&&mode===3&&c===pin);
        }
      }
      view.dispatchEvent(new CustomEvent('pocketupdate',{detail:{selected:state.selected,mode,focus:state.focus}}));
      view.refresh?.();
    };
    const resetHighlight=()=>{state.hot=null;state.pin=null;state.selected=-1};
    const go=(full,mode=state.mode)=>{
      if(full&&state.failed)return;
      resetHighlight();state.full=full;state.mode=mode;
      update();
    };
    view.selectRange=go;
    view.highlight=j=>{
      if(state.full&&j>=0)return;
      const index=j>=0?j:(state.pin?.[1]??-1);
      if(state.selected===index&&!state.hot)return;
      state.hot=null;state.selected=index;update();
    };
    view.syncPocket=()=>update();
    top.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      e.stopPropagation();
      if(b.hasAttribute('data-labels'))state.labels=!state.labels;
      else if(b.hasAttribute('data-reset-camera')){view.resetCamera();resetHighlight()}
      else {go(!!Number(b.dataset.overview));return}
      update();
    };
    foot.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;
      e.stopPropagation();
      if(b.dataset.scene!==undefined)go(false,Number(b.dataset.scene));
      else if(b.dataset.chain!==undefined&&state.ribbon){
        state.ribbon.focus(b.dataset.chain==='null'?null:b.dataset.chain);update();
      }
    };
    window.loadProteinTrace(model.pid).then(parts=>{
      if(disposed||!view.isConnected)return;
      const ribbon=window.makeRibbon(model,parts);state.ribbon=ribbon;
      const {chains,primary,binding}=ribbon;
      const all=button('全部链',{chain:'null'});chainList.append(all);
      if(chains.length===1){
        all.hidden=true;
        const summary=document.createElement('span');summary.textContent='链 '+(primary||'—')+' · '+ribbon.total+' 个残基';
        chainList.append(summary);
      }
      if(savedChain!==null&&chains.includes(savedChain))ribbon.focus(savedChain);
      if(chains.length>1)for(const k of [primary,...chains.filter(t=>t!==primary)]){
        const b=button(k||'—',{chain:k});
        b.style.setProperty('--chain-color','rgb('+ribbon.colors.get(k).join(',')+')');
        b.title='查看 '+(k||'未编号')+' 链'+(binding.includes(k)?' 与配体':'');
        if(!binding.includes(k))b.title+='（此链不在所选配体的邻近范围）';
        chainList.append(b);
      }
      update();
    }).catch(error=>{
      if(disposed)return;
      console.error(error);
      state.failed=true;top.querySelector('[data-overview="1"]').disabled=true;go(false);
    });
    view.mountContacts=el=>{
      side=el;
      const list=side.querySelector('.pairs'),filters=side.querySelector('.typeFilters');
      if(!contacts.length){
        list.textContent='没有符合当前规则的原子对，可切换至局部口袋查看近邻。';
        filters.hidden=true;
      }else{
        for(const t of ['all',...Object.keys(types)]){
          const n=t==='all'?contacts.length:contacts.filter(c=>c[0]===t).length;
          if(!n)continue;
          const b=button(t==='all'?'全部':types[t].label+' '+n,{type:t});filters.append(b);
          b.onclick=e=>{
            e.stopPropagation();state.filter=t;list.scrollTop=0;go(false,3);
          };
        }
      }
      contacts.forEach((c,i)=>{
        const [type,j,,,distance,la,pa]=c;
        const b=button('',{pair:i});b.className='pair '+type;
        for(const text of [symbol(model,j),la+' · '+pa,distance.toFixed(2)+' Å']){
          const s=document.createElement('span');s.textContent=text;b.append(s);
        }
        b.title=types[type].name+' · 配体 '+la+' 与 '+symbol(model,j)+' '+pa+' · 点击定位';
        b.setAttribute('aria-label',b.title+' '+distance+' Å');
        const preview=on=>{
          if(state.full||state.mode!==3)return;
          state.hot=on?c:null;
          state.selected=on?j:state.pin?.[1]??-1;
          update();
        };
        for(const name of ['pointerenter','focus'])b.addEventListener(name,()=>preview(true));
        for(const name of ['pointerleave','blur'])b.addEventListener(name,()=>preview(false));
        b.onclick=e=>{
          e.stopPropagation();
          if(state.full||state.mode!==3)go(false,3);
          state.pin=state.pin===c?null:c;state.hot=null;state.selected=state.pin?.[1]??-1;update();
        };
        list.append(b);
      });
      update();
    };
    view.captureComplex=()=>({
      full:state.full,mode:state.mode,filter:state.filter,labels:state.labels,chain:state.ribbon?.chain??null,
      pair:contacts.indexOf(state.pin),neighbors:side.querySelector('.allNeighbors').open,
      pairsTop:side.querySelector('.pairs').scrollTop
    });
    view.restoreComplex=memory=>{
      if(!memory)return;
      const {full,mode,filter,labels,chain,pair,neighbors,pairsTop}=memory;
      savedChain=chain;
      if(state.ribbon)state.ribbon.focus(chain);
      const pin=contacts[pair]||null;
      Object.assign(state,{full,mode,filter,labels,pin,selected:pin?.[1]??-1});
      const panel=side.querySelector('.allNeighbors');
      if(neighbors){panel.dataset.restore='1';panel.open=true}
      update();
      side.querySelector('.pairs').scrollTop=pairsTop;
    };
    state.dispose=()=>{disposed=true};
    update();
    return state;
  };
})();

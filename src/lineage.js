'use strict';

// Curated reading paths are independent of the comparison queue and of the
// generation index. Never infer a precursor, generation or effect from an MCS.
const {lineageHTML,featuredSeries}=(()=>{
  const studies={
    '头孢菌素类':{
      link:[2,3,'7 位侧链相同'],
      lead:'先找四元 β-内酰胺环和含硫六元环，再比较侧链。重点看下方这对分子在 3 位的差别。',
      examples:[
        ['cephalexin','3 位连甲基。7 位侧链上，氨基和苯环接在同一个碳上。'],
        ['cefuroxime','找 7 位侧链的呋喃环和甲氧亚氨基（C=N–OCH₃）。'],
        ['cefotaxime','7 位侧链含氨基噻唑环和甲氧亚氨基。3 位连乙酰氧甲基。'],
        ['cefepime','沿 3 位的亚甲基找到带正电的五元季铵环。']
      ],
      sources:[[6789778,'侧链对照'],[10675556,'杂环结构']]
    },
    'EGFR 酪氨酸激酶抑制剂':{
      link:[0,1,'共享喹唑啉环'],
      lead:'先看前两代代表的喹唑啉，再看奥希替尼的嘧啶。另一条线索是侧链能否与 EGFR 的 Cys797 形成共价键。',
      examples:[
        ['gefitinib','含喹唑啉和吗啉环，可逆占据 ATP 结合位点。'],
        ['afatinib','保留喹唑啉。含双键的酰胺侧链可与 Cys797 共价结合。'],
        ['osimertinib','嘧啶与吲哚相连。末端丙烯酰胺可与 Cys797 共价结合。']
      ],
      sources:[[8587155,'EGFR 抑制剂结构与结合方式'],[8724843,'Cys797']]
    },
    'BCR-ABL 酪氨酸激酶抑制剂':{
      link:[0,1,'酰胺键方向相反'],
      lead:'前三个例子都占据 ATP 结合位点。先对照两种酰胺，再看另一条路线如何利用 ABL 的变构口袋。',
      examples:[
        ['imatinib','从带甲基的苯环出发，沿 –NH–CO– 找到另一个苯环。'],
        ['nilotinib','从同一侧读成 –CO–NH–，另一端苯环上可见三氟甲基。'],
        ['ponatinib','找连接杂环与苯环的细直碳碳三键。这个连接基能避开 Ile315 的空间阻碍。'],
        ['asciminib','结合 ABL 的肉豆蔻酰口袋，通过变构作用调节激酶活性。','变构路线']
      ],
      sources:[[6011351,'结构沿革'],[2804470,'三键与 T315I'],[10970269,'变构抑制']]
    },
    'ALK 酪氨酸激酶抑制剂':{
      link:[0,2,'大环化设计',true],
      lead:'从克唑替尼出发，研究者利用成环限制分子的构象。第二代的阿来替尼展示了另一种骨架。',
      examples:[
        ['crizotinib','氨基吡啶和吡唑通过单键相连，末端还有一个哌啶环。'],
        ['alectinib','看中心的稠合多环及其伸出的腈基（C≡N）。'],
        ['lorlatinib','沿氨基吡啶、吡唑和酰胺键追踪闭合的大环。']
      ],
      sources:[[6110295,'洛拉替尼的研发'],[8685278,'大环设计']]
    },
    'H1 受体拮抗剂':{
      link:[0,1,'末端醇氧化',true],
      lead:'沿羟嗪的哌嗪环找到末端醇，再看活性代谢物中的羧基。最后对照相同原子连接方式下的立体化学。',
      examples:[
        ['hydroxyzine','侧链末端是羟甲基（–CH₂OH）。'],
        ['cetirizine','羟嗪的活性代谢物，末端变为羧基（–COOH）。'],
        ['levocetirizine','西替利嗪的 R 对映体。观察两个芳环之间手性碳上的楔形键。']
      ],
      sources:[[11496346,'羟嗪与西替利嗪的关系']]
    },
    '青霉素类':{
      link:[1,2,'相差一个酚羟基'],
      lead:'找出四元 β-内酰胺环和含硫五元环。顺着四元环外的酰胺键，可以看到不同的侧链。',
      examples:[
        ['benzylpenicillin','苯环和酰胺羰基之间隔着一个亚甲基。','苄基'],
        ['ampicillin','与青霉素 G 对照，羰基旁的碳上多了一个氨基。','氨基'],
        ['amoxicillin','与氨苄西林对照，苯环对位多了一个羟基。','酚羟基'],
        ['oxacillin','苯环和酰胺之间有一个异噁唑环，环上的氮、氧相邻。','异噁唑']
      ],
      sources:[[8512414,'青霉素家族'],[6449051,'氨基青霉素的侧链']]
    },
    '氟喹诺酮类':{
      link:[0,1,'1 位取代基不同'],
      lead:'以环上的氮为 1 位，先比较氮上连接的取代基，再看与它相邻的稠合位置附近是否出现新环。',
      examples:[
        ['norfloxacin','1 位氮连着一条两碳的短链。','乙基'],
        ['ciprofloxacin','与诺氟沙星相比，1 位的乙基换成三元环。','环丙基'],
        ['levofloxacin','1 位和 8 位之间有含氧桥形成稠环。它是氧氟沙星的 S 对映体。','稠环'],
        ['moxifloxacin','1 位仍连环丙基。8 位可见甲氧基，7 位连含氮双环。','甲氧基']
      ],
      sources:[[2612140,'1 位取代基'],[2981251,'稠环与立体化学'],[6449051,'杂环侧链']]
    },
    '他汀类':{
      link:[0,1,'半合成衍生',true],
      lead:'先找下面两个分子中相同的内酯环，再到另一端寻找辛伐他汀多出的一个甲基。',
      examples:[
        ['lovastatin','找稠合双环外的酯基。酯羰基邻碳上连着一个甲基和一个乙基。','母体'],
        ['simvastatin','酯羰基邻碳上有两个甲基和一个乙基。内酯环仍然闭合。','半合成衍生物'],
        ['pravastatin','同样可见稠合双环，这里画出的是开链羟基酸。','开链形式'],
        ['atorvastatin','中心换成吡咯环，环氮连接一条带有两个羟基的羧酸侧链。','杂环骨架']
      ],
      sources:[[13665960,'半合成衍生关系'],[9007885,'他汀的结构分类']]
    }
  };

  // Prefer one template covering the family, then disjoint local templates.
  // Do not present a shared phenyl ring alone as a meaningful family scaffold.
  function orientations(keys){
    const available=new Set(keys),blocks=[],mapping=new Map();
    const templates=chemistry.scaffolds.filter(s=>s.size>6&&keys.some(k=>s.images[k]));
    while(available.size>1){
      let best=[],template;
      for(const s of templates){
        const matched=[...available].filter(k=>s.images[k]);
        if(matched.length>best.length){best=matched;template=s}
      }
      if(best.length<2)break;
      const block={template,id:String.fromCharCode(65+blocks.length)};
      blocks.push(block);
      for(const k of best){available.delete(k);mapping.set(k,block)}
    }
    return {blocks,mapping,partial:available.size>0||blocks.length>1};
  }

  function lineageHTML(family,keys){
    const data=studies[family],ordered=[...new Set(keys)].sort((a,b)=>genOrder(a)-genOrder(b));
    const generation=k=>profile[k].generation;
    const gens=new Set(ordered.map(generation).filter(Boolean));
    const {blocks,mapping,partial}=orientations(ordered);
    const n=ordered.length,gen=gens.size>1;
    const name=esc(family);
    const batch=(action,label)=>'<button data-batch="'+action+'" data-value="'+name+'">'+label+'</button>';
    const controls=n>1?'<div class="lnActions">'+(gen?batch('gen','代际对比'):'')+batch('family','同类对比')+'</div>':'';
    const title=gen?'家族演化图 · 代际':data?'家族演化图 · 结构':n>1?'家族结构对照':'家族结构';
    const intro='<div class="lnHead"><div><div class="eyebrow">'+title+' · '+n+' 种</div><h2>'+name+'</h2></div>'+controls+'</div>';
    const legend=blocks.length?'<div class="lnLegend">'+(partial?'同字母的结构已对齐':'按 '+blocks[0].template.size+' 个共同重原子对齐')+'，<b>金色</b>标出共同骨架以外的部分。</div>':'';
    function card(k,tag,note){
      const item=records[k],block=mapping.get(k),key=esc(k),cn=esc(item.cn);
      const art=block?.template.images[k]||chemistry.svg[k];
      const series=partial&&block?'<span class="lnSeries" title="对齐组 '+block.id+' · '+block.template.size+' 个共同重原子">'+block.id+'</span>':'';
      const badge=tag?'<span class="lnTag">'+esc(tag)+'</span>':'';
      return '<div class="lnCard"><div class="lnCap">'+badge+series+'<button class="cartAdd" data-cart="'+key+'" aria-label="对比中添加或移除'+cn+'">＋</button></div>'+
        '<button class="lnVisit" data-open="'+key+'" title="查看'+cn+'详情">'+
        '<span class="lnImage">'+art+'</span><span class="lnName"><strong>'+cn+'</strong><small>'+esc(item.en)+'</small></span></button>'+
        (note?'<p>'+esc(note)+'</p>':'')+'</div>';
    }
    const featured=new Set(),examples=[];
    for(const [ingredient,note,label] of data?.examples||[]){
      const key=ordered.find(k=>records[k].en.toLowerCase()===ingredient);
      if(!key)continue;
      featured.add(key);
      examples.push(card(key,label||generation(key),note));
    }
    const study=examples.length>0;
    // Only draw an arrow for a documented development or metabolic link.
    // Two equal endpoints mark a side-by-side structural comparison.
    let lead='';
    if(study){
      const [a,b,label,directed]=data.link;
      const members=[...featured];
      const relation=members.length===data.examples.length?
        '<div class="lnLink'+(directed?' directed':'')+'"><b>'+esc(records[members[a]].cn)+'</b><span>'+
        esc(label)+'</span><b>'+esc(records[members[b]].cn)+'</b></div>':'';
      lead='<p class="lnLead">'+esc(data.lead)+'</p>'+relation;
    }
    const path=study?'<div class="lnPath" aria-label="代表结构">'+examples.join('')+'</div>':'';
    const other=ordered.filter(k=>!featured.has(k));
    const gallery=other.length?'<div class="lnRemainder">'+(study?'<h3>同家族其他成员 · '+other.length+'</h3>':'')+
      '<div class="lnGrid">'+other.map(k=>card(k,generation(k)||(gen?'未标代际':''))).join('')+'</div></div>':'';
    const sources=study?'<div class="lnSources">'+data.sources.map(([id,label])=>ref('https://pmc.ncbi.nlm.nih.gov/articles/PMC'+id+'/',esc(label)+' ↗')).join('')+'</div>':'';
    const message=gen?'代表按代际并列。代际先后不能说明疗效高低或直接衍生关系。':
      n===1?'本库暂收录这一个成员。':'结构并列展示。仅在有文献依据时说明衍生关系。';
    return '<section class="lineage">'+intro+lead+legend+path+sources+
      '<div class="lnNotice">'+message+'</div>'+gallery+'</section>';
  }
  return {lineageHTML,featuredSeries:studies};
})();

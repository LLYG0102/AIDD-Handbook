(() => {
  const qs=s=>document.querySelector(s);
  const lang=qs('#language');
  const content=[...document.querySelectorAll('[data-en],[data-label]')];
  const originalTitle=document.title;
  const lightbox=qs('#lightbox');
  const features=document.querySelectorAll('[data-example]');
  const shot=qs('#shot');
  const repo=qs('#repository');
  const english=()=>document.documentElement.lang==='en';
  const localize=()=>{
    const en=english();
    lang.textContent=en?'中文':'EN';
    lang.setAttribute('aria-label',en?'切换至中文':'Switch to English');
    document.title=en?(shot?'AIDD Handbook · Online molecular reference':'Sources · AIDD Handbook'):originalTitle;
    for(const el of content){
      if(el.dataset.label){
        el.dataset.zh??=el.getAttribute('aria-label');
        el.setAttribute('aria-label',en?el.dataset.label:el.dataset.zh);
      }else{
        el.dataset.zh??=el.textContent;
        el.textContent=en?el.dataset.en:el.dataset.zh;
      }
    }
    if(shot)shot.alt=qs('[data-example][aria-pressed=true] b').textContent;
    if(repo && repo.protocol==='https:' && repo.hostname==='github.com')repo.querySelector('span').textContent='GitHub';
    // The Chinese reader owns its hash routes, including any PDB parameters.
    for(const link of document.querySelectorAll('a[href*=".html"]:not([href^="app/"])')){
      const url=new URL(link.href);
      if(en)url.searchParams.set('lang','en');else url.searchParams.delete('lang');
      link.href=url.href;
    }
  };
  lang.addEventListener('click',()=>{
    document.documentElement.lang=english()?'zh-CN':'en';
    localize();
  });
  if(new URLSearchParams(location.search).get('lang')==='en')document.documentElement.lang='en';
  localize();
  if(!shot)return;
  // Local previews have opaque file origins. Keep checksum downloads usable there.
  const checksum=qs('.sum');
  if(location.protocol==='file:' && checksum.dataset.sha256){
    const archive=qs('#download').href.split('/').pop();
    const content=checksum.dataset.sha256+'  '+archive+'\n';
    checksum.download=archive+'.sha256';
    checksum.href=URL.createObjectURL(new Blob([content],{type:'text/plain'}));
  }
  features.forEach(button=>button.addEventListener('click',()=>{
    features.forEach(el=>el.setAttribute('aria-pressed',el===button));
    for(const link of document.querySelectorAll('.example-links a'))link.hidden=link.dataset.open!==button.dataset.example;
    shot.src='assets/'+button.dataset.example+'.png';
    shot.alt=button.querySelector('b').textContent;
  }));
  qs('#zoom').addEventListener('click',()=>{
    const img=lightbox.querySelector('img');img.src=shot.src;img.alt=shot.alt;
    lightbox.showModal();
  });
  lightbox.addEventListener('click',()=>lightbox.close());
  qs('#copy').addEventListener('click',async e=>{
    const btn=e.currentTarget;
    try{
      await navigator.clipboard.writeText(qs('code').textContent);
      btn.textContent=english()?'Copied ✓':'已复制 ✓';
    }catch{
      const range=document.createRange();range.selectNodeContents(qs('code'));
      getSelection().removeAllRanges();getSelection().addRange(range);
      btn.textContent=english()?'Press ⌘C to copy':'请按 ⌘C 复制';
    }
    setTimeout(()=>btn.textContent=english()?btn.dataset.en:btn.dataset.zh,2500);
  });
})();

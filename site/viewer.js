// Reuse the desktop mesh. Dragging renders at lower density, idle costs no frames.
(() => {
  'use strict';
  const {add,sub,mul,cross,norm,lerp,project,frameFor,segmentMesh,rasterize,capsule,data} = window.aiddViewer;
  const {segments,contacts,atoms,bonds,ligandCount,residues}=data;
  const canvas=document.querySelector('#molecule'), ctx=canvas.getContext('2d');
  const pos=atoms.map(a=>a.slice(1,4)), lig=pos.slice(0,ligandCount);
  const center=mul(lig.reduce(add),1/ligandCount);
  const camera=frameFor(segments.flatMap(s=>s[1].map(p=>p.slice(0,3))),center);
  const meshes=segments.map(s=>segmentMesh(s[1],14,8,camera.center));
  const hbond=contacts.find(c=>c[0]==='hbond' && residues[c[1]][0]==='Met318');
  const shown=new Set();
  for(const [name,,,,start,n] of residues)if(['Met318','Asp381','Thr315','Glu286','Tyr253','Leu370'].includes(name)){
    for(let i=start;i<start+n;i++)shown.add(i);
  }
  const anchor=document.querySelector('#leader'),spot=document.querySelector('#spot');
  let matrix,pocket=false,drag=null,frameId=0;
  function rotate(pitch,yaw){
    const [x,y,z]=matrix;
    const u=norm(add(mul(x,Math.cos(yaw)),mul(z,Math.sin(yaw))));
    const v=norm(sub(mul(y,Math.cos(pitch)),mul(cross(u,y),Math.sin(pitch))));
    matrix=[u,v,norm(cross(u,v))];
  }
  function reset(){
    matrix=camera.frame;
    if(pocket){
      const along=norm(sub(lig[30],lig[4]));
      const u=norm(cross(along,matrix[2]));
      const x=norm(sub(mul(along,.9),mul(u,.48)));
      const z=norm(cross(x,sub(lig[22],lig[4])));
      matrix=[x,cross(z,x),z];rotate(.36,0);
    }else rotate(.08,.04);
    render();
  }
  function tint(frame,sc,quick){
    const {depth,rgba,w}=frame;
    const d=Math.max(2,Math.round(sc*1.15));
    const around=[d,-d,d*w,-d*w,d*(w+1),d*(w-1),-d*(w+1),-d*(w-1)];
    const clamp=x=>Math.max(0,Math.min(1,x));
    const colors=[[39,97,167],[64,181,212],[77,220,181],[159,239,204]];
    for(let i=0;i<depth.length;i++){
      const z=depth[i];
      if(z===-Infinity)continue;
      let oc=0;
      if(!quick)for(const delta of around){
        const diff=depth[i+delta]-z;
        if(diff>sc*.65&&diff<sc*11)oc++;
      }
      const p=i*4,light=rgba[p]/169;
      const f=clamp(.5+z/(sc*55));
      const k=clamp(f*.54+.41*(1-Math.floor(i/w)/w)+.03)*2.999;
      const j=k|0;
      const a=(.66+.41*f)*(1-.055*oc);
      const spec=Math.max(0,light-.86)*125;
      for(let c=0;c<3;c++){
        const color=colors[j][c]+(colors[j+1][c]-colors[j][c])*(k-j);
        rgba[p+c]=a*(color*light+spec)+(c===2?10:1);
      }
    }
  }
  function render(){
    const quick=!!drag;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const density=quick?Math.min(1,510/width):Math.min(2.5,1700/width);
    const w=canvas.width=Math.round(width*density),h=canvas.height=Math.round(height*density);
    const img=ctx.createImageData(w,h);
    const frame={w,h,rgba:img.data,depth:new Float32Array(w*h).fill(-Infinity)};
    const sc=Math.min(w,h)/(pocket?24:camera.radius*1.87);
    const toScreen=p=>{
      const [x,y,z]=project(sub(p,pocket?center:camera.center),matrix);
      return [w*.5+x*sc,h*.5-y*sc,z*sc];
    };
    if(!pocket){
      for(const mesh of meshes)rasterize(mesh,matrix,frame,sc,[169,169,169],1);
      tint(frame,sc,quick);
      frame.depth.fill(-Infinity);
    }
    const points=pos.map(toScreen);
    const color=i=>({7:[93,141,255],8:[253,98,87],16:[255,217,100]})[atoms[i][0]] ||
      (i<ligandCount?[255,176,65]:[92,186,175]);
    for(const [a,b] of bonds){
      const drug=a<ligandCount&&b<ligandCount;
      if(!drug&&(!pocket||!shown.has(a)||!shown.has(b)))continue;
      const u=points[a],v=points[b],m=lerp(u,v,.5);
      const r=sc*(pocket?(drug ? .18 : .115):.285);
      capsule(frame,u,m,r,color(a));capsule(frame,m,v,r,color(b));
    }
    points.forEach((p,i)=>{
      if(i<ligandCount||(pocket&&shown.has(i)))capsule(frame,p,p,sc*(pocket?(i<ligandCount ? .345 : .20):.47),color(i));
    });
    if(pocket){
      for(const [kind,,a,b] of contacts){
        if(kind!=='hbond'||!shown.has(b))continue;
        for(let j=1;j<=6;j++){
          const point=lerp(points[a],points[b],j/7);
          capsule(frame,point,point,.062*sc,[189,246,255]);
        }
      }
    }
    ctx.putImageData(img,0,0);
    const p=pocket?lerp(points[hbond[2]],points[hbond[3]],.5):points[12];
    const x=p[0]/w*1000,y=p[1]/h*1000;
    anchor.setAttribute('points',x+','+y+(pocket?' 156,720 85,720':' 795,241 875,241'));
    spot.setAttribute('cx',x);spot.setAttribute('cy',y);
  }
  const queue=()=>{if(!frameId)frameId=requestAnimationFrame(()=>{frameId=0;render()})};
  canvas.addEventListener('pointerdown',e=>{
    if(drag||e.button!==0)return;
    drag=e;canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.pointerId!==e.pointerId)return;
    rotate((e.clientY-drag.clientY)*.01,(e.clientX-drag.clientX)*.01);
    drag=e;queue();
  });
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag?.pointerId===e.pointerId){drag=null;queue()}
  });
  canvas.addEventListener('keydown',e=>{
    const d={ArrowUp:[-.14,0],ArrowDown:[.14,0],ArrowLeft:[0,-.14],ArrowRight:[0,.14]}[e.key];
    if(d){e.preventDefault();rotate(...d);queue()}else if(e.key==='Home')reset();
  });
  document.querySelector('#reset').addEventListener('click',reset);
  canvas.addEventListener('dblclick',reset);
  const molecule=document.querySelector('.scene');
  const buttons=document.querySelectorAll('[data-view]');
  buttons.forEach(b=>b.addEventListener('click',()=>{
    pocket=b.dataset.view==='pocket';
    molecule.classList.toggle('close',pocket);
    buttons.forEach(other=>other.setAttribute('aria-pressed',other===b));
    reset();
  }));
  reset();new ResizeObserver(queue).observe(canvas);
})();

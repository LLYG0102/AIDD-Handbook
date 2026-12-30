// Experimental coordinates, in Å. A view is a rigid transform, never a refit
// of the ligand. All modes use the same fixed pivot and initial magnification.
(() => {
  'use strict';
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=p=>{const r=Math.hypot(...p)||1;return p.map(v=>v/r)};
  const project=(basis,p)=>basis.map(axis=>dot(axis,p));
  const delta2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;

  // Sample viewing directions once. Penalise foreshortening, projected atom
  // collisions and atoms sitting on top of unrelated ligand bonds.
  function camera(ligand,edges,metals,pairs,atoms){
    let best=-Infinity,basis;
    for(let k=0;k<76;k++){
      const z=(k+.5)/76, r=Math.sqrt(1-z*z), t=k*2.39996323;
      const n=[r*Math.cos(t),r*Math.sin(t),z];
      const u=unit(cross(n,[0,0,1])),v=cross(n,u);
      const xy=ligand.map(p=>[dot(p,u),dot(p,v)]);
      let score=0,xx=0,yy=0,xySum=0;
      for(let i=0;i<xy.length;i++){
        const a=xy[i];
        xx+=a[0]*a[0];yy+=a[1]*a[1];xySum+=a[0]*a[1];
        for(let j=0;j<i;j++)score-=3*Math.max(0,1-delta2(a,xy[j])/1.1)**2;
      }
      for(const [i,j] of edges){
        const a=xy[i],b=xy[j],m=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
        score-=Math.max(0,1.1-delta2(a,b))*2;
        for(let l=0;l<xy.length;l++)if(l!==i&&l!==j)score-=Math.max(0,1-delta2(xy[l],m)/.39);
      }
      // Avoid projecting a nearby metal onto a ligand atom.
      for(const metal of metals){
        const pt=[dot(metal,u),dot(metal,v)];
        score-=7*Math.max(0,3.5-Math.min(...xy.map(a=>delta2(pt,a))));
      }
      // Prefer a view with legible projected contact vectors. Keep the
      // measured 3D distances and the coordinates of both endpoints intact.
      for(const [kind,,i,j,d] of pairs){
        const p=[dot(atoms[j],u),dot(atoms[j],v)];
        const fraction=Math.sqrt(delta2(xy[i],p))/d;
        const weight=kind==='hydrophobic'?.5:3;
        const deficit=Math.max(0,.74-fraction);
        score-=weight*6*deficit*deficit;
        for(const a of xy)score-=weight*.62*Math.max(0,1.2-delta2(p,a));
      }
      score+=.038*(xx+yy);
      if(score<=best)continue;
      best=score;
      // Orient the long axis diagonally to leave space for labels in corners.
      const a=.5*Math.atan2(2*xySum,xx-yy)-.55;
      const x=u.map((val,i)=>val*Math.cos(a)+v[i]*Math.sin(a));
      basis=[x,cross(n,x),n];
    }
    return basis;
  }

  function chooseNeighbors(model,points,radius){
    const {ligandCount:count,residues}=model,focus=[];
    const candidates=residues.map(([, ,key,dist,start,length,lig,end],j)=>{
      const contact=points[end];
      let obstruction=0,edge=0;
      for(let i=start;i<start+length;i++){
        const a=points[i];
        for(let l=0;l<count;l++)obstruction+=Math.max(0,1-delta2(a,points[l])/1.0);
        edge+=Math.max(0,Math.max(Math.abs(a[0]),Math.abs(a[1]))-radius*.95);
      }
      const separation=Math.sqrt(delta2(contact,points[lig]));
      const score=(key?0:50)-dist-.052*j-.54*obstruction-.7*edge
        -1.2*Math.max(0,.84*dist-separation)+(j===0?.9:0);
      return {score,contact};
    });
    while(focus.length<Math.min(4,residues.length)){
      let chosen=-1,top=-Infinity;
      candidates.forEach(({score,contact},j)=>{
        if(focus.includes(j))return;
        const d=focus.reduce((min,k)=>Math.min(min,Math.sqrt(delta2(contact,candidates[k].contact))),radius);
        const value=score+Math.min(d,8)*.46;
        if(value>top){top=value;chosen=j}
      });
      focus.push(chosen);
    }
    return focus.sort((a,b)=>a-b);
  }
  window.pocketGeometry=(model,pairs=[])=>{
    const {atoms,bonds,ligandCount:count}=model;
    const ligand=atoms.slice(0,count);
    const center=[1,2,3].map(k=>ligand.reduce((s,a)=>s+a[k],0)/count);
    const centered=atoms.map(a=>center.map((c,k)=>a[k+1]-c));
    const axes=camera(centered.slice(0,count),bonds.filter(([i,j])=>i<count&&j<count),centered.filter((p,i)=>i>=count&&atoms[i][0]===30),pairs,centered);
    const points=centered.map(p=>project(axes,p));
    const size=Math.max(...points.slice(0,count).map(p=>Math.hypot(...p)));
    const margin=Math.max(6.3,size+3.55,1.3*size);
    const focus=chooseNeighbors(model,points,margin);
    let radius=margin;
    for(const j of focus){
      const [,,,,i,n]=model.residues[j];
      for(const [x,y] of points.slice(i,i+n))radius=Math.max(radius,Math.max(Math.abs(x),Math.abs(y))+.68);
    }
    return {points,radius:Math.min(radius,margin*1.11),focus};
  };
})();
// A local pocket consists of discrete experimental residues, not a complete
// protein. Render only the deposited fragments and offer a translucent view
// of the union of their van der Waals spheres.
(() => {
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const mix=(a,b,t)=>a.map((v,k)=>v*(1-t)+b[k]*t);
  const palette={6:[36,206,172],7:[65,143,253],8:[248,87,94],9:[133,229,167],15:[239,145,47],
    16:[247,187,48],17:[109,203,91],30:[179,139,245],35:[202,101,65],53:[175,100,211]};
  const vdw={6:1.7,7:1.55,8:1.52,16:1.8,30:1.39};


  // Compute a soft relief from the front envelope of the pocket. This is a
  // translucent guide to shape, not an inferred solvent-excluded surface.
  function surface(layer,ctx,screen,model,w,h,scale,dark){
    const step=Math.max(1,Math.ceil(Math.max(w,h)/750));
    const cols=Math.ceil(w/step),rows=Math.ceil(h/step);
    const z=new Float32Array(cols*rows).fill(-Infinity);
    for(let i=model.ligandCount;i<screen.length;i++){
      const [x,y,d]=screen[i].map(v=>v/step);
      const r=(vdw[model.atoms[i][0]]||1.7)*scale/step;
      for(let j=Math.max(0,Math.floor(y-r));j<Math.min(rows,y+r);j++){
        for(let k=Math.max(0,Math.floor(x-r));k<Math.min(cols,x+r);k++){
          const t=r*r-(k-x)**2-(j-y)**2;
          if(t>=0)z[j*cols+k]=Math.max(z[j*cols+k],d+Math.sqrt(t));
        }
      }
    }
    if(layer.width!==cols||layer.height!==rows){layer.width=cols;layer.height=rows}
    const c=layer.getContext("2d"),img=c.createImageData(cols,rows);
    const base=dark?[147,188,212]:[104,148,181];
    for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
      const i=y*cols+x;
      if(!isFinite(z[i]))continue;
      const dx=clamp(z[i+1]-z[i-1],-6,6),dy=clamp(z[i+cols]-z[i-cols],-6,6);
      const light=(1.48+.38*dx+.56*dy)/Math.hypot(dx,dy,2)||0;
      const a=.55+.55*Math.max(0,light);
      for(let k=0;k<3;k++)img.data[i*4+k]=base[k]*a;
      const falloff=clamp(14*Math.min(x/cols,1-x/cols,y/rows,1-y/rows),0,1);
      img.data[i*4+3]=(dark?85:64)*falloff;
    }
    c.putImageData(img,0,0);
    ctx.drawImage(layer,0,0,w,h);
  }

  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const rectDistance=([x,y],r)=>Math.hypot(x-clamp(x,r.x,r.x+r.w),y-clamp(y,r.y,r.y+r.h));

  // Use the wide search only on first placement. During rotation, translate
  // with the same atom and allow a small local correction to avoid collisions.
  // The correction depends on motion, not frame rate or pointer state.
  function* labelPositions(track,ax,ay,rw,rh,travel){
    if(!track){
      for(const offset of [23,43,65,88])for(let k=0;k<16;k++){
        const t=k*Math.PI/8;
        yield [ax+Math.cos(t)*(rw/2+offset),ay+Math.sin(t)*(rh/2+offset)];
      }
      return;
    }
    const x=ax+track.dx,y=ay+track.dy;
    yield [x,y];
    if(!travel)return;
    const towardX=track.restX-track.dx,towardY=track.restY-track.dy;
    const fraction=Math.min(1,travel/(Math.hypot(towardX,towardY)||1));
    yield [x+towardX*fraction,y+towardY*fraction];
    for(let k=0;k<8;k++){
      const t=k*Math.PI/4;
      yield [x+Math.cos(t)*travel,y+Math.sin(t)*travel];
    }
  }

  // Two moving labels can close a gap faster than either can steer alone.
  // Share the shortest separating motion, stopping at the viewport edges.
  function separateLabels(placed,w,h,pad){
    const gap=5;
    for(let pass=0;pass<8;pass++){
      let moved=false;
      for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){
        const a=placed[i],b=placed[j];
        const dx=Math.min(a.x+a.w-b.x,b.x+b.w-a.x)+gap;
        const dy=Math.min(a.y+a.h-b.y,b.y+b.h-a.y)+gap;
        if(Math.min(dx,dy)<.01)continue;
        const [axis,size,limit,need]=dx<dy?['x','w',w,dx]:['y','h',h,dy];
        const [lo,hi]=a[axis]<b[axis]?[a,b]:[b,a];
        const room=limit-pad-hi[axis]-hi[size];
        const shift=Math.min(lo[axis]-pad,Math.max(need*.5,need-room));
        lo[axis]-=shift;
        hi[axis]+=Math.min(room,need-shift);
        moved=true;
      }
      if(!moved)break;
    }
  }

  // Labels use CSS pixels so the text stays readable on Retina and on resize.
  function annotate(ctx,screen,model,indices,active,dark,w,h,small,state,origin){
    const layout=state.labelLayout;
    const groupKey=[state.mode,state.filter,small,Math.round(w),Math.round(h)].join(':');
    if(layout.key!==groupKey){
      layout.key=groupKey;
      layout.tracks.clear();
    }
    // Panning translates every atom equally. Only deformation of the
    // projection due to rotation or zoom should trigger label avoidance.
    const previous=layout.screen;
    let travel=0;
    if(previous){
      const dx=origin[0]-layout.origin[0],dy=origin[1]-layout.origin[1];
      for(let i=0;i<screen.length&&travel<14;i++){
        travel=Math.max(travel,Math.hypot(screen[i][0]-previous[i][0]-dx,screen[i][1]-previous[i][1]-dy));
      }
      travel=Math.min(14,travel);
    }
    layout.screen=screen;
    layout.origin=origin;
    const edge=j=>state.contactByIndex.get(j);
    const tint=j=>edge(j)?state.types[edge(j)[0]].ink[dark?0:1]:null;
    const ligand=screen.slice(0,model.ligandCount);
    const avoid=new Set(indices);
    if(active>=0)avoid.add(active);
    const busy=Array(screen.length).fill(false);
    for(const j of avoid){
      const [,,,,start,count]=model.residues[j];
      busy.fill(true,start,start+count);
    }
    const obstacles=screen.filter((p,i)=>busy[i]);
    for(const [i,j] of model.bonds){
      if(!busy[i]&&i>=model.ligandCount)continue;
      const a=screen[i],b=screen[j];
      (busy[i]?obstacles:ligand).push([(a[0]+b[0])*.5,(a[1]+b[1])*.5]);
    }
    const placed=[],pad=5;
    const boxes=[];
    const order=active>=0?[active,...indices.filter(j=>j!==active)]:indices;
    const showDistances=indices.length>0&&(!small||state.mode===3);
    // Dashes illustrate distances only. Trim them at the two heavy atoms.
    if(showDistances&&active<0){
      ctx.save();ctx.lineWidth=state.mode===3?1.9:1.35;ctx.lineCap='round';
      for(const j of indices){
        const pair=edge(j);
        ctx.strokeStyle=tint(j)||(dark?'#e1b66dc7':'#a16921bf');
        ctx.setLineDash(pair?.[0]==='hydrophobic'?[1,4]:[4,4]);
        const p=screen[pair?.[2]??model.residues[j][6]],q=screen[pair?.[3]??model.residues[j][7]];
        const length=dist(p,q);
        if(length<4)continue;
        const f=clamp((small?4:7)/length,.08,.28);
        ctx.beginPath();ctx.moveTo(p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f);
        ctx.lineTo(q[0]+(p[0]-q[0])*f,q[1]+(p[1]-q[1])*f);ctx.stroke();
      }
      ctx.restore();
    }
    for(const index of order){
      const [name,chain,,nearest,start,length,u0,end0]=model.residues[index];
      const pair=edge(index);
      const [u,end,distance]=pair?pair.slice(2,5):[u0,end0,nearest];
      const isHot=index===active;
      const target=screen[end];
      const group=screen.slice(start,start+length);
      const visible=group.filter(([x,y])=>x>4&&x<w-4&&y>4&&y<h-4);
      if(!visible.length)continue;
      const repeated=model.residues.some((item,j)=>j!==index&&item[0]===name);
      const text=((isHot||repeated)&&chain?chain+' ':'')+name+((isHot||showDistances&&!small)?'  '+distance.toFixed(pair?2:1)+' Å':'');
      ctx.font='600 '+(small?11.5:13)+'px -apple-system, sans-serif';
      const rw=Math.ceil(ctx.measureText(text).width)+16,rh=small?21:24;
      // Keep label leaders attached to their original exposed atoms. The
      // contact lines below always use the measured atom pair independently.
      const track=layout.tracks.get(index);
      let anchor;
      if(track)anchor=screen[track.atom];
      else{
        const center=[0,1].map(k=>visible.reduce((s,p)=>s+p[k],0)/visible.length);
        let highest=-Infinity;
        for(const a of visible){
          const score=Math.min(24,...ligand.map(b=>dist(a,b)))+.18*dist(a,[w/2,h/2])
            -.06*dist(a,center)-.034*dist(a,target);
          if(score>highest){highest=score;anchor=a}
        }
      }
      const [ax,ay]=anchor;
      let best=Infinity,box;
      for(const [cx,cy] of labelPositions(track,ax,ay,rw,rh,travel)){
        const x=clamp(cx-rw/2,pad,w-rw-pad);
        const y=clamp(cy-rh/2,pad,h-rh-pad);
        const r={x,y,w:rw,h:rh},length=rectDistance(anchor,r);
        const lx=x+rw/2-ax,ly=y+rh/2-ay;
        let penalty=Math.max(0,16-length)*13;
        if(track){
          penalty+=Math.hypot(lx-track.restX,ly-track.restY)+.4*Math.hypot(lx-track.dx,ly-track.dy);
        }else{
          penalty+=length-.38*dist([x+rw/2,y+rh/2],[w/2,h/2]);
          for(const p of group){
            const projection=((p[0]-ax)*lx+(p[1]-ay)*ly)/(lx*lx+ly*ly||1);
            if(projection>.04&&projection<1)
              penalty+=Math.max(0,7-Math.hypot(p[0]-ax-projection*lx,p[1]-ay-projection*ly))*4;
          }
        }
        for(const o of placed){
          const overlap=Math.min(o.x+o.w-x,x+rw-o.x,o.y+o.h-y,y+rh-o.y);
          penalty+=Math.max(0,overlap+6)*500;
        }
        for(const p of ligand)penalty+=Math.max(0,16-rectDistance(p,r))*18;
        for(const p of obstacles)penalty+=Math.max(0,10-rectDistance(p,r))*15;
        if(penalty<best){best=penalty;box=r}
      }
      if(!track){
        const dx=box.x+rw/2-ax,dy=box.y+rh/2-ay;
        layout.tracks.set(index,{atom:screen.indexOf(anchor),dx,dy,restX:dx,restY:dy});
      }
      placed.push(box);
      const ink=tint(index)||(isHot?(dark?'#ffcb76':'#9f5909'):(dark?'#cadbe8':'#39576d'));
      boxes.push({index,box,text,ink,isHot,u,end});
    }
    separateLabels(placed,w,h,pad);
    for(const {index,box,ink,isHot,u,end} of boxes){
      const {x,y,w:rw,h:rh}=box;
      const track=layout.tracks.get(index);
      const [ax,ay]=screen[track.atom];
      track.dx=x+rw/2-ax;
      track.dy=y+rh/2-ay;
      ctx.beginPath();
      ctx.moveTo(ax,ay);ctx.lineTo(clamp(ax,x+3,x+rw-3),clamp(ay,y+3,y+rh-3));
      ctx.lineWidth=isHot?1.45:1;ctx.strokeStyle=ink;ctx.globalAlpha=.59;ctx.stroke();ctx.globalAlpha=1;
      if(isHot){
        const a=screen[u],b=screen[end];
        const line=()=>{ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke()};
        ctx.setLineDash([4,3]);ctx.lineCap='round';
        ctx.lineWidth=3.5;ctx.strokeStyle=dark?'#1b212aab':'#ffffffce';line();
        ctx.lineWidth=1.9;ctx.strokeStyle=ink;line();ctx.setLineDash([]);
        for(const p of [a,b]){
          ctx.beginPath();ctx.arc(p[0],p[1],3,0,Math.PI*2);
          ctx.fillStyle=ink;ctx.fill();
          ctx.strokeStyle=dark?'#513509':'white';ctx.lineWidth=1;ctx.stroke();
        }
      }
    }
    for(const {box:r,text,ink,isHot} of boxes){
      ctx.beginPath();ctx.roundRect(r.x,r.y,r.w,r.h,7);
      ctx.fillStyle=isHot?(dark?'#122532':'#ffffff'):(dark?'#263949f5':'#f6fbfffa');
      ctx.fill();ctx.strokeStyle=isHot?ink:(dark?'#486174':'#c9d7df');ctx.lineWidth=1;ctx.stroke();
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;
      ctx.fillText(text,r.x+r.w/2,r.y+r.h/2+.5);
    }
    return boxes;
  }

  window.makePocketScene=(view,canvas,model)=>{
    const {atoms,bonds,ligandCount:count,residues}=model;
    const id=[model.pid,model.lig,model.chain,model.num].join(':');
    const geometry=window.pocketGeometry(model,chemistry.contacts[id]);
    const owner=atoms.map(()=>-1);
    residues.forEach((r,j)=>owner.fill(j,r[4],r[4]+r[5]));
    const state=window.complexView(view,canvas,model,geometry);
    state.labelLayout={tracks:new Map()};
    let boxes=[],probes=[],hover=-1,startPoint=null;
    const highlight=view.highlight;
    const ligandLayer=document.createElement('canvas'),ligandCtx=ligandLayer.getContext('2d');
    const shell=document.createElement('canvas');
    const relative=e=>{
      const rect=canvas.getBoundingClientRect();
      return [e.clientX-rect.left,e.clientY-rect.top];
    };
    canvas.addEventListener('pointerdown',e=>{startPoint=e.button===0&&!e.ctrlKey?relative(e):null});
    canvas.addEventListener('click',e=>{
      const p=relative(e);
      if(e.button===0&&!e.ctrlKey&&state.full&&startPoint&&dist(p,startPoint)<4&&state.ribbon?.overLigand(...p))view.selectRange(false);
      startPoint=null;
    });
    function hoverAt(e){
      if(state.dragging||e.buttons)return;
      if(state.full){
        canvas.style.cursor=state.ribbon?.overLigand(...relative(e))?'pointer':'grab';return;
      }
      const rect=canvas.getBoundingClientRect(),pt=[e.clientX-rect.left,e.clientY-rect.top];
      const hit=boxes.find(({box:b})=>rectDistance(pt,b)<=(hover===-1?0:3));
      let nearest=8,near=-1;
      for(const a of probes){
        const d=dist(a,pt);
        if(d<nearest){nearest=d;near=a[2]}
      }
      const i=hit?.index??near;
      if(hover===i)return;
      hover=i;
      highlight(i);
    }
    canvas.addEventListener('pointermove',hoverAt);
    canvas.addEventListener('pointerdown',()=>{hover=-1;highlight(-1)});
    canvas.addEventListener('pointerleave',()=>{if(hover!==-1){hover=-1;highlight(-1)}});
    const themeWatch=new MutationObserver(()=>view.refresh?.());
    themeWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    const media=matchMedia('(prefers-color-scheme: dark)');
    const onScheme=()=>view.refresh?.();
    media.addEventListener('change',onScheme);
    return {
      geometry,state,
      resetLabels(){state.labelLayout={tracks:new Map()}},
      dispose(){state.dispose();themeWatch.disconnect();media.removeEventListener('change',onScheme)},
      paint(ctx,frame,screen,scale,density,capsule,im){
        const {w,h,depth}=frame;
        const scheme=getComputedStyle(view).colorScheme;
        const dark=scheme==='dark'||(scheme.includes('dark')&&media.matches);
        const {full,mode,ribbon,labels,selected,focus}=state;
        if(full){
          if(ribbon)ribbon.paint(ctx,frame,im,density,capsule,dark,state.quick,labels);
          else ctx.clearRect(0,0,w,h);
          return;
        }
        const small=w/density<365||h/density<300;
        const shown=new Set(focus);
        if(selected>=0)shown.add(selected);
        const allResidues=mode===1;
        const base=dark?[160,183,204]:[104,132,156];
        const hot=dark?[255,183,71]:[225,133,28];
        const colors=atoms.map(([n],i)=>{
          const c=palette[n]||base;
          if(i<count||n===30)return c;
          if(owner[i]===selected)return n===6?hot:c;
          const strength=shown.has(owner[i])?.66:.34;
          return n===6?base:mix(base,c,strength);
        });
        const strong=i=>i<count||owner[i]===selected||atoms[i][0]===30;
        const visible=i=>i<count||allResidues||shown.has(owner[i]);
        // Render protein and ligand into independent depth buffers. The
        // semi-transparent protein must not hide the ligand scaffold.
        const render=ligand=>{
          depth.fill(-Infinity);
          im.data.fill(0);
          for(const [i,j] of bonds){
            if((i<count)!==ligand||!visible(i))continue;
            const a=screen[i],b=screen[j],m=a.map((v,k)=>(v+b[k])*.5);
            const width=scale*(ligand?.164:strong(i)?.14:shown.has(owner[i])?.102:.078);
            capsule(frame,a,m,width,colors[i]);capsule(frame,m,b,width,colors[j]);
          }
          for(let i=ligand?0:count;i<(ligand?count:atoms.length);i++){
            if(!visible(i))continue;
            const n=atoms[i][0],p=screen[i],r=ligand?([15,16,17,35,53].includes(n)?.43:.36):n===30?.56:strong(i)?.256:shown.has(owner[i])?.195:.14;
            capsule(frame,p,p,r*scale,colors[i]);
          }
        };
        if(ligandLayer.width!==w||ligandLayer.height!==h){ligandLayer.width=w;ligandLayer.height=h}

        ctx.save();
        render(false);
        // Keep distant fragments quieter without removing their element hues.
        for(let i=0;i<depth.length;i++){
          if(depth[i]===-Infinity)continue;
          const z=depth[i]/scale;
          const x=i%w,y=Math.floor(i/w);
          const edge=clamp(Math.min(x,w-x,y,h-y)/(density*13),0,1);
          im.data[i*4+3]=edge*clamp((allResidues?169:215)+z*7,110,244);
        }
        ctx.putImageData(im,0,0);
        if(mode===2){
          ctx.globalCompositeOperation='destination-over';
          surface(shell,ctx,screen,model,w,h,scale,dark);
          ctx.globalCompositeOperation='source-over';
        }
        render(true);
        ligandCtx.putImageData(im,0,0);
        ctx.shadowColor=dark?'#050f18b5':'#2d455454';
        ctx.shadowBlur=5*density;ctx.shadowOffsetY=2*density;
        ctx.drawImage(ligandLayer,0,0);ctx.restore();
        const coords=screen.map(([x,y])=>[x/density,y/density]);
        probes=[];
        for(let i=count;i<screen.length;i++)if(visible(i))probes.push([...coords[i],owner[i]]);
        ctx.save();ctx.scale(density,density);
        const origin=[frame.originX/density,frame.originY/density];
        boxes=annotate(ctx,coords,model,labels?focus:[],selected,dark,w/density,h/density,small,state,origin);
        ctx.restore();
      }
    };
  };
})();

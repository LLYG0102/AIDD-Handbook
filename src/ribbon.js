// Protein cartoons are built directly from deposited Cα and carbonyl positions.
// Every segment has its own moving frame. No curve crosses a gap or a chain end.
(() => {
  'use strict';
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const length=a=>Math.sqrt(dot(a,a));
  const norm=a=>mul(a,1/(length(a)||1));
  const lerp=(a,b,f)=>add(mul(a,1-f),mul(b,f));
  const clamp=(a,l,h)=>Math.min(h,Math.max(l,a));
  const perpendicular=(axis,v)=>{
    const u=sub(v,mul(axis,dot(axis,v)));
    return length(u)>1e-5?norm(u):norm(cross(axis,Math.abs(axis[2])<.85?[0,0,1]:[0,1,0]));
  };
  const align=(u,v)=>dot(u,v)<0?mul(v,-1):v;
  const project=(p,m)=>[dot(m[0],p),dot(m[1],p),dot(m[2],p)];
  const chainColors=[[63,198,182],[111,161,225],[169,145,224],[219,143,140],[106,189,218],[185,185,124],[135,194,142]];
  const atomColors={6:[255,181,57],7:[79,139,250],8:[250,87,79],9:[152,230,156],16:[255,221,82],17:[132,217,102]};

  // Prefer broad projections with the selected ligand facing the camera.
  function frameFor(points,ligand){
    const mean=mul(points.reduce(add,[0,0,0]),1/points.length);
    const relative=points.map(p=>sub(p,mean));
    const offset=sub(ligand,mean);
    let best=-Infinity,frame;
    const sample=relative.filter((_,i)=>i%Math.max(1,Math.floor(points.length/450))===0);
    for(let k=0;k<52;k++){
      const z=(k+.5)/52,r=Math.sqrt(1-z*z);
      let n=[r*Math.cos(2.4*k),r*Math.sin(2.4*k),z];
      if(dot(offset,n)<0)n=mul(n,-1);
      const u=norm(cross(n,[0,0,1])),v=cross(n,u);
      let xx=0,yy=0,xy=0;
      for(const p of sample){
        const x=dot(p,u),y=dot(p,v);xx+=x*x;yy+=y*y;xy+=x*y;
      }
      const a=.5*Math.atan2(2*xy,xx-yy)-.68;
      const x=add(mul(u,Math.cos(a)),mul(v,Math.sin(a)));
      const m=[x,cross(n,x),n];
      const q=sample.map(p=>project(p,m)),l=project(offset,m);
      const lim=[0,1].map(i=>Math.max(...q.map(p=>Math.abs(p[i]))));
      const cover=q.reduce((s,p)=>s+(p[2]>l[2]+2&&Math.hypot(p[0]-l[0],p[1]-l[1])<6?1:0),0);
      const value=(Math.sqrt(Math.max(0,xx*yy-xy*xy))/sample.length)/(Math.max(...lim)**2+1)
        +.034*dot(norm(offset),n)-.003*cover;
      if(value>best){frame=m;best=value}
    }
    const projected=[...relative,offset].map(p=>project(p,frame));
    const bounds=[0,1,2].map(d=>projected.reduce(([lo,hi],p)=>[Math.min(lo,p[d]),Math.max(hi,p[d])],[Infinity,-Infinity]));
    const center=bounds.reduce((s,[lo,hi],i)=>add(s,mul(frame[i],(lo+hi)*.5)),mean);
    const radial=Math.max(...points.map(p=>length(sub(p,center))),length(sub(ligand,center)));
    return {frame,center,radius:Math.max(8,Math.max(radial*.87,...bounds.slice(0,2).map(([a,b])=>(b-a)/2))+4)};
  }

  function spline(a,b,c,d,t){
    const q=t*t,s=q*t;
    return [0,1,2].map(i=>.5*((2*b[i])+(c[i]-a[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*q+
      (-a[i]+3*b[i]-3*c[i]+d[i])*s));
  }
  // A rounded rectangular cross-section gives ribbons a broad face and a
  // distinct edge. Loop sections are circular. Strand tips taper to arrows.
  function segmentMesh(rows,sides,steps,center){
    const last=rows.length-1;
    if(!last)return null;
    const at=i=>clamp(i,0,last);
    const ca=rows.map(p=>sub(p,center));
    const ss=i=>i<0||i>last?'C':rows[i][6];
    const path=ca.map((v,i)=>{
      if(!i||i===last)return v;
      const amount=ss(i)==='E'?.64:ss(i)==='H'?.14:.26;
      return lerp(v,lerp(ca[i-1],ca[i+1],.5),amount);
    });
    const directions=[];
    for(let i=0;i<=last;i++){
      const tangent=norm(sub(path[at(i+1)],path[at(i-1)]));
      const oxygen=rows[i][3]==null?null:sub(rows[i].slice(3,6),rows[i]);
      let dir=oxygen||directions[i-1]||[0,1,0];
      if(ss(i)==='H'){
        // A local helix axis based on one turn on each side.
        const fst=at(i-2),snd=at(i+2);
        dir=sub(path[snd],path[fst]);
        if(oxygen)dir=add(norm(dir),mul(align(dir,norm(oxygen)),.38));
      }
      dir=perpendicular(tangent,dir);
      if(i)dir=align(directions[i-1],dir);
      directions.push(dir);
    }
    const axes=directions.map((v,i)=>{
      const axis=add(mul(v,2),add(align(v,directions[at(i-1)]),align(v,directions[at(i+1)])));
      return norm(axis);
    });
    const quantity=steps*last+1;
    const nodes=new Float32Array(quantity*sides*6);
    const circle=Array.from({length:sides},(_,j)=>{
      const a=(j+.5)*2*Math.PI/sides;
      return [Math.cos(a),Math.sin(a)];
    });
    let prev,offset=0;
    for(let step=0;step<quantity;step++){
      const i=Math.min(last-1,Math.floor(step/steps)),t=step/steps-i;
      const pos=s=>spline(path[at(i-1)],path[i],path[i+1],path[at(i+2)],s);
      const mid=pos(t),tangent=norm(sub(pos(t+.01),pos(t-.01)));
      let width=perpendicular(tangent,lerp(axes[i],align(axes[i],axes[i+1]),t));
      if(prev)width=align(prev,width);
      prev=width;
      const up=cross(tangent,width);
      const half=j=>ss(j)==='H'?1.18:ss(j)==='E'?1.21:.33;
      const f=t*t*(3-2*t);
      let a=half(i)*(1-f)+half(i+1)*f;
      let b=.33-.105*clamp((a-.33)/.85,0,1);
      if(ss(i)==='E'&&ss(i+1)!=='E'){
        a=t<.12?1.98:Math.max(.11,1.98*(1-t)/.88);
        if(step===(i+1)*steps-1)a=.13;
      }
      const flat=clamp((a-.36)*.9,0,.64);
      for(const [x,y] of circle){
        const fx=Math.sign(x)*Math.pow(Math.abs(x),1-flat);
        const fy=Math.sign(y)*Math.pow(Math.abs(y),1-flat);
        const normal=norm(add(mul(width,x*Math.pow(Math.abs(x),flat)/a),mul(up,y*Math.pow(Math.abs(y),flat)/b)));
        for(let k=0;k<3;k++)nodes[offset++]=mid[k]+width[k]*fx*a+up[k]*fy*b;
        for(let k=0;k<3;k++)nodes[offset++]=normal[k];
      }
    }
    return {nodes,sides,quantity,screen:new Float32Array(quantity*sides*4)};
  }

  function rasterize(mesh,axes,pixels,scale,base,brightness){
    const {w,h,rgba,depth,originX=w*.5,originY=h*.5}=pixels;
    const {nodes,screen,sides,quantity}=mesh;
    const [x,y,z]=axes;
    for(let j=0,q=0;j<nodes.length;j+=6){
      const a=nodes[j],b=nodes[j+1],c=nodes[j+2];
      const dx=nodes[j+3],dy=nodes[j+4],dz=nodes[j+5];
      const nx=x[0]*dx+x[1]*dy+x[2]*dz,ny=y[0]*dx+y[1]*dy+y[2]*dz,nz=z[0]*dx+z[1]*dy+z[2]*dz;
      screen[q++]=originX+scale*(a*x[0]+b*x[1]+c*x[2]);
      screen[q++]=originY-scale*(a*y[0]+b*y[1]+c*y[2]);
      screen[q++]=scale*(a*z[0]+b*z[1]+c*z[2]);
      const light=Math.max(0,-nx*.46+ny*.52+nz*.72);
      const spec=Math.max(0,-nx*.22+ny*.28+nz*.934);
      screen[q++]=(.39+.66*light+.29*spec**22)*brightness;
    }
    function triangle(i,j,k){
      const ax=screen[i],ay=screen[i+1];
      const bx=screen[j]-ax,by=screen[j+1]-ay,cx=screen[k]-ax,cy=screen[k+1]-ay;
      const det=bx*cy-by*cx;
      if(Math.abs(det)<.001)return;
      const left=Math.max(0,Math.floor(ax+Math.min(0,bx,cx)));
      const right=Math.min(w,Math.ceil(ax+Math.max(0,bx,cx)));
      const top=Math.max(0,Math.floor(ay+Math.min(0,by,cy)));
      const bottom=Math.min(h,Math.ceil(ay+Math.max(0,by,cy)));
      for(let y=top;y<bottom;y++){
        for(let x=left;x<right;x++){
          const u=x+.5-ax,v=y+.5-ay;
          const s=(u*cy-v*cx)/det;
          if(s<0||s>1)continue;
          const t=(v*bx-u*by)/det;
          if(t<0||s+t>1)continue;
          const p=y*w+x;
          const a=1-s-t,z=screen[i+2]*a+screen[j+2]*s+screen[k+2]*t;
          if(z<depth[p])continue;
          depth[p]=z;
          const light=screen[i+3]*a+screen[j+3]*s+screen[k+3]*t;
          rgba[4*p]=base[0]*light;rgba[4*p+1]=base[1]*light;rgba[4*p+2]=base[2]*light;rgba[4*p+3]=255;
        }
      }
    }
    for(let i=0;i<quantity-1;i++){
      for(let j=0;j<sides;j++){
        const a=4*(i*sides+j),b=4*(i*sides+(j+1)%sides),c=a+4*sides,d=b+4*sides;
        triangle(a,b,c);triangle(c,b,d);
      }
    }
    for(let k=1;k<sides-1;k++){
      const j=4*(quantity-1)*sides;
      triangle(0,k*4,(k+1)*4);triangle(j,j+k*4,j+(k+1)*4);
    }
  }
// Subtle screen-space occlusion separates crossing ribbons without outlines.
  function shade(frame,scale,radius,dark,quick){
    const {w,h,depth,rgba}=frame;
    const s=Math.max(2,Math.round(scale*1.3));
    const neighbors=[s,-s,w*s,-w*s,s*(w+1),s*(w-1),s*(1-w),-s*(1+w)];
    for(let i=0;i<depth.length;i++){
      const z=depth[i];
      if(z===-Infinity)continue;
      let occupied=0;
      if(!quick){
        for(const d of neighbors){
          const gap=depth[i+d]-z;
          if(gap>scale*.55&&gap<scale*10)occupied++;
        }
      }
      const f=clamp(z/(scale*radius),-1,1);
      const a=(.94+.13*f)*(1-.044*occupied);
      const p=4*i;
      for(let c=0;c<3;c++)rgba[p+c]=rgba[p+c]*a+(dark?6:15);
    }
  }

  const cache=new Map(),pending=new Map();
  window.receiveTrace=(pid,segments)=>{
    if(!pending.has(pid))return;
    cache.set(pid,segments);
    if(cache.size>6)cache.delete(cache.keys().next().value);
  };
  window.loadProteinTrace=pid=>{
    if(!/^[0-9A-Z]{4}$/.test(pid))return Promise.reject(Error('Bad entry ID'));
    if(cache.has(pid))return Promise.resolve(cache.get(pid));
    if(!pending.has(pid)){
      const script=document.createElement('script');
      const task=new Promise((ok,fail)=>{
        script.src='traces/'+pid+'.js';
        script.onload=script.onerror=()=>{
          pending.delete(pid);script.remove();
          if(cache.has(pid))ok(cache.get(pid));
          else fail(Error('Missing coordinates: '+pid));
        };
      });
      pending.set(pid,task);
      document.head.appendChild(script);
    }
    return pending.get(pid);
  };

  window.makeRibbon=(model,segments)=>{
    const chains=[...new Set(segments.map(s=>s[0]))];
    const binding=[...new Set(model.residues.filter(r=>r[2]&&chains.includes(r[1])).map(r=>r[1]))];
    const primary=binding.includes(model.chain)?model.chain:binding[0]??chains[0];
    const parts=segments.map(([chain,rows])=>({chain,rows}));
    const colors=new Map([primary,...chains.filter(k=>k!==primary)].map((k,i)=>[k,chainColors[i%chainColors.length]]));
    const lig=model.atoms.slice(0,model.ligandCount).map(a=>a.slice(1,4));
    const target=mul(lig.reduce(add,[0,0,0]),1/lig.length);
    const total=parts.reduce((s,p)=>s+p.rows.length,0);
    let matrix,zoom,selected,camera,meshes,hit,labelPose;
    const focus=chain=>{
      selected=chain;
      const data=parts.filter(s=>chain===null||chain===s.chain);
      const points=data.flatMap(s=>s.rows.map(row=>row.slice(0,3)));
      camera=frameFor(points,target);
      const steps=points.length>3800?2:points.length>1800?3:5;
      const sides=steps===5?10:8;
      meshes=data.map(({chain:k,rows})=>({
        mesh:segmentMesh(rows,sides,steps,camera.center),color:colors.get(k),chain:k,
        single:rows.length===1?sub(rows[0],camera.center):null
      }));
      reset();
    };
    const pan={x:0,y:0};
    const reset=()=>{matrix=camera.frame.map(q=>q.slice());zoom=1;pan.x=pan.y=0;labelPose=null};
    const rotate=(pitch,yaw)=>{
      const [x,y,z]=matrix;
      const newX=add(mul(x,Math.cos(yaw)),mul(z,Math.sin(yaw)));
      const dz=cross(newX,y);
      const newY=sub(mul(y,Math.cos(pitch)),mul(dz,Math.sin(pitch)));
      matrix=[norm(newX),norm(newY),norm(cross(newX,newY))];
    };
    const screen=(p,sc,originX,originY)=>{
      const [x,y,z]=project(p,matrix);
      return [originX+x*sc,originY-y*sc,z*sc];
    };
    focus(null);
    return {
      chains,colors,primary,binding,total,focus,rotate,reset,pan,
      get chain(){return selected},
      magnify(f){zoom=clamp(zoom*f,.45,5)},
      overLigand(x,y){
        return hit&&((x>=hit.x&&x<hit.x+hit.w&&y>=hit.y&&y<hit.y+hit.h)||
          hit.points.some(p=>Math.hypot(p[0]-x,p[1]-y)<10));
      },
      paint(ctx,frame,image,density,capsule,dark,quick,labels){
        const {w,h,depth,rgba,originX=w*.5,originY=h*.5}=frame;
        const sc=.97*zoom*Math.min(w,h)/(2*camera.radius);
        depth.fill(-Infinity);rgba.fill(0);
        for(const {mesh,color,chain,single} of meshes){
          const light=chain===primary?1.05:.91;
          if(mesh)rasterize(mesh,matrix,frame,sc,color,light);
          else if(single){
            const a=screen(single,sc,originX,originY);capsule(frame,a,a,sc*.4,color);
          }
        }
        shade(frame,sc,camera.radius,dark,quick);
        hit=null;
        if(selected!==null&&!binding.includes(selected)){ctx.putImageData(image,0,0);return}
        // Project the bound ligand over the cartoon so a buried site stays
        // identifiable. Depth within the ligand remains physically ordered.
        const points=lig.map(p=>screen(sub(p,camera.center),sc,originX,originY));
        depth.fill(-Infinity);
        const color=i=>atomColors[model.atoms[i][0]]||atomColors[6];
        const rad=clamp(.38*sc,1.5*density,7*density);
        for(const [i,j] of model.bonds){
          if(i>=points.length||j>=points.length)continue;
          const a=points[i],b=points[j],m=lerp(a,b,.5);
          capsule(frame,a,m,rad*.67,color(i));capsule(frame,m,b,rad*.67,color(j));
        }
        points.forEach((a,i)=>capsule(frame,a,a,rad*1.18,color(i)));
        ctx.putImageData(image,0,0);
        const loc=points.map(p=>mul(p,1/density));
        const center=mul(loc.reduce(add,[0,0,0]),1/loc.length);
        const [cx,cy]=center;
        const cw=w/density,ch=h/density;
        hit={points:loc,x:-1,y:-1,w:0,h:0};
        if(!labels||cx<0||cx>cw||cy<0||cy>ch)return;
        const label=model.lig+'  ›';
        ctx.save();ctx.scale(density,density);
        ctx.font='bold 13px -apple-system,sans-serif';
        const rw=Math.ceil(ctx.measureText(label).width)+21,rh=25;
        const spread=Math.max(...loc.map(a=>length(sub(a,center))));
        // Choose a clear side and a ligand atom once per chain/camera reset.
        // The backing resolution changes during drags, so keep the pose in
        // CSS pixels and apply it to the current orthographic projection.
        const place=({dx,dy,gap})=>({
          x:clamp(cx+dx*(spread+gap)-rw/2,5,cw-rw-5),
          y:clamp(cy+dy*(spread+gap)-rh/2,5,ch-rh-5)
        });
        if(!labelPose){
          let min=Infinity;
          for(let step=0;step<16;step++){
            const angle=step*2.4;
            const pose={dx:Math.cos(angle),dy:Math.sin(angle),gap:51+step*2};
            const {x,y}=place(pose);
            let score=.04*(spread+pose.gap)+Math.max(0,spread+27-Math.hypot(x+rw/2-cx,y+rh/2-cy))*4;
            for(let u=x;u<x+rw;u+=4)for(let v=y;v<y+rh;v+=4)
              if(rgba[4*(Math.floor(v*density)*w+Math.floor(u*density))+3])score++;
            if(score<min){min=score;labelPose=pose}
          }
          const {x,y}=place(labelPose);
          const distance=p=>Math.hypot(p[0]-x-rw*.5,p[1]-y-rh*.5);
          labelPose.atom=loc.reduce((i,p,j)=>distance(p)<distance(loc[i])?j:i,0);
        }
        Object.assign(hit,place(labelPose),{w:rw,h:rh});
        const tx=hit.x+rw*.5,ty=hit.y+rh*.5;
        const anchor=loc[labelPose.atom];
        ctx.lineWidth=1.35;ctx.strokeStyle=dark?'#ffd48d':'#9b5b18';
        ctx.beginPath();ctx.moveTo(anchor[0],anchor[1]);ctx.lineTo(tx,ty);ctx.stroke();
        ctx.fillStyle=dark?'#382e21':'#fff4d8';
        ctx.beginPath();ctx.roundRect(hit.x,hit.y,rw,rh,8);ctx.fill();ctx.stroke();
        ctx.fillStyle=dark?'#ffda8d':'#744410';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,tx,ty+.5);ctx.restore();
      }
    };
  };
})();

(() => {
  "use strict";
  // Orthographic ray casting keeps intersections and crossings depth-correct.
  // No network requests, external textures, WebGL context or continuous timer.
  const colors = {
    30:[151,112,215], 0:[148,164,180], 1:[241,244,248], 6:[91,108,129],
    7:[51,126,235], 8:[245,76,81], 9:[131,222,159], 16:[237,172,44],
    15:[239,134,45], 17:[59,185,68], 35:[175,66,44], 53:[150,88,194]
  };
  const radii = {0:.27, 1:.22, 6:.37, 7:.38, 8:.37, 9:.34, 15:.46, 16:.46, 17:.47, 35:.51, 53:.55};
  const bound = (x,lo,hi) => Math.max(lo,Math.min(hi,x));

  // A sphere is a zero-length capsule. Distances in this routine are pixels.
  function capsule(frame, a, b, r, color) {
    const {w,h,rgba,depth} = frame;
    const [x,y,z] = a, dx=b[0]-x, dy=b[1]-y, dz=b[2]-z;
    const x0=Math.max(0,Math.floor(Math.min(x,b[0])-r));
    const x1=Math.min(w,Math.ceil(Math.max(x,b[0])+r));
    const y0=Math.max(0,Math.floor(Math.min(y,b[1])-r));
    const y1=Math.min(h,Math.ceil(Math.max(y,b[1])+r));
    const d=dx*dx+dy*dy, k=d>1e-7 ? dz/Math.sqrt(d*(d+dz*dz)) : 0;
    for(let j=y0;j<y1;j++) {
      for(let i=x0;i<x1;i++) {
        const u=i+.5-x,v=j+.5-y,p=j*w+i;
        let t=dz>0 ? 1 : 0;
        if(d>1e-7) {
          const m=(u*dx+v*dy)/d, s=u-m*dx, q=v-m*dy;
          const span=r*r-s*s-q*q;
          if(span<0)continue;
          t=bound(m+k*Math.sqrt(span),0,1);
        }
        const nx=(u-t*dx)/r, ny=(v-t*dy)/r;
        const rem=1-nx*nx-ny*ny;
        if(rem<0)continue;
        const nz=Math.sqrt(rem), surface=z+t*dz+nz*r;
        if(surface<=depth[p])continue;
        depth[p]=surface;
        const lit=.52+.54*Math.max(0,.78*nz-.37*nx-.50*ny);
        const gloss=85*Math.pow(Math.max(0,.943*nz-.197*nx-.265*ny),26);
        const pos=p*4;
        rgba[pos]=color[0]*lit+gloss;
        rgba[pos+1]=color[1]*lit+gloss;
        rgba[pos+2]=color[2]*lit+gloss;
        rgba[pos+3]=255;
      }
    }
  }
  function rotate(points, pitch, yaw) {
    const a=Math.cos(pitch),b=Math.sin(pitch),c=Math.cos(yaw),d=Math.sin(yaw);
    for(const p of points) {
      const [x,y,z]=p, z1=c*z-d*x;
      p[0]=c*x+d*z;
      p[1]=a*y-b*z1;
      p[2]=b*y+a*z1;
    }
  }
  class BallView extends HTMLElement {
    connectedCallback() {
      this.style.cssText="display:block;width:100%;height:100%;min-height:80px;min-width:0;";
      const canvas=document.createElement("canvas");
      canvas.style.cssText="display:block;width:100%;height:100%;touch-action:none;cursor:grab;border-radius:10px";
      canvas.tabIndex=0;
      canvas.setAttribute("role","img");
      canvas.setAttribute("aria-label","计算构象球棍图，拖动或按方向键旋转，滚轮或加减键缩放，双击或按零复位。");
      this.replaceChildren(canvas);
      const ctx=canvas.getContext("2d");
      const {atoms,bonds}=this.model;
      const pocket=this.model.ligandCount?window.makePocketScene(this,canvas,this.model):null;
      this.scene=pocket;
      this.classList.toggle('pocketScene',!!pocket);
      if(pocket){
        canvas.setAttribute('aria-label','实验复合物。左键拖动或方向键旋转，右键拖动平移，滚轮或加减键缩放，双击或按零复位。');
        canvas.addEventListener('contextmenu',e=>e.preventDefault());
      }
      const sizes=atoms.map(([n])=>radii[n]||.48);
      const palette=atoms.map(([n])=>colors[n]||colors[0]);
      // The pivot and scale remain fixed when the model rotates.
      const center=[1,2,3].map(k=>atoms.reduce((sum,a)=>sum+a[k],0)/atoms.length);
      const initial=pocket?.geometry.points??atoms.map(a=>center.map((c,k)=>a[k+1]-c));
      const radius=pocket?.geometry.radius??Math.max(...initial.map((p,i)=>Math.hypot(...p)+sizes[i]));
      let points, zoom, drag=null, image, depth;
      const pan={x:0,y:0};
      const reset=()=>{points=initial.map(p=>p.slice());zoom=1;pan.x=pan.y=0;};
      reset();

      const isFull=()=>pocket?.state.full;
      const turn=(pitch,yaw)=>{
        if(isFull())pocket.state.ribbon?.rotate(pitch,yaw);
        else rotate(points,pitch,yaw);
      };
      const magnify=f=>{
        if(isFull())pocket.state.ribbon?.magnify(f);
        else zoom=bound(zoom*f,.55,2.8);
      };
      const paint=()=>{
        this.frame=0;
        if(!this.isConnected)return;
        const rect=canvas.getBoundingClientRect();
        if(rect.width<2||rect.height<2)return;
        const density=Math.min(isFull()&&pocket.state.quick?1.15:3,Math.max(2,window.devicePixelRatio||1),(pocket?1400:1000)/rect.width,(pocket?1300:740)/rect.height);
        const w=Math.max(1,Math.round(rect.width*density)),h=Math.max(1,Math.round(rect.height*density));
        if(!image||canvas.width!==w||canvas.height!==h) {
          canvas.width=w;canvas.height=h;
          image=ctx.createImageData(w,h);
          depth=new Float32Array(w*h);
        }
        // Pan in screen space after rotation/zoom. Keep CSS pixel offsets
        // independent of the backing resolution used for the current frame.
        const offset=isFull()?pocket.state.ribbon?.pan:pan;
        const originX=w*(.5+(offset?.x||0)/rect.width);
        const originY=h*(.5+(offset?.y||0)/rect.height);
        const frame={w,h,depth,rgba:image.data,originX,originY};
        const scale=(pocket?1:.94)*zoom*Math.min(w,h)/(2*radius);
        const screen=points.map(([x,y,z])=>[
          originX+scale*x,originY-scale*y,z*scale
        ]);
        if(pocket){
          pocket.paint(ctx,frame,screen,scale,w/rect.width,capsule,image);
          return;
        }
        depth.fill(-Infinity);
        image.data.fill(0);
        for(const [i,j,order] of bonds) {
          const a=screen[i],b=screen[j],dx=b[0]-a[0],dy=b[1]-a[1];
          const length=Math.hypot(dx,dy)||1;
          const thickness=(order===1?.102:.069)*scale;
          for(let stripe=0;stripe<order;stripe++) {
            const d=(stripe-(order-1)/2)*.235*scale/length;
            const l=[a[0]-dy*d,a[1]+dx*d,a[2]];
            const r=[b[0]-dy*d,b[1]+dx*d,b[2]];
            const mid=l.map((v,n)=>(v+r[n])/2);
            capsule(frame,l,mid,thickness,palette[i]);
            capsule(frame,r,mid,thickness,palette[j]);
          }
        }
        screen.forEach((p,i)=>capsule(frame,p,p,scale*sizes[i],palette[i]));
        ctx.putImageData(image,0,0);
        // Label the actual visible charge site and peptide attachment points.
        ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";
        screen.forEach(([x,y,z],i)=>{
          const [n,,,,charge]=atoms[i];
          if(n!==0&&!charge)return;
          const r=scale*sizes[i];
          if(x<0||y<0||x>=w||y>=h||depth[Math.floor(y)*w+Math.floor(x)]>z+r+.1)return;
          ctx.font="bold "+Math.max(7*density,Math.min(16*density,1.6*r))+"px sans-serif";
          ctx.fillText(n===0?"∗":charge>0?"+":"−",x,y);
        });
      };
      // WebKit can pause animation frames while the view changes windows.
      // Render the first image after the DOM update, even when still occluded.
      const draw=()=>{
        if(this.frame)return;
        if(!image||document.hidden){
          this.frame=-1;
          queueMicrotask(()=>{if(this.frame===-1&&canvas.isConnected)paint()});
        }else this.frame=requestAnimationFrame(paint);
      };
      this.refresh=draw;
      this.resetCamera=()=>{
        if(isFull())pocket.state.ribbon?.reset();
        else{reset();pocket?.resetLabels()}
        draw();
      };
      canvas.onpointerdown=e=>{
        const panning=pocket&&(e.button===2||e.button===0&&e.ctrlKey);
        if(drag||(e.button!==0&&!panning))return;
        if(panning)e.preventDefault();
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,panning};
        if(pocket)pocket.state.dragging=true;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor=panning?"move":"grabbing";
      };
      canvas.onpointermove=e=>{
        if(!drag||e.pointerId!==drag.id)return;
        if(isFull())pocket.state.quick=true;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(drag.panning){
          const offset=isFull()?pocket.state.ribbon?.pan:pan;
          if(offset){offset.x+=dx;offset.y+=dy}
        }else turn(dy*.015,dx*.015);
        drag.x=e.clientX;drag.y=e.clientY;
        draw();
      };
      canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
        if(!drag||e.pointerId!==drag.id)return;
        drag=null;canvas.style.cursor="grab";
        if(pocket){pocket.state.dragging=false;pocket.state.quick=false;draw()}
      };
      canvas.ondblclick=e=>{if(!pocket||!e||e.button===0&&!e.ctrlKey)this.resetCamera()};
      canvas.addEventListener("wheel",e=>{
        e.preventDefault();
        const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?80:1);
        magnify(Math.exp(-delta*.003));
        draw();
      },{passive:false});
      canvas.onkeydown=e=>{
        const moves={ArrowUp:[-.17,0],ArrowDown:[.17,0],ArrowLeft:[0,-.17],ArrowRight:[0,.17]};
        if(Object.hasOwn(moves,e.key))turn(...moves[e.key]);
        else if(e.key==="0")this.resetCamera();
        else if(["+","=","-"].includes(e.key))magnify(e.key==="-"?1/1.15:1.15);
        else return;
        e.preventDefault();e.stopPropagation();draw();
      };
      this.sizeWatch=new ResizeObserver(draw);
      this.sizeWatch.observe(canvas);
      draw();
    }
    disconnectedCallback() {
      this.scene?.dispose();
      this.sizeWatch?.disconnect();
      this.refresh=null;
      if(this.frame>0)cancelAnimationFrame(this.frame);
      this.frame=0;
    }
  }
  if(!customElements.get("mol-ball-view"))customElements.define("mol-ball-view",BallView);
  window.drawBallModel=(container,model)=>{
    const view=document.createElement("mol-ball-view");
    view.model=model;
    container.replaceChildren(view);
  };
})();

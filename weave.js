/* Connection: a coupled elastic field. An artistic analogy, not a social model. */
(() => {
  'use strict';
  const canvas=document.querySelector('#weaveCanvas'),stage=canvas.closest('.work');
  const gpu=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,powerPreference:'low-power'});
  const context=gpu?null:canvas.getContext('2d'),message=document.querySelector('#weaveMessage');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const C=gpu?44:32,R=gpu?72:56,N=C*R;
  const restX=new Float32Array(N),restY=new Float32Array(N);
  const x=new Float32Array(N),y=new Float32Array(N),vx=new Float32Array(N),vy=new Float32Array(N);
  const pointers=new Map(),pointerTypes=new Set();
  const keyboard={x:.5,y:.45};
  let w=1,h=1,last=0,clock=0,elapsed=0,travel=0,raf=0,active=false,revealed=false;
  const stats={frames:0,strokes:0,energy:0,elapsed:0,revealed:false,frameMs:[],renderer:gpu?'webgl':'canvas2d'};
  window.crisisMateWeaveDiagnostics=stats;
  const gpuPoints=new Float32Array(N*4);
  let gpuBuffer,gpuProgram,gpuSize,gpuAlpha,gpuReveal,verticalCount=0,indexCount=0,gpuLost=false;
  function initGPU(){
    function shader(type,source){const s=gpu.createShader(type);gpu.shaderSource(s,source);gpu.compileShader(s);return s;}
    gpuProgram=gpu.createProgram();
    gpu.attachShader(gpuProgram,shader(gpu.VERTEX_SHADER,`attribute vec2 position;attribute float heat,tone;uniform vec2 size;varying vec4 ink;varying float py;
      void main(){vec2 p=position/size;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);py=p.y;
      float hot=max(tone*.23,smoothstep(3.,30.,heat));ink=vec4(mix(vec3(.07,.28,.24),vec3(.77,.3,.14),hot),1.);}`));
    gpu.attachShader(gpuProgram,shader(gpu.FRAGMENT_SHADER,`precision mediump float;varying vec4 ink;varying float py;uniform float alpha,reveal;
      void main(){gl_FragColor=vec4(ink.rgb,alpha*(1.-reveal*smoothstep(.55,.95,py)));}`));
    gpu.linkProgram(gpuProgram);gpu.useProgram(gpuProgram);
    gpuBuffer=gpu.createBuffer();gpu.bindBuffer(gpu.ARRAY_BUFFER,gpuBuffer);gpu.bufferData(gpu.ARRAY_BUFFER,gpuPoints,gpu.DYNAMIC_DRAW);
    for(const [name,count,offset]of [['position',2,0],['heat',1,8],['tone',1,12]]){const a=gpu.getAttribLocation(gpuProgram,name);gpu.enableVertexAttribArray(a);gpu.vertexAttribPointer(a,count,gpu.FLOAT,false,16,offset);}
    const indices=[];
    for(let c=2;c<C;c+=5)for(let r=0;r<R-1;r++)indices.push(r*C+c,(r+1)*C+c);
    verticalCount=indices.length;
    for(let r=0;r<R;r++)for(let c=0;c<C-1;c++)indices.push(r*C+c,r*C+c+1);
    indexCount=indices.length;
    const indexBuffer=gpu.createBuffer();gpu.bindBuffer(gpu.ELEMENT_ARRAY_BUFFER,indexBuffer);gpu.bufferData(gpu.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gpu.STATIC_DRAW);
    gpuSize=gpu.getUniformLocation(gpuProgram,'size');gpuAlpha=gpu.getUniformLocation(gpuProgram,'alpha');gpuReveal=gpu.getUniformLocation(gpuProgram,'reveal');
    gpu.enable(gpu.BLEND);gpu.blendFunc(gpu.SRC_ALPHA,gpu.ONE_MINUS_SRC_ALPHA);gpu.clearColor(232/255,234/255,221/255,1);
  }
  function reveal(){
    if(revealed)return;
    revealed=true;stats.revealed=true;message.classList.add('visible');message.removeAttribute('aria-hidden');stage.classList.add('awake');
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();w=rect.width;h=rect.height;
    const scale=Math.min(devicePixelRatio||1,1.25);
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    if(gpu){gpu.viewport(0,0,canvas.width,canvas.height);gpu.uniform2f(gpuSize,w,h);}else context.setTransform(scale,0,0,scale,0,0);
    for(let r=0;r<R;r++)for(let c=0;c<C;c++){
      const i=r*C+c,u=c/(C-1),v=r/(R-1);
      restX[i]=w*(u*1.3-.15+.1*Math.sin(v*5+u*3));
      restY[i]=h*(.18+.64*v+.12*Math.sin(u*6.2+v*4)+.12*Math.sin(u*3.6-v*3.1));
      x[i]=y[i]=vx[i]=vy[i]=0;
    }
    render();
  }
  function pull(px,py,dx,dy,tap=false){
    const radius=Math.min(w*.36,125),squared=radius*radius;
    let energy=0;
    for(let i=0;i<N;i++){
      const ax=restX[i]+x[i]-px,ay=restY[i]+y[i]-py,d2=ax*ax+ay*ay;
      if(d2>squared*3)continue;
      const f=Math.exp(-d2/squared*2.5);
      x[i]+=dx*f*.75;y[i]+=dy*f*.75;
      vx[i]+=dx*f*3;vy[i]+=(dy*3+(tap?25:0))*f;
      if(tap)y[i]+=f*7;
      energy+=f;
    }
    stats.strokes++;stats.energy=energy;resume();
  }
  function step(dt){
    const damping=Math.exp(-2.3*dt);
    for(let r=0;r<R;r++)for(let c=0;c<C;c++){
      const i=r*C+c,le=c?i-1:i,ri=c<C-1?i+1:i,up=r?i-C:i,down=r<R-1?i+C:i;
      const wind=Math.sin(clock*.7+restX[i]*.008+restY[i]*.005)*.6;
      const fx=-x[i]*2.1+(x[le]+x[ri]+x[up]+x[down]-4*x[i])*115;
      const fy=-y[i]*2.1+(y[le]+y[ri]+y[up]+y[down]-4*y[i])*115+wind;
      vx[i]=clamp((vx[i]+fx*dt)*damping,-900,900);vy[i]=clamp((vy[i]+fy*dt)*damping,-900,900);
    }
    let energy=0;
    for(let i=0;i<N;i++){x[i]=clamp(x[i]+vx[i]*dt,-w*.6,w*.6);y[i]=clamp(y[i]+vy[i]*dt,-h*.3,h*.3);energy+=Math.abs(vx[i])+Math.abs(vy[i]);}
    stats.energy=Math.round(energy);
  }
  function rowPath(row){
    context.beginPath();
    for(let c=0;c<C;c++){
      const i=row*C+c,px=restX[i]+x[i],py=restY[i]+y[i];
      if(!c)context.moveTo(px,py);
      else context.lineTo(px,py);
    }
    context.stroke();
  }
  function render(){
    if(gpu){
      if(gpuLost)return;
      for(let i=0;i<N;i++){const j=i*4;gpuPoints[j]=restX[i]+x[i];gpuPoints[j+1]=restY[i]+y[i];gpuPoints[j+2]=Math.hypot(x[i],y[i]);gpuPoints[j+3]=Math.floor(i/C)%9===0?1:0;}
      gpu.bindBuffer(gpu.ARRAY_BUFFER,gpuBuffer);gpu.bufferSubData(gpu.ARRAY_BUFFER,0,gpuPoints);
      gpu.clear(gpu.COLOR_BUFFER_BIT);gpu.uniform1f(gpuReveal,revealed?1:0);
      gpu.uniform1f(gpuAlpha,.13);gpu.drawElements(gpu.LINES,verticalCount,gpu.UNSIGNED_SHORT,0);
      gpu.uniform1f(gpuAlpha,.62);gpu.drawElements(gpu.LINES,indexCount-verticalCount,gpu.UNSIGNED_SHORT,verticalCount*2);
      return;
    }
    context.fillStyle='#e8eadd';context.fillRect(0,0,w,h);
    context.lineWidth=.75;
    for(let c=2;c<C;c+=5){
      context.beginPath();context.strokeStyle='rgba(23,68,61,.1)';
      for(let r=0;r<R;r++){const i=r*C+c;r?context.lineTo(restX[i]+x[i],restY[i]+y[i]):context.moveTo(restX[i]+x[i],restY[i]+y[i]);}context.stroke();
    }
    for(let r=0;r<R;r++){
      context.strokeStyle=r%9===0?'rgba(160,96,48,.54)':'rgba(20,73,64,.50)';
      context.lineWidth=r%9===0?1:.8;rowPath(r);
      context.beginPath();context.strokeStyle='rgba(194,81,40,.8)';context.lineWidth=1.05;
      let drawing=false;
      for(let c=0;c<C;c++){
        const i=r*C+c,hot=Math.hypot(x[i],y[i])>7;
        if(hot){drawing?context.lineTo(restX[i]+x[i],restY[i]+y[i]):context.moveTo(restX[i]+x[i],restY[i]+y[i]);drawing=true;}
        else drawing=false;
      }
      context.stroke();
    }
    if(revealed){const fade=context.createLinearGradient(0,h*.55,0,h*.95);fade.addColorStop(0,'#e8eadd00');fade.addColorStop(1,'#e8eaddf5');context.fillStyle=fade;context.fillRect(0,h*.55,w,h*.45);}
  }
  function frame(now){
    raf=0;if(!active||document.hidden){last=0;return;}
    const wall=last?(now-last)/1000:1/60,dt=Math.min(wall,.045);
    if(last){stats.frameMs.push(now-last);if(stats.frameMs.length>300)stats.frameMs.shift();}
    last=now;elapsed+=wall;stats.elapsed=elapsed;
    if(!reduced.matches){clock+=dt;step(dt*.5);step(dt*.5);}
    if(reduced.matches||elapsed>11||(elapsed>5&&travel>250))reveal();
    if(elapsed>6)stage.classList.add('awake');
    render();stats.frames++;
    if(stats.frames%20===0){
      const timing=[...stats.frameMs].sort((a,b)=>a-b);
      canvas.dataset.review=JSON.stringify({renderer:stats.renderer,frames:stats.frames,strokes:stats.strokes,energy:stats.energy,elapsed,revealed,pointerTypes:[...pointerTypes],medianMs:timing[Math.floor(timing.length*.5)],p95Ms:timing[Math.floor(timing.length*.95)]});
    }
    if(!reduced.matches)raf=requestAnimationFrame(frame);
  }
  function resume(){if(active&&!document.hidden&&!raf){last=0;raf=requestAnimationFrame(frame);}}
  function point(e){const rect=canvas.getBoundingClientRect();return{x:e.clientX-rect.left,y:e.clientY-rect.top};}
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return;
    const p=point(e);pointers.set(e.pointerId,p);pointerTypes.add(e.pointerType);canvas.setPointerCapture(e.pointerId);pull(p.x,p.y,0,0,true);
  });
  canvas.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const p=point(e),dx=p.x-old.x,dy=p.y-old.y;
    travel+=Math.hypot(dx,dy);pull(p.x,p.y,dx,dy);pointers.set(e.pointerId,p);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))return;
    e.preventDefault();const old={...keyboard};
    if(e.key==='ArrowLeft')keyboard.x-=.055;if(e.key==='ArrowRight')keyboard.x+=.055;if(e.key==='ArrowUp')keyboard.y-=.035;if(e.key==='ArrowDown')keyboard.y+=.035;
    keyboard.x=clamp(keyboard.x,.08,.92);keyboard.y=clamp(keyboard.y,.12,.8);
    pull(keyboard.x*w,keyboard.y*h,(keyboard.x-old.x)*w,(keyboard.y-old.y)*h,e.key===' ');travel+=30;
  });
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(!active)pointers.clear();resume();},{threshold:0}).observe(stage);
  document.addEventListener('visibilitychange',()=>{pointers.clear();resume();});
  reduced.addEventListener('change',()=>{if(reduced.matches)reveal();resume();});
  if(gpu){
    initGPU();
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gpuLost=true;stage.classList.add('fallback');});
    canvas.addEventListener('webglcontextrestored',()=>{gpuLost=false;initGPU();resize();stage.classList.remove('fallback');resume();});
  }
  resize();if(reduced.matches)reveal();
})();

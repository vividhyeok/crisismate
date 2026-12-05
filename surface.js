/* Residue / CrisisMate. A damped wave and a separately conserved pigment field.
   Pigment is an artistic memory, never a CO2 concentration or temperature model. */
(() => {
  'use strict';
  const canvas = document.querySelector('#surfaceCanvas');
  const work = document.querySelector('.work');
  const message = document.querySelector('#afterimage');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  let gl, program, texture, uniforms;
  let width = 1, height = 1, cols = 96, rows = 160, size = 0;
  let wave, velocity, pigment, nextPigment, pixels;
  let elapsed = 0, travel = 0, active = true, lastTime = 0, accumulator = 0;
  let raf = 0, revealed = false, clock = 0, revealTime = 0, contextLostTimer = 0;
  let resolution = Math.min(devicePixelRatio || 1, 1.25);
  const pointers = new Map();
  const keyboard = {x: .5, y: .45};
  // Bounded, local diagnostics for real-browser review. No network or persistence.
  const stats = {frames: 0, frameMs: [], strokes: 0, pigmentMass: 0, renderer: 'initializing', revealed: false};
  window.crisisMateDiagnostics = stats;

  const vertex = `attribute vec2 position; varying vec2 uv;
    void main(){ uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }`;
  const fragment = `precision highp float;
    varying vec2 uv;
    uniform sampler2D memory;
    uniform vec2 texel, viewport;
    uniform float time, reveal;
    float displacement(vec4 f){return ((f.r*256.+f.g)/257.-.5)*2.;}
    float surface(vec2 p){
      float a=sin(p.x*1.8+p.y*.9+time*.075);
      float b=sin(p.y*2.4-p.x*1.7-time*.055);
      vec2 q=p+vec2(a,b)*.48;
      return q.x*.53+q.y*.56 + .38*sin(q.x*2.3-q.y*1.4)
        +.19*sin(q.y*3.2+q.x*1.7)+.065*sin(q.x*5.2-q.y*4.1);
    }
    void main(){
      vec2 st=vec2(uv.x,1.-uv.y);
      vec4 field=texture2D(memory,st);
      float w=displacement(field); float ink=field.b;
      vec2 gradient=vec2(displacement(texture2D(memory,st+vec2(texel.x,0.)))-displacement(texture2D(memory,st-vec2(texel.x,0.))),
                         displacement(texture2D(memory,st+vec2(0.,texel.y)))-displacement(texture2D(memory,st-vec2(0.,texel.y))));
      vec2 p=(st-.5)*vec2(viewport.x/viewport.y,1.)*4.;
      p+=gradient*1.1;
      float h=surface(p)+w*.25+ink*.47;
      float fold=h*16.;
      float ridge=.5+.5*sin(fold*6.2831853);
      float r2=ridge*ridge, r4=r2*r2, r8=r4*r4;
      float fine=r8*r8*r8;
      float broad=.5+.5*sin(h*3.7+.9);
      vec3 deep=vec3(.025,.135,.15), jade=vec3(.14,.42,.39), light=vec3(.73,.81,.65);
      vec3 color=mix(deep,jade,smoothstep(.08,.85,broad));
      color=mix(color,light,smoothstep(.65,1.,broad)*.8);
      float lightSide=.5+.5*cos(fold*6.2831853+.7);
      color*=.65+lightSide*.55;
      color+=fine*vec3(.24,.26,.18)*(.3+.7*broad);
      float warm=1.-exp(-ink*8.);
      vec3 copper=mix(vec3(.44,.16,.095),vec3(.98,.64,.36),lightSide*.8+fine*.2);
      color=mix(color,copper,warm*.87);
      float spec=max(0.,lightSide-.45)/.55;
      float s2=spec*spec, s4=s2*s2, s8=s4*s4;
      color+=s8*s8*s2*vec3(.15,.2,.15)*(.25+broad*.45);
      float vignette=1.-.32*dot((st-.5)*vec2(.8,1.),(st-.5)*vec2(.8,1.));
      color*=vignette;
      color*=1.-reveal*.58*smoothstep(.48,.95,st.y);
      float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      color+=(grain-.5)*.014;
      gl_FragColor=vec4(color,1.);
    }`;

  function reveal(reason = 'elapsed') {
    if (revealed) return;
    revealed = true; stats.revealed = true; stats.revealReason=reason; revealTime = elapsed;
    message.classList.add('visible');
    message.removeAttribute('aria-hidden');
    work.classList.add('awake');
  }

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  function initGL() {
    gl = canvas.getContext('webgl', {alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false});
    if (!gl) return false;
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(['memory','texel','viewport','time','reveal'].map(key => [key,gl.getUniformLocation(program,key)]));
    texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    stats.renderer = 'webgl';
    return true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    resolution=Math.min(resolution,Math.sqrt(520000/(width*height)));
    canvas.width = Math.round(width*resolution); canvas.height = Math.round(height*resolution);
    // Keep the simulation grid and memory on resize, including browser chrome changes.
    if (!size) {
      cols = Math.round(clamp(width/3.8,80,150));
      rows = Math.round(clamp(cols*height/width,80,270)); size = cols*rows;
      wave = new Float32Array(size); velocity = new Float32Array(size);
      pigment = new Float32Array(size); nextPigment = new Float32Array(size); pixels = new Uint8Array(size*4);
    }
    if (gl) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(uniforms.viewport,width,height); gl.uniform2f(uniforms.texel,1/cols,1/rows);
      draw();
    }
  }

  function deposit(x, y, dx, dy, amount) {
    const cx=x*(cols-1), cy=y*(rows-1);
    const radius = Math.max(3.2,cols*22/width);
    const reach = Math.ceil(radius*2.4);
    for(let yy=Math.max(1,Math.floor(cy-reach));yy<Math.min(rows-1,cy+reach);yy++) {
      for(let xx=Math.max(1,Math.floor(cx-reach));xx<Math.min(cols-1,cx+reach);xx++) {
        const rx=(xx-cx)/radius, ry=(yy-cy)/radius;
        const fall=Math.exp(-(rx*rx+ry*ry)*1.8), i=yy*cols+xx;
        pigment[i]=Math.min(2.4,pigment[i]+fall*amount);
        if (!reduced.matches) velocity[i]+=fall*(.04+(rx*dx+ry*dy)*.006);
      }
    }
  }

  function stroke(from,to) {
    const dx=(to.x-from.x)*width, dy=(to.y-from.y)*height;
    const distance=Math.hypot(dx,dy), steps=Math.max(1,Math.ceil(distance/5));
    const amount=Math.min(1,distance/7)/steps*.5;
    for(let i=1;i<=steps;i++) {
      const t=i/steps;
      deposit(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t,dx/steps,dy/steps,amount);
    }
    travel+=distance;
    stats.strokes++;
  }

  function simulate() {
    // Stable fixed 60 Hz wave step. Damping dissipates motion, never pigment mass.
    for(let y=1;y<rows-1;y++) for(let x=1;x<cols-1;x++) {
      const i=y*cols+x;
      velocity[i]=(velocity[i]+(wave[i-1]+wave[i+1]+wave[i-cols]+wave[i+cols]-4*wave[i])*.22)*.971;
    }
    for(let i=0;i<size;i++) wave[i]=clamp((wave[i]+velocity[i])*.999,-.95,.95);
    // Symmetric no-flux diffusion: memory spreads but isn't silently erased.
    let mass=0;
    for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
      const i=y*cols+x, center=pigment[i];
      const left=x?pigment[i-1]:center, right=x<cols-1?pigment[i+1]:center;
      const up=y?pigment[i-cols]:center, down=y<rows-1?pigment[i+cols]:center;
      nextPigment[i]=center+(left+right+up+down-4*center)*.006;
      mass+=nextPigment[i];
    }
    [pigment,nextPigment]=[nextPigment,pigment]; stats.pigmentMass=Math.round(mass*100)/100;
  }

  function draw() {
    for(let i=0;i<size;i++) {
      const j=i*4, encoded=Math.round((wave[i]*.5+.5)*65535);
      pixels[j]=encoded>>8; pixels[j+1]=encoded&255;
      pixels[j+2]=Math.round(clamp(pigment[i],0,1)*255); pixels[j+3]=255;
    }
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,cols,rows,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.uniform1f(uniforms.time,clock); gl.uniform1f(uniforms.reveal,revealed?clamp((elapsed-revealTime)/3,0,1):0);
    gl.drawArrays(gl.TRIANGLES,0,6);
  }

  function frame(now) {
    raf=0;
    if (!gl || !active || document.hidden) { lastTime=0; return; }
    const wallDt=lastTime?(now-lastTime)/1000:1/60;
    const dt=Math.min(wallDt,.075);
    if(lastTime) {stats.frameMs.push(Math.round((now-lastTime)*100)/100);if(stats.frameMs.length>600)stats.frameMs.shift();}
    // Editorial timing follows active wall time even when frames are slow.
    // Only the physical integration is clamped; hidden/offscreen time is excluded.
    lastTime=now; elapsed+=wallDt; stats.elapsed=elapsed;
    if (!reduced.matches) clock+=dt;
    if(elapsed>=14 || (elapsed>=7 && travel>420) || reduced.matches) reveal(reduced.matches?'reduced-motion':travel>420?'exploration':'elapsed');
    if(elapsed>8) work.classList.add('awake');
    accumulator+=dt;
    let steps=0;
    while(accumulator>=1/60 && steps<4) {simulate(); accumulator-=1/60; steps++;}
    draw(); stats.frames++;
    if(stats.frames%30===0){
      const sorted=[...stats.frameMs].sort((a,b)=>a-b);
      canvas.dataset.review=JSON.stringify({renderer:stats.renderer,frames:stats.frames,elapsed:Math.round(elapsed*10)/10,strokes:stats.strokes,pigmentMass:stats.pigmentMass,revealed,medianMs:sorted[Math.floor(sorted.length*.5)],p95Ms:sorted[Math.floor(sorted.length*.95)],pointerTypes:[...pointerTypes],renderScale:resolution,touchPoints:navigator.maxTouchPoints,visibility:document.visibilityState});
      if(stats.frames%60===0 && resolution>.75){
        const recent=stats.frameMs.slice(-60).sort((a,b)=>a-b);
        if(recent[Math.floor(recent.length*.5)]>26){resolution=Math.max(.75,resolution*.8);resize();}
      }
    }
    if(!reduced.matches)raf=requestAnimationFrame(frame);
  }
  function resume() { if(gl && active && !document.hidden && !raf) {lastTime=0;raf=requestAnimationFrame(frame);} }
  const point=e=>{const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};};
  const pointerTypes=new Set();
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse' && e.button!==0) return;
    const p=point(e); pointerTypes.add(e.pointerType); pointers.set(e.pointerId,p); canvas.setPointerCapture(e.pointerId);
    deposit(p.x,p.y,0,0,.28); stats.strokes++; resume();
  });
  canvas.addEventListener('pointermove',e=>{
    let previous=pointers.get(e.pointerId); if(!previous) return;
    const events=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const sample of events.length?events:[e]) {const p=point(sample);stroke(previous,p);previous=p;}
    pointers.set(e.pointerId,previous); resume();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))return;
    e.preventDefault(); const old={...keyboard};
    if(e.key==='ArrowLeft')keyboard.x-=.045;if(e.key==='ArrowRight')keyboard.x+=.045;
    if(e.key==='ArrowUp')keyboard.y-=.03;if(e.key==='ArrowDown')keyboard.y+=.03;
    keyboard.x=clamp(keyboard.x,.02,.98); keyboard.y=clamp(keyboard.y,.02,.84);
    if(e.key===' ')deposit(keyboard.x,keyboard.y,0,0,.25);else stroke(old,keyboard); resume();
  });
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();gl=null;work.classList.add('fallback');stats.renderer='context-lost';
    clearTimeout(contextLostTimer);contextLostTimer=setTimeout(()=>{if(!gl)reveal('context-lost');},1500);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    clearTimeout(contextLostTimer);
    if(initGL()){resize();work.classList.remove('fallback');resume();}
  });
  new ResizeObserver(resize).observe(work);
  new IntersectionObserver(entries=>{active=entries[0].isIntersecting;if(!active)pointers.clear();resume();},{threshold:0}).observe(work);
  document.addEventListener('visibilitychange',()=>{pointers.clear();resume();});
  reduced.addEventListener('change',()=>{if(reduced.matches)reveal('reduced-motion');resume();});
  try {if(initGL()){resize();resume();}else{work.classList.add('fallback');stats.renderer='static-fallback';reveal('webgl-unavailable');}}
  catch(error){console.error('Surface renderer:',error);gl=null;work.classList.add('fallback');stats.renderer='static-fallback';reveal('renderer-error');}

  document.querySelector('#share').addEventListener('click',async()=>{
    const status=document.querySelector('#shareStatus'),url=location.origin+location.pathname;
    try {
      if(navigator.share) await navigator.share({title:'잔류 — CrisisMate',text:'손이 떠난 뒤에도, 세계는 기억한다.',url});
      else if(navigator.clipboard){await navigator.clipboard.writeText(url);status.textContent='링크를 복사했습니다. 함께할 한 사람에게 전해 보세요.';}
      else status.textContent=url;
    } catch(error) {if(error.name!=='AbortError')status.textContent='공유할 주소: '+url;}
  });
})();

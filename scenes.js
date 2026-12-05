/* One deliberate wheel gesture advances one scene; touch keeps native snap. */
(() => {
  'use strict';
  const stops=[...document.querySelectorAll('main > section, main > footer')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let lastWheel=0,lockedUntil=0;
  function nearest(){
    let found=0,distance=Infinity;
    stops.forEach((s,i)=>{const d=Math.abs(s.getBoundingClientRect().top);if(d<distance){distance=d;found=i;}});
    return found;
  }
  function go(index){
    const scene=stops[Math.max(0,Math.min(stops.length-1,index))];
    window.scrollTo({top:scene.offsetTop,behavior:reduced.matches?'instant':'smooth'});
    lockedUntil=performance.now()+480;
  }
  window.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    const footer=stops.at(-1),notes=document.querySelector('#notes');
    if(notes.open&&scrollY>=footer.offsetTop-2&&(e.deltaY>0||scrollY>footer.offsetTop+2))return;
    e.preventDefault();
    const now=performance.now(),quiet=now-lastWheel>170;
    lastWheel=now;
    if(Math.abs(e.deltaY)<4||now<lockedUntil||!quiet)return;
    go(nearest()+(e.deltaY>0?1:-1));
  },{passive:false});
  window.addEventListener('keydown',e=>{
    if(e.target.matches('button,input,textarea,select,summary'))return;
    if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();go(nearest()+(e.key==='PageDown'?1:-1));}
  });
  let swipe=null,suppressClickUntil=0;
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch'||!e.isPrimary||e.target.closest('canvas,details'))return;
    const area=e.target.closest('.beat,.scroll-seam');if(!area)return;
    swipe={id:e.pointerId,y:e.clientY,index:nearest(),area};area.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointerup',e=>{
    if(!swipe||e.pointerId!==swipe.id)return;
    const delta=swipe.y-e.clientY,index=swipe.index;swipe=null;
    if(Math.abs(delta)>22){e.preventDefault();suppressClickUntil=performance.now()+400;go(index+(delta>0?1:-1));}
  });
  window.addEventListener('pointercancel',()=>{swipe=null;});
  window.addEventListener('click',e=>{if(performance.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();}},true);
})();

// A single interactive study uses all twelve rendering styles.
import {createTeapot} from './shader.js?v=art1';

const bands=[0,.06,.135,.21,.305,.407,.51,.61,.715,.805,.875,.94,1];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function galleryView(canvas,categories,signal,pick,fail) {
  const pot=createTeapot(canvas,categories.map(c=>c.id));
  if(!pot)throw Error('webgl');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let paused=motion.matches, current=-1, frame=0, seen=true, disposed=false;
  let yaw=.35,pitch=.237,t=4.4,pointer=[0,0,0],grip=null,animate=0,last=0;
  let edges=[...bands],from=[...bands],to=[...bands],ratio=1,unit=1;
  const wake=()=>{
    if(!frame&&!disposed&&seen&&!document.hidden)frame=requestAnimationFrame(paint);
  };
  function paint(now) {
    frame=0;
    if(!seen||disposed||document.hidden)return;
    if(!paused&&last&&now-last<38&&!grip&&!animate){wake();return;}
    const dt=last?Math.min(.08,(now-last)/1000):0;
    last=now;
    if(!paused&&!grip){yaw+=dt*.13;t+=dt;}
    if(animate){
      const k=clamp((now-animate)/360,0,1),eased=k*k*(3-2*k);
      edges=to.map((v,i)=>from[i]+(v-from[i])*eased);
      if(k===1)animate=0;
    }
    try{pot.render({yaw,pitch,time:t,unit,edges,pointer});}
    catch{dispose();fail();return;}
    if(!paused||animate)wake();
  }
  function resize(){
    if(disposed||canvas.clientWidth<1||canvas.clientHeight<1)return;
    ratio=Math.min(devicePixelRatio||1,1.75,1350/canvas.clientWidth,850/canvas.clientHeight);
    unit=ratio*clamp(canvas.clientHeight/600,.39,1.3);
    pot.resize(Math.round(canvas.clientWidth*ratio),Math.round(canvas.clientHeight*ratio));
    last=0;wake();
  }
  const size=new ResizeObserver(resize);
  const visible=new IntersectionObserver(entries=>{
    seen=entries.at(-1).isIntersecting;
    if(seen){last=0;wake();}
  });
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal});
  function dispose(){
    if(disposed)return;
    disposed=true;cancelAnimationFrame(frame);size.disconnect();visible.disconnect();
    pot.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  // Register cleanup independently. Signal-bound listeners are removed before abort fires.
  signal.addEventListener('abort',dispose,{once:true});
  on(document,'visibilitychange',()=>{last=0;wake();});
  on(canvas,'webglcontextlost',()=>{if(!disposed){dispose();fail();}});
  on(canvas,'pointerdown',e=>{
    if(disposed||!e.isPrimary||e.button!==0)return;
    grip={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};canvas.setPointerCapture(e.pointerId);
  });
  on(canvas,'pointermove',e=>{
    if(!e.isPrimary||disposed)return;
    const box=canvas.getBoundingClientRect();
    pointer=[(e.clientX-box.left)*ratio,(box.bottom-e.clientY)*ratio,.9];
    if(grip){
      const dx=e.clientX-grip.x,dy=e.clientY-grip.y;
      if(Math.abs(dx)+Math.abs(dy)>5)grip.moved=true;
      if(grip.moved){yaw=grip.yaw+dx*.011;pitch=clamp(grip.pitch+dy*.008,-1.1,1.1);}
    }
    wake();
  });
  on(canvas,'pointerup',e=>{
    if(!e.isPrimary||!grip||disposed)return;
    if(!grip.moved){
      const box=canvas.getBoundingClientRect(),x=clamp((e.clientX-box.left)/box.width,0,.999);
      pick(current<0?bands.findIndex(v=>v>x)-1:-1);
    }
    grip=null;wake();
  });
  on(canvas,'lostpointercapture',()=>{grip=null;wake();});
  on(canvas,'pointerleave',()=>{pointer=[0,0,0];wake();});
  on(canvas,'keydown',e=>{
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')home();
    yaw+=(e.key==='ArrowRight'?.15:e.key==='ArrowLeft'?-.15:0);
    pitch=clamp(pitch+(e.key==='ArrowUp'?-.12:e.key==='ArrowDown'?.12:0),-1.1,1.1);
    wake();
  });
  function home(){yaw=.35;pitch=.237;t=4.4;pointer=[0,0,0];last=0;wake();}
  size.observe(canvas);visible.observe(canvas);resize();
  return {
    get paused(){return paused;},
    toggle(){paused=!paused;last=0;wake();},
    home,
    select(index){
      if(current===index||disposed)return;
      current=index;from=[...edges];
      to=index<0?[...bands]:bands.map((_,i)=>i<=index?0:1);
      if(motion.matches||paused){edges=to;animate=0;}else animate=performance.now();
      wake();
    }
  };
}

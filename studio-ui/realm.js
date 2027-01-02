// One short scene transition. No background loop or pointer tracking after the reveal.
(() => {
  'use strict';
  const root = document.documentElement;
  const view = document.querySelector('.realm-view');
  const layer = document.getElementById('realmLight');
  const panel = document.getElementById('accessPanel');
  const form = document.getElementById('studioAccessForm');
  const replay = document.getElementById('realmReplay');
  const toggle = document.getElementById('realmMotion');
  const extras = document.getElementById('entryExtras');
  const summary = extras.querySelector('summary');
  const still = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const stacked = matchMedia('(max-width:699px), (max-aspect-ratio:11/10)');
  const duration = 1800;
  let frame = 0, elapsed = 0, last = 0, paused = false, active = false;
  const entry = () => root.hasAttribute('data-entry');
  const busy = () => form.matches(':focus-within') ||
    !!form.querySelector('input:not(:placeholder-shown),input[aria-invalid="true"],button[type=submit]:disabled');
  const enabled = () => entry() && !still.matches && CSS.supports('mask-image','linear-gradient(black,transparent)');

  // Keep Fuzzimo's original ZIP intact, including its ReadMe. Decode the
  // single font in memory, without repacking it or writing extracted files.
  async function loadTypewriter(url) {
    const response=await fetch(url);
    if (!response.ok) return;
    const zip=await response.arrayBuffer();
    const header=new DataView(zip);
    const decoder=new TextDecoder();
    for (let pos=0; pos+30<=zip.byteLength && header.getUint32(pos,true)===0x04034b50;) {
      const nameLength=header.getUint16(pos+26,true);
      const name=decoder.decode(new Uint8Array(zip,pos+30,nameLength));
      const start=pos+30+nameLength+header.getUint16(pos+28,true);
      const end=start+header.getUint32(pos+18,true);
      if (end>zip.byteLength || (header.getUint16(pos+6,true)&9)) return;
      if (name==='fzm-Old.Typewriter.ttf' && header.getUint16(pos+8,true)===8) {
        const stream=new Blob([zip.slice(start,end)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        const original=await new Response(stream).arrayBuffer();
        if (original.byteLength!==header.getUint32(pos+22,true)) return;
        const face=new FontFace('Realm Typewriter',original,{unicodeRange:'U+0020-007E,U+00A0-00FF,U+2019'});
        document.fonts.add(await face.load());
        root.setAttribute('data-typewriter','');
        return;
      }
      pos=end;
    }
  }
  const archive=new URL('entry-type/fzm-Old.Typewriter.ttf.zip',document.currentScript.src);
  loadTypewriter(archive).catch(()=>{}); // A missing font never blocks sign-in.


  // Only the local scene enters the canvas. The final frame is the untouched
  // full-resolution image. Both effects release all frame buffers on exit.
  const variant = new URLSearchParams(location.search).get('intro');
  const effect = variant === 'dither' ? 'dither' : 'datamosh';
  let draw = null;
  const clamp = x => Math.max(0,Math.min(1,x));
  function ramp(t,a,b) {
    const x = clamp((t-a)/(b-a));
    return x*x*(3-2*x);
  }

  // A stable, screen-aligned Bayer pattern. The two buffers hold the times at
  // which a dot is inked and the photograph underneath it is uncovered.
  function dither(g,picture,w,h,day) {
    const screen = [
       0,48,12,60, 3,51,15,63, 32,16,44,28,35,19,47,31,
       8,56, 4,52,11,59, 7,55, 40,24,36,20,43,27,39,23,
       2,50,14,62, 1,49,13,61, 34,18,46,30,33,17,45,29,
      10,58, 6,54, 9,57, 5,53, 42,26,38,22,41,25,37,21
    ];
    const count=w*h, luma=new Uint8Array(count);
    const birth=new Uint16Array(count), clear=new Uint16Array(count);
    const data=picture.data, dots=new Uint32Array(data.buffer);
    const black=0xff000000, white=0xffffffff;
    const ground=day?white:black, ink=day?black:white;
    for (let i=0,j=0;i<count;i++,j+=4) {
      luma[i]=(data[j]*77+data[j+1]*150+data[j+2]*29)>>8;
    }
    for (let y=0,i=0;y<h;y++) {
      const v=y/h;
      for (let x=0;x<w;x++,i++) {
        const u=x/w, rank=(screen[(y&7)*8+(x&7)]+.5)/64;
        const l=luma[i], mean=(luma[i-2]+luma[i+2]+luma[i-2*w]+luma[i+2*w])*.25;
        const edge=Number.isFinite(mean) ? l-mean : 0;
        const weight=day ? (238-l-edge*.9)/145 : (l+edge*.85-24)/157;
        const amount=clamp(weight);
        // A fixed dot can turn on only once. There is no temporal noise.
        const radial=Math.abs(Math.sqrt(((u-.495)*1.5)**2+(v-.445)**2)-.36);
        birth[i]=rank<amount ? 85+radial*485+v*205+(rank/amount)*265 : 65535;
        clear[i]=795+v*427+Math.sin(u*11+v*5)*45+rank*285;
      }
    }
    let previous=-1;
    return ms=>{
      const step=Math.floor(ms/33);
      if (step===previous) return;
      previous=step;
      for(let i=0;i<count;i++) dots[i]=ms>=clear[i]?0:ms>=birth[i]?ink:ground;
      g.putImageData(picture,0,0);
    };
  }

  // Motion-compensated feedback. A damaged block predicts its next pixels
  // from the previous displayed frame, not the input. Neighbouring blocks
  // share a velocity. Sparse fresh blocks leave trails until the repair wave.
  function datamosh(g,picture,w,h) {
    const block=12, cols=w/block, rows=h/block;
    const src=new Uint32Array(picture.data.buffer);
    const frames=[g.createImageData(w,h),g.createImageData(w,h)];
    const buffers=frames.map(f=>new Uint32Array(f.data.buffer));
    const tiles=[];
    let seed=0x396d37;
    const hash=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for (let y=0;y<rows;y++) {
      const v=y/rows, band=Math.floor(y/3);
      const drift=Math.sin(band*2.1)*.58+Math.sin(v*18)*.57;
      const streak=hash()>.77;
      const rowDelay=hash()*92;
      for(let x=0;x<cols;x++) {
        const u=x/cols, group=Math.floor(x/4);
        const wave=Math.sin(group*.58+band*.74);
        const vx=(drift+wave*.32+(hash()-.5)*.23)*(streak?1.75:1);
        const vy=Math.sin(u*12+v*9)*.31+(hash()-.5)*.14;
        const wake=70+rowDelay+v*290+wave*34+hash()*58;
        const repair=690+v*465+wave*98+rowDelay+hash()*235;
        tiles.push({x:x*block,y:y*block,vx,vy,wake,repair,
          refresh:streak?17:5+Math.floor(hash()*7),shift:Math.floor(hash()*13)});
      }
    }
    let lastStep=-1,front=0;
    function predict(step) {
      const ms=step*(1000/30), from=buffers[front], out=buffers[front^1];
      const power=(1-ramp(ms,660,1280))*w*.013;
      for (const tile of tiles) {
        const {x,y,vx,vy,wake,repair,refresh,shift}=tile;
        const fresh=ms>=repair || ms<wake || (step+shift)%refresh===0;
        const pixels=fresh?src:from;
        const dx=ms<wake?w*.096*vx:fresh?0:power*vx;
        const dy=ms<wake?w*.029*vy:fresh?0:power*vy;
        const sx=Math.max(0,Math.min(w-block,x-Math.round(dx)));
        const sy=Math.max(0,Math.min(h-block,y-Math.round(dy)));
        for(let j=0,a=y*w+x,b=sy*w+sx;j<block;j++,a+=w,b+=w) {
          for(let k=0;k<block;k++) out[a+k]=pixels[b+k];
        }
      }
      front^=1;
    }
    return ms=>{
      const step=Math.floor(ms*30/1000);
      if (step===lastStep) return;
      // Bound catch-up on slow devices. A jump never replays an entire film.
      for(let n=Math.max(lastStep+1,step-1);n<=step;n++) predict(n);
      lastStep=step;
      g.putImageData(frames[front],0,0);
    };
  }

  function prepareScene(source) {
    const isPrint=effect==='dither';
    const width=view.getBoundingClientRect().width;
    const w=layer.width=Math.min(isPrint?864:1080, Math.max(360,
      Math.round(width/(isPrint?1.4:1)/36)*36));
    const h=layer.height=w*2/3;
    const g=layer.getContext('2d',{willReadFrequently:true});
    if (!g) return null;
    g.drawImage(source,0,0,w,h);
    const picture=g.getImageData(0,0,w,h);
    return (isPrint?dither:datamosh)(g,picture,w,h,root.dataset.theme==='light');
  }


  function controls() {
    const en = root.lang === 'en';
    summary.setAttribute('aria-label', en ? 'More options' : '更多選項');
    replay.hidden = !enabled();
    replay.textContent = en ? 'Replay intro' : '重播開場';
    toggle.hidden = !active;
    toggle.textContent = paused ? (en ? 'Resume' : '繼續播放') : (en ? 'Pause' : '暫停動畫');
    if (!entry()) extras.open = false;
  }
  function finish() {
    cancelAnimationFrame(frame);
    frame = 0;
    active = paused = false;
    draw = null;
    view.style.removeProperty('opacity');
    layer.style.removeProperty('opacity');
    layer.width = layer.height = 1;
    for (const el of [view,panel]) {
      el.removeAttribute('data-projecting');
      el.style.removeProperty('--beam');
    }
    layer.dataset.intro = 'complete';
    root.setAttribute('data-scene-ready','');
    controls();
  }
  function reveal(el,start,stop) {
    const p = Math.min(1,Math.max(0,(elapsed-start)/(stop-start)));
    el.style.setProperty('--beam',(140*p-18).toFixed(2)+'%');
  }
  function paint() {
    try { draw(elapsed); } catch { return finish(); }
    view.style.opacity = ramp(elapsed,50,effect==='dither'?275:390);
    layer.style.opacity = 1-ramp(elapsed,1320,1540);
    reveal(panel,stacked.matches ? 730 : 250,duration);
  }
  function tick(now) {
    frame = 0;
    elapsed += Math.max(0,now-last);
    last = now;
    if (elapsed >= duration || busy()) return finish();
    paint();
    if (active) frame = requestAnimationFrame(tick);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (active && !paused && !document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function launch() {
    if (!enabled() || busy()) return finish();
    const source = view.querySelector(root.dataset.theme==='light' ? '.realm-day' : '.realm-night');
    if (!source.naturalWidth) return finish();
    try { draw = prepareScene(source); } catch { return finish(); }
    if (!draw) return finish();
    layer.dataset.effect = effect;
    elapsed = 0;
    active = true;
    paused = false;
    layer.dataset.intro = 'projection';
    view.setAttribute('data-projecting','');
    panel.setAttribute('data-projecting','');
    paint();
    root.setAttribute('data-scene-ready','');
    controls();
    schedule();
  }

  function closeMenu() {
    extras.open = false;
    summary.focus({preventScroll:true});
  }
  document.addEventListener('keydown',e=>{ if (e.key==='Escape' && extras.open) closeMenu(); });
  document.addEventListener('pointerdown',e=>{ if (!extras.contains(e.target)) extras.open = false; });
  document.addEventListener('focusin',e=>{ if (!extras.contains(e.target)) extras.open = false; });
  extras.addEventListener('click',e=>{ if (e.target.closest('a')) closeMenu(); });
  toggle.addEventListener('click',()=>{ paused=!paused; controls(); schedule(); });
  replay.addEventListener('click',()=>{ closeMenu(); launch(); });
  document.addEventListener('visibilitychange',schedule);
  for (const name of ['pointerdown','input','focusin','submit']) {
    panel.addEventListener(name,()=>{ if (!root.hasAttribute('data-scene-ready') || active) finish(); });
  }
  still.addEventListener('change',finish);
  new MutationObserver(changes=>{
    if (changes.some(change=>change.attributeName!=='lang')) finish();
    else {
      controls();
      if (entry() && document.activeElement.closest('.languages')) document.querySelector('.languages [aria-pressed="false"]')?.focus({preventScroll:true});
    }
  }).observe(root,{attributes:true,attributeFilter:['data-entry','lang','data-theme']});

  // A slow or missing illustration must never delay sign-in or replay over it later.
  const source = view.querySelector(root.dataset.theme==='light' ? '.realm-day' : '.realm-night');
  if (!enabled() || source.complete) launch();
  else {
    controls();
    const timeout = setTimeout(()=>{ if (!root.hasAttribute('data-scene-ready')) finish(); },1000);
    source.addEventListener('load',()=>{
      clearTimeout(timeout);
      if (!root.hasAttribute('data-scene-ready')) launch();
    },{once:true});
    source.addEventListener('error',()=>{ clearTimeout(timeout); finish(); },{once:true});
  }
})();


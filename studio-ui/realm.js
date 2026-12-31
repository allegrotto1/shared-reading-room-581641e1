// One pass of light. No background loop or pointer tracking after the reveal.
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

  // Native text stays available if the Jinghua lettering sheet cannot load.
  const letteringSheet = new Image();
  const sheetURL = new URL('realm-jinghua.svg',document.currentScript.src);
  async function prepareLettering() {
    const response = await fetch(sheetURL);
    if (!response.ok) return;
    letteringSheet.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await response.text());
    await letteringSheet.decode();
    root.style.setProperty('--song-art','url("'+letteringSheet.src+'")');
    root.setAttribute('data-song','');
  }
  prepareLettering().catch(()=>{});

  // Only trace the local artwork, once per theme. CSS exposes the narrow
  // illuminated band above the image. The form never goes through a canvas.
  function trace(source) {
    if (layer.dataset.source === source.src) return;
    const w = layer.width = 1008, h = layer.height = 672;
    const g = layer.getContext('2d');
    if (!g) return;
    delete layer.dataset.source;
    g.drawImage(source,0,0,w,h);
    const src = g.getImageData(0,0,w,h).data, out = g.createImageData(w,h);
    const day = root.dataset.theme === 'light';
    const luma = new Float32Array(w*h);
    for (let i=0; i<luma.length; i++) luma[i]=src[i*4]*.3+src[i*4+1]*.55+src[i*4+2]*.15;
    for (let i=w+1;i<luma.length-w-1;i++) {
      const dx=luma[i+1]-luma[i-1], dy=luma[i+w]-luma[i-w];
      const strength=Math.sqrt(dx*dx+dy*dy);
      if (strength<5) continue;
      const offset=i*4;
      out.data[offset]=day ? 47 : 115+strength;
      out.data[offset+1]=day ? 127 : 196+strength;
      out.data[offset+2]=day ? 139 : 255;
      out.data[offset+3]=Math.min(222,strength*4);
    }
    g.putImageData(out,0,0);
    layer.dataset.source = source.src;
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
    reveal(view,0,stacked.matches ? 1160 : 1670);
    reveal(panel,stacked.matches ? 730 : 250,duration);
  }
  function tick(now) {
    frame = 0;
    elapsed += Math.max(0,now-last);
    last = now;
    if (elapsed >= duration || busy()) return finish();
    paint();
    frame = requestAnimationFrame(tick);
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
    try { trace(source); } catch { layer.width = 0; }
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


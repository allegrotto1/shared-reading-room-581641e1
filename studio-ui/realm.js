// Artwork coordinates are independent of the responsive framing. Only light is animated.
(() => {
  'use strict';
  const root = document.documentElement;
  const layer = document.getElementById('realmLight');
  const toggle = document.getElementById('realmMotion');
  const ctx = layer.getContext('2d');
  if (!ctx) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;

  const random = Math.random;
  const dust = Array.from({length:85}, () => ({
    x:760 + (random()-.5)*1170, y:random()*670, speed:5+random()*18,
    size:.9+random()*2.7, phase:random()*tau
  }));
  const flecks = Array.from({length:135}, () => ({
    x:772+(random()+random()-1)*485, y:804+random()*181, phase:random()*tau,
    length:2+random()*21, rate:1.3+random()*2
  }));

  // Reuse the soft halo instead of rebuilding a filter for each light, each frame.
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const brush = halo.getContext('2d');
  const glow = brush.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'#fffbe9');
  glow.addColorStop(.14,'#c5f8f1ec');
  glow.addColorStop(.42,'#82d4df66');
  glow.addColorStop(1,'#3050ff00');
  brush.fillStyle = glow;
  brush.fillRect(0,0,128,128);
  function flare(x,y,w,h,opacity) {
    ctx.globalAlpha = opacity;
    ctx.drawImage(halo,x-w,y-h,w*2,h*2);
  }
  function arc(a,b,r,opacity,width) {
    ctx.globalAlpha = opacity;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(cx,cy,rx*r,ry*r,0,a,b);
    ctx.stroke();
  }

  let time = 0, last = 0, frame = 0, paused = false;
  let pulse = -10, hover = 0, target = 0;
  const replay = document.getElementById('realmReplay');
  let day, cx, cy, rx, ry, source, started, projection, contours;
  const duration = 4.85;
  const smooth = (x,a,b) => {
    const t = Math.min(1,Math.max(0,(x-a)/(b-a)));
    return t*t*(3-2*t);
  };
  function scene() {
    day = root.dataset.theme === 'light';
    [cx,cy,rx,ry] = day ? [757,450,386,388] : [760,459,364,362];
    source = document.querySelector(day ? '.realm-day' : '.realm-night');
    contours = null;
  }

  // Find fine detail on the static scene once. The drawing surface contains only
  // local artwork. It never samples the page or the form.
  function trace() {
    const w = 1008, h = 672;
    const plate = document.createElement('canvas');
    plate.width = w; plate.height = h;
    const g = plate.getContext('2d');
    if (!g) return null;
    g.drawImage(source,0,0,w,h);
    let src;
    try { src = g.getImageData(0,0,w,h).data; } catch { return null; }
    const out = g.createImageData(w,h);
    const luma = new Float32Array(w*h);
    for (let i=0; i<luma.length; i++) luma[i]=src[i*4]*.3+src[i*4+1]*.55+src[i*4+2]*.15;
    for (let i=w+1;i<luma.length-w-1;i++) {
      const dx=luma[i+1]-luma[i-1], dy=luma[i+w]-luma[i-w];
      const strength=Math.sqrt(dx*dx+dy*dy);
      if (strength<5) continue;
      const offset=i*4;
      out.data[offset]=115+strength;
      out.data[offset+1]=196+strength;
      out.data[offset+2]=255;
      out.data[offset+3]=Math.min(255,strength*(day?5:4));
    }
    g.putImageData(out,0,0);
    return plate;
  }

  // Coordinates describe the final front elevation and depth of each vertex.
  // Back-project once. The camera arcs into alignment with the garden window.
  function model() {
    const lines=[];
    function point(x,y,z) {
      const k=1-z/1450;
      return [(x-cx)*k,(y-cy)*k,z];
    }
    function path(n,at,alpha=.55,width=1.35,colour='#a4e6ff') {
      const nodes=[];
      for(let i=0;i<=n;i++) nodes.push(point(...at(i/n)));
      lines.push({nodes,alpha,width,colour});
    }
    function rail(x,y,a,b,z,opacity=.7,width=1.25) {
      path(1,u=>[x+u*(a-x),y+u*(b-y),z],opacity,width);
    }
    // Distant mountains drawn as receding contour lines.
    for(let j=0; j<3; j++) for(let k=0; k<18; k++) {
      path(88,u=>{
        const x=116+u*1300;
        const s=7*u+j*2+k*.014;
        const y=(day?493:305)+j*84+k*4-63*Math.sin(s)-19*Math.cos(3*s)-9*Math.sin(6*s);
        return [x,y,-400+j*83+k*2];
      },.11+.15*(k===0),1.15,'#6eccf2');
    }
    if (!day) {
      // Ruled tile roof with a lifted ridge, projecting rafters and interlocking beams.
      function roof(u,v) {
        const lift=Math.pow(u,2.64);
        const x=488+465*u+v*(96*u-13);
        const crest=345-155*lift;
        return [x,crest+(360-crest)*v*v+12*v,-92+v*174];
      }
      for(let i=0; i<59; i++) path(15,v=>roof(i/58,v),.64,1.25);
      for(let j=0; j<=17; j++) path(56,u=>roof(u,j/17),j===0||j===17 ? .99:.23,j===0?3:1.1);
      for(let j=0; j<12; j++) rail(482+j*12,366+j*5.25,1120,366+j*5.25,88-j*11,.63,1.15);
      for(let i=0; i<5; i++) {
        const x=619+110*i;
        for(const n of [-7,0,7]) rail(x+n,410,x+n,461,-50,.63);
        for(let j=0;j<6;j++) rail(x-31+j*4,384+j*4,x+31-j*4,384+j*4,28,.61,1.6);
        for(let j=1;j<11;j++) rail(x+j*10,421,x+j*10,456,-90,.25);
      }
      for(const y of [457,463,476,481,487,766,779,794]) rail(390,y,1129,y,45,.76,1.7);
      for(let i=0;i<82;i++) rail(397+i*9,463,394+i*9,479,62,.7,1.1);
      for(let j=0;j<15;j++) rail(403,497+18*j,1116,497+18*j,26,.12,1);
      for(let i=0;i<41;i++) rail(400+i*18,487,400+i*18,765,26,.11,1);
      // Sinuous trunk and delicate, radiating pine canopies.
      for(let j=0;j<9;j++) path(54,u=>[
        1109-u*536,684-157*Math.sin(2.81*u)-19*u-29*Math.sin(6*u)+j*2.2*(1-u),127+55*u
      ],.47,1.3,'#a5fffa');
      for (const [x,y,r] of [[917,494,115],[821,521,101],[657,587,116],[755,560,76],[1032,520,82]]) {
        for(let k=0;k<10;k++) path(31,u=>[x+r*(2*u-1),y+k*3-29*Math.sin(u*Math.PI)+5*Math.sin(14*u+k*.1),177+k],.49,1,'#b4ffed');
      }
    } else {
      // Slender segmented stems, curved leaves and magnolia branch.
      for(let j=0;j<11;j++) {
        const x=981+j*33;
        const stem=u=>[x-110*u*u+24*Math.sin(3*u+j),790-u*711,-108+j*31];
        for(let k=0;k<3;k++) path(25,u=>{const [a,b,z]=stem(u);return [a+k*2.6,b,z];},.51);
        for(let i=1;i<9;i++) {
          const [a,b,z]=stem(i/9);
          rail(a-4,b,a+10,b,z,.85,1.8);
          for(let h=-2;h<3;h++) {
            const dx=40*h*Math.cos(i+j*.3);
            path(10,u=>[a+dx*u,b-26*Math.sin(Math.PI*u)+h*12*u,z+18*u],.66,1.5,'#9dfff1');
          }
        }
      }
      for(let k=0;k<9;k++) path(52,u=>[368+551*u,470-243*u-100*Math.sin(3.9*u)+k*3*(1-u),106+47*u],.56);
      for (const [x,y,r] of [[645,198,38],[713,151,33],[844,163,42],[942,187,33],[539,322,35],[686,389,25],[495,466,35]]) {
        for (let j=0;j<7;j++) {
          const a=j*tau/7;
          path(30,u=>{
            const s=r*Math.sin(u*Math.PI),n=a+.52*Math.cos(Math.PI*u);
            return [x+s*Math.cos(n),y+s*Math.sin(n),155+s];
          },.62,1.25,'#d3ebff');
        }
      }
    }
    return lines;
  }

  function project(t) {
    const settle = 1-smooth(t,.35,3.25);
    const yaw=-.48*settle, c=Math.cos(yaw), s=Math.sin(yaw);
    const pitch=.135*settle;
    const rise = smooth(t,.06,1.97);
    const floor = day ? 840 : 799;
    const front = floor+24-rise*850;
    const fade = 1-smooth(t,3.0,duration);
    // A moving, soft-edged aperture exposes the unmoving full colour art below.
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=1;
    ctx.fillStyle='#071727';
    ctx.fillRect(0,0,1536,1024);
    ctx.globalCompositeOperation='lighter';
    flare(cx,floor,624,266,.44);
    flare(cx,floor,622,9,.72);
    flare(cx,cy,543,536,.15*rise);
    // Perspective water grid and interference across the surface.
    ctx.lineWidth=1.2; ctx.strokeStyle='#77ceff'; ctx.globalAlpha=.35;
    ctx.beginPath();
    for (let i=-17;i<=17;i++) {
      ctx.moveTo(cx+i*19,floor); ctx.lineTo(cx+i*67,1025);
    }
    for(let j=0;j<24;j++) {
      const d=Math.pow(((j+t*1.7)%24)/24,2);
      ctx.moveTo(0,floor+d*234);ctx.lineTo(1536,floor+d*234);
    }
    ctx.stroke();
    for (let i=0;i<46;i++) {
      const d=dust[i], x=cx+(d.x-cx)*(.92+.08*Math.sin(t*.9+d.phase));
      const height=(floor-front)*(.35+.64*d.size/3.6);
      const grad=ctx.createLinearGradient(0,floor,0,floor-height);
      grad.addColorStop(0,'#86dbff');grad.addColorStop(1,'#233ccc00');
      ctx.globalAlpha=.028+.024*Math.sin(d.phase+t*1.6);
      ctx.fillStyle=grad;ctx.beginPath();
      ctx.moveTo(cx+(x-cx)*.4,floor+35);
      ctx.lineTo(x-22,floor-height);
      ctx.lineTo(x+25,floor-height);ctx.fill();
    }
    ctx.save();
    ctx.beginPath();ctx.rect(0,front,1536,Math.max(0,floor-front));ctx.clip();
    const fine = smooth(t,.88,2.3);
    if (contours && fine>0) {
      ctx.globalAlpha=fine*.94;
      ctx.drawImage(contours,0,0,1536,1024);
    }
    // Group consecutive strokes with the same material to minimise draw calls.
    let prev=null;
    for(const line of projection) {
      if(!prev || line.colour!==prev.colour || line.alpha!==prev.alpha || line.width!==prev.width) {
        if(prev) ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle=line.colour;
        ctx.lineWidth=line.width;
        ctx.globalAlpha=line.alpha*(1-.72*fine);
        prev=line;
      }
      let start=true;
      for(const [x,y,z] of line.nodes) {
        const depth=z*c-x*s;
        const k=1450/(1450-depth-y*pitch);
        const u=cx+(x*c+z*s)*k,v=cy+(y-depth*pitch)*k;
        if(start) ctx.moveTo(u,v);
        else ctx.lineTo(u,v);
        start=false;
      }
    }
    if(prev) ctx.stroke();
    ctx.strokeStyle='#b1eaff';
    for(let i=-3;i<=3;i++) arc(0,tau,1+i*.018,i===0 ? .95:.23,i===0?2.6:1.1);
    for(const d of dust) {
      const y=front+(floor-front)*(.5+.49*Math.sin(d.phase+t*.38));
      flare(d.x,y,3+d.size,3+d.size,.42+.34*Math.sin(t*3+d.phase));
    }
    ctx.restore();
    if (day) {
      // Restrict the hologram to the garden so that it dissolves into the paper.
      const vignette=ctx.createRadialGradient(cx,cy,375,cx,cy,529);
      vignette.addColorStop(0,'#000');
      vignette.addColorStop(1,'#0000');
      ctx.globalCompositeOperation='destination-in';
      ctx.globalAlpha=1;
      ctx.fillStyle=vignette;
      ctx.fillRect(0,0,1536,1024);
      ctx.globalCompositeOperation='lighter';
    }
    if (t<2.1) {
      flare(cx,front,539,42,.36);
      flare(cx,front,600,4,.52);
    }
    const reveal = smooth(t,2.55,4.71);
    if (reveal>0) {
      const y=1200-reveal*1400;
      flare(cx,y,534,42,.29*fade);
      const mask=ctx.createLinearGradient(0,y-165,0,y+160);
      mask.addColorStop(0,'#000');
      mask.addColorStop(1,'#0000');
      ctx.globalCompositeOperation='destination-in';
      ctx.globalAlpha=1;
      ctx.fillStyle=mask;
      ctx.fillRect(0,0,1536,1024);
    }
  }
  function launch() {
    projection=null;
    if (!reduce.matches && root.hasAttribute('data-entry') && source.naturalWidth) {
      contours ||= trace();
      projection=model();
      started=time;
      layer.dataset.intro='projection';
    }
    paint();
    root.setAttribute('data-scene-ready','');
  }
  function paint() {
    ctx.clearRect(0,0,1536,1024);
    if (!root.hasAttribute('data-entry') || reduce.matches) return;
    if (projection && time-started<duration) {
      project(time-started);
      return;
    }
    projection = null;
    if (layer.dataset.intro!=='complete') layer.dataset.intro='complete';
    const t = time - (started || 0);
    const age = time-pulse;
    hover += (target-hover)*.12;
    ctx.globalCompositeOperation = 'lighter';
    // The moon gate's rim and reflection are independent of the static artwork.
    const angle = t*.40 - 2.5;
    const x = cx + rx*Math.cos(angle), y = cy + ry*Math.sin(angle);
    ctx.strokeStyle = day ? '#ffda9e' : '#94f2ea';
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,1536,day ? 841 : 797);
    ctx.clip();
    arc(0,tau,1,.055+.025*Math.sin(t*1.4)+hover*.09,5);
    for (let i=1;i<=10;i++) arc(angle-i*.094,angle,1,.048,3);
    flare(x,y,57,57,.58);
    flare(x,y,68,3,.85);
    flare(x,y,3,32,.79);
    flare(x,y,10,10,.94);
    ctx.restore();
    for (const f of flecks) {
      const phase = t*f.rate + f.phase;
      const strength = Math.max(0,Math.sin(phase));
      if (strength<.25) continue;
      flare(f.x+7*Math.sin(phase*.68),f.y+(day?42:0)+2*Math.sin(phase),
            f.length*strength,1.5+strength, (day ? .24 : .47)*strength**3);
    }
    for (const d of dust) {
      if (day) {
        // Falling magnolia petals. A slow drift and faster spin around the long axis.
        if (d.size<2.75) continue;
        const v = (d.y + t*d.speed*1.9)%850;
        const u = d.x + 35*Math.sin(t*.67+d.phase)+v*.046;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = .72*Math.sin(Math.PI*v/850);
        ctx.fillStyle = d.phase>3 ? '#d68482' : '#efada0';
        ctx.beginPath();
        ctx.ellipse(u,v,d.size*2,d.size*(.24+.72*Math.abs(Math.sin(t+d.phase))),t+d.phase,0,tau);
        ctx.fill();
        ctx.restore();
      } else {
        const lift = (d.y+t*d.speed)%775;
        const light = Math.sin(lift*Math.PI/775)*(.5+.5*Math.sin(t*1.5+d.phase));
        if (light>.1) flare(d.x+Math.sin(t*.5+d.phase)*21,795-lift,d.size*1.5,d.size*1.5,.83*light);
      }
    }
    if (age<2.3) {
      ctx.globalCompositeOperation = day ? 'source-over' : 'lighter';
      if (day) ctx.strokeStyle='#80684e';
      for (const lag of [0,.28,.56]) {
        const p = (age-lag)/1.7;
        if (p<0 || p>1) continue;
        const r = 1+.37*(1-(1-p)**2);
        arc(0,tau,r,.59*(1-p)**2,2.2);
        arc(0,tau,r,.095*(1-p)**2,12);
      }
    }
  }
  // Keep the backing store proportional to the screen on small devices.
  new ResizeObserver(([entry])=>{
    if (!entry.contentRect.width) return;
    const h = Math.min(512,Math.ceil(entry.contentRect.width * (window.devicePixelRatio || 1)/3));
    if (layer.width === h*3) return;
    layer.width = h*3;
    layer.height = h*2;
    ctx.setTransform(h/512,0,0,h/512,0,0);
    if (!reduce.matches && root.hasAttribute('data-entry')) paint();
  }).observe(layer);
  function tick(now) {
    frame = requestAnimationFrame(tick);
    const ms = now-last;
    if (ms<32) return;
    time += ms/1000;
    last = now;
    paint();
  }
  function sync() {
    const enabled = root.hasAttribute('data-entry') && !reduce.matches;
    const playing = enabled && !paused && !document.hidden;
    const changed = day !== (root.dataset.theme === 'light');
    if (changed) scene();
    toggle.hidden = replay.hidden = !enabled;
    toggle.toggleAttribute('data-paused',paused);
    const en = root.lang === 'en';
    const label = paused ? (en?'Play animation':'播放動畫') : (en?'Pause animation':'暫停動畫');
    toggle.setAttribute('aria-label',label);
    toggle.title = label;
    replay.title = en ? 'Replay intro' : '重播開場';
    replay.setAttribute('aria-label',replay.title);
    if (changed && !paused) launch();
    else if (changed) { projection = null; paint(); }
    root.toggleAttribute('data-animating',playing);
    if (playing && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!playing && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      target = hover = 0;
      root.removeAttribute('data-over-ring');
    }
    if (!enabled) { projection = null; ctx.clearRect(0,0,1536,1024); }
  }
  function onRing(event) {
    if (!frame || event.target.closest('a,button,input,form,label')) return false;
    const box = layer.getBoundingClientRect();
    const dx = (event.clientX-box.left)*1536/box.width-cx;
    const dy = (event.clientY-box.top)*1024/box.height-cy;
    return Math.hypot(dx/rx,dy/ry)<1.065;
  }
  window.addEventListener('pointermove',event=>{
    if (!frame || event.pointerType!=='mouse') return;
    target = Number(onRing(event));
    root.toggleAttribute('data-over-ring',Boolean(target));
  },{passive:true});
  window.addEventListener('click',event=>{
    if (onRing(event) && time-pulse>.65) {
      projection = null;
      pulse = time;
    }
  });
  toggle.addEventListener('click',()=>{ paused=!paused; sync(); });
  replay.addEventListener('click',()=>{ paused=false; sync(); launch(); });
  for (const img of document.querySelectorAll('.realm-view img')) {
    img.addEventListener('load',()=>{ if (img===source && !paused) launch(); });
  }
  document.addEventListener('visibilitychange',sync);
  reduce.addEventListener('change',sync);
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-entry','lang','data-theme']});
  sync();
})();

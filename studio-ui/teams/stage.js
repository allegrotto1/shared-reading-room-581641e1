/* Room 7 miniature, made from geometric primitives. No external textures or services. */
import * as T from '../../office-pilot/vendor/build/three.module.js';
import {TEAMS, TEAM} from './core.js?v=29grok1';
const team=['#28b88f','#528bff','#a777f0','#ff964d','#92b7f4','#f678af'].map(color=>({color}));
const defaults={angle:.32,tilt:.646,zoom:1,panX:0,panZ:0};
const seat=[[-1.14,.18],[2.02,-1.24],[2.03,.63],[-.37,-1.46]];
const slot=(r,i)=>[r.x+seat[i][0],r.z+seat[i][1]];
const ringColours=[0x43cc9e,0x6799f9,0xa97af3,0xf69447,0x708ace,0xf477ae];
const white=0xfffaf1, timber=0xe0a873, oak=0xffd197, ink=0x26314c, metal=0x6a7899;
const colors=[0x27b994,0x528bff,0xa777f0,0xff964d,0x476799,0xf678af];
const colors2=[0x9af3d3,0x9bd8ff,0xdcbcff,0xffdb91,0xffcd48,0xffc0e1];
const pi=Math.PI;
function group(p,x=0,y=0,z=0) {const g=new T.Group();g.position.set(x,y,z);p?.add(g);return g;}
let seed=345;
function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647;}
function texture(w,h,fn) {
  const can=document.createElement('canvas');can.width=w;can.height=h;const ctx=can.getContext('2d');
  fn(ctx,w,h);
  const tex=new T.CanvasTexture(can);
  tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=4; return tex;
}
function rr(c,x,y,w,h,r,color) {
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
}
function ellipse(c,x,y,rx,ry,col) {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*pi);c.fillStyle=col;c.fill();
}
function drawSky(night) {
  return texture(1024,464,(c,w,h)=>{
    let g=c.createLinearGradient(0,0,0,h);
    [night?'#253477':'#6bc9fd',night?'#8866bc':'#ffe4be'].forEach((col,i)=>g.addColorStop(i,col));
    c.fillStyle=g;c.fillRect(0,0,w,h);
    ellipse(c,754,105,54,54,night?'#ffeecc':'#fff6c7');
    if(night){
      ellipse(c,737,88,48,48,'#43458e');
      for(let i=0;i<80;i++)ellipse(c,rnd()*w,rnd()*220,1.8,1.8,'#fffeea');
    }else{
      for(const [x,y] of [[112,99],[390,162],[869,178],[195,198],[514,62]]){
        const cl='#ffffffc7';rr(c,x-60,y-10,120,20,10,cl);ellipse(c,x-25,y-10,21,15,cl);ellipse(c,x+6,y-14,26,19,cl);
      }
    }
    c.fillStyle=night?'#313265':'#9bc7dc';
    c.beginPath();c.moveTo(0,h);for(let i=0;i<=w;i+=8)c.lineTo(i,271+22*Math.sin(i/40)+15*Math.cos(i/80)+30*Math.cos(i/53));c.lineTo(w,h);c.fill();
    for(let i=0;i<2;i++){
      for(let x=0;x<w;x+=24+rnd()*17){
        let bw=20+30*rnd(),bh=48+rnd()*104;
        const base=414-i*6;
        const front=night?['#41467d','#282c55']:['#accee1','#719bc0'];
        if(x>227&&x<263)bh=256;
        if(x>585&&x<617)bh=188;
        rr(c,x,base-bh,bw,bh,2,front[i]);
        rr(c,x+bw*.68,base-bh,bw*.32,bh,1,night?'#242b5c':'#92b4d3');
        rr(c,x+bw*.2,base-bh-6,bw*.52,6,1,front[i]);
        if(bh>170)rr(c,x+bw*.48,base-bh-37,3,38,1,front[i]);
        for(let y=base-bh+8;y<base-2;y+=10)for(let j=x+3;j<x+bw-4;j+=8)if(rnd()>.32)rr(c,j,y,4,4,1,night?'#ffd097':'#dff3ff99');
      }
    }
    rr(c,0,403,w,65,0,night?'#424284':'#64b8dc');
    for(let j=0;j<90;j++)rr(c,rnd()*w,403+rnd()*60,8+rnd()*35,2,1,'#ffffff6a');
    if(!night){
      c.fillStyle='#ffffff27';for(const x of [150,540,879]){c.beginPath();c.moveTo(x,0);c.lineTo(x+98,0);c.lineTo(x-150,h);c.lineTo(x-251,h);c.fill();}
    }
  });
}
function screenMap(i) {
  return texture(384,240,(c,w,h)=>{
    const color=team[i].color;
    rr(c,0,0,w,h,10,'#182238');rr(c,0,0,w,30,3,'#313c55');
    for(let k=0;k<3;k++)ellipse(c,14+k*15,15,4.5,4.5,['#ff7971','#ffce74','#4dd9ab'][k]);
    rr(c,10,41,52,188,5,'#28324a');
    for(let k=0;k<6;k++)rr(c,16,52+k*19,22+15*rnd(),6,3,'#667898');
    if(i===5){
      rr(c,74,42,297,184,7,'#faf6e9');
      ellipse(c,268,110,36,36,'#ffb457');
      c.beginPath();c.moveTo(75,195);c.lineTo(173,106);c.lineTo(235,179);c.lineTo(290,149);c.lineTo(370,219);c.lineTo(75,219);c.fillStyle=color;c.fill();
      rr(c,91,60,90,12,5,'#454455');rr(c,91,82,51,7,3,'#8b8c9c');
    }else if(i===3||i===2){
      for(let j=0;j<8;j++){let a=32+rnd()*133;rr(c,88+j*34,213-a,21,a,4,j%2?'#85cbfa':color);}
    }else{
      for(let j=0;j<11;j++){
        let x=82+(i===0?j%2*74:[0,17,36,17,17,0][j%6]);
        for(let k=0;k<(i===0?1:3);k++){const s=i===0?197*rnd()+52:13+rnd()*82;
        rr(c,x,48+j*16,Math.min(368-x,s),8,3,['#6eefc9','#7ca5ff','#d498f3','#fdbd86','#d7e8fc'][(i+j+k)%5]); x+=s+10;}
      }
    }
  });
}
function shape(w,h,d,r=0,n=5) {
  if(!r)return new T.BoxGeometry(w,h,d);
  r=Math.min(w/2,h/2,d/2,r);
  const geo=new T.BoxGeometry(2,2,2,n,n,n);
  const pos=geo.attributes.position,norm=geo.attributes.normal,v=new T.Vector3(),a=new T.Vector3();
  const calc=q=>Math.sign(q)*Math.max(0,Math.abs(q)-1/n);
  for(let i=0;i<pos.count;i++) {
    a.fromBufferAttribute(pos,i);
    v.set(calc(a.x),calc(a.y),calc(a.z)).normalize();
    pos.setXYZ(i,Math.sign(a.x)*(w*.5-r)+v.x*r,Math.sign(a.y)*(h*.5-r)+v.y*r,Math.sign(a.z)*(d*.5-r)+v.z*r);
    norm.setXYZ(i,v.x,v.y,v.z);
  }
  return geo;
}
// Combine fixed opaque pieces once. The robots' moving joints remain separate.
function bake(g) {
  g.updateWorldMatrix(true,true);
  const inv=g.matrixWorld.clone().invert(), m=new T.Matrix4(), nm=new T.Matrix3(),v=new T.Vector3();
  const pieces=[];let count=0,icount=0;
  g.traverse(o=>{
    if(o.isMesh && o.material.isMeshStandardMaterial && !o.material.map && !o.userData.live){
      pieces.push(o);count+=o.geometry.attributes.position.count;icount+=o.geometry.index.count;
    }
  });
  if(!count)return;
  const p=new Float32Array(count*3),n=new Float32Array(count*3),c=new Float32Array(count*3),ix=new Uint32Array(icount);
  let base=0,offset=0;
  pieces.forEach(o=>{
    m.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(m);
    const geo=o.geometry,src=geo.attributes.position;
    for(let k=0;k<src.count;k++){
      let j=(base+k)*3;
      v.fromBufferAttribute(src,k).applyMatrix4(m).toArray(p,j);
      v.fromBufferAttribute(geo.attributes.normal,k).applyNormalMatrix(nm).toArray(n,j);
      o.material.color.toArray(c,j);
    }
    for(let k=0;k<geo.index.count;k++)ix[offset++]=base+geo.index.array[k];
    o.removeFromParent(); base+=src.count;
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('normal',new T.BufferAttribute(n,3));geo.setAttribute('color',new T.BufferAttribute(c,3));geo.setIndex(new T.BufferAttribute(ix,1));
  const o=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  o.castShadow=o.receiveShadow=true;g.add(o);return o;
}

function orient(pose,hint){
  let change=(hint-pose)%(2*pi);
  if(change>pi)change-=2*pi;if(change< -pi)change+=2*pi;
  return change;
}
function sign(text,accent){
  return texture(512,130,(c)=>{
    rr(c,0,0,512,130,22,'#19283d');rr(c,23,28,11,74,5,accent);
    c.font='bold 62px "Studio Geist", sans-serif';c.fillStyle='#fffaf3';c.textAlign='center';c.fillText(text,269,88,415);
  });
}
// A shared aisle passes through each pair of offices. The route is reversed
// on return, so even the smallest worker gets back to its own stool.
const aisle=.78;
const bayColumns=[-2.29,-1.11,1.11,2.29];
const bayRows=[-.014,1.415];
const bayZ=-8.966;
const loungePlaces=[[-1.07,1.86,.83],[1.07,1.86,-.83],[0,1.05,0]];

export function deskRoute(room,index){
  const {x}=room;
  const way=[];
  if(index>=10){
    // Operators step to the side of the big desk. The outer assistants
    // back out of their row before turning into the central aisle.
    const j=index%10-1;
    if(j<0)way.push([x+.126,-11.20],[x+1.39,-11.20],[x+1.39,-9.59],[x,-9.59]);
    else{
      const dx=bayColumns[j%4],z=bayZ+bayRows[Math.floor(j/4)];
      way.push([x+dx,z]);
      if(Math.abs(dx)>2)way.push([x+dx,z-.46],[x,z-.46]);
      else way.push([x,z]);
    }
    way.push([x,-5.97],[x+aisle,-5.41]);
  }else{
    const [dx,dz]=seat[index],z=room.z;
    way.push([x+dx,z+dz],[x+aisle,z+dz]);
  }
  way.push([x+aisle,0]);
  return way;
}

// Time advances only with the visible animation. One traveller at a time
// reserves the crossing. The group shares a conversation, never a timer
// that sends everyone back to work at once.
export class LoungeBreaks {
  constructor(bots,random=Math.random){
    this.random=random;
    this.time=0;this.next=3.6+random()*1.6;
    this.pools=[[],[],[]];this.decks=[[],[],[]];
    this.group=[];this.turn=0;this.round=0;
    for(const b of bots){
      if(!b.visible||b.state!=='work')continue;
      this.pools[b.lane].push(b);
    }
  }
  shuffle(list){
    for(let i=list.length-1;i>0;i--){
      const j=Math.floor(this.random()*(i+1));
      [list[j],list[i]]=[list[i],list[j]];
    }
    return list;
  }
  pick(lane){
    const deck=this.decks[lane];
    if(!deck.length){
      const shuffled=this.shuffle(this.pools[lane].slice());
      // Open with a pair of the large characters, then rotate every seat.
      if(!this.round)shuffled.sort((a,b)=>Number(a.index===0)-Number(b.index===0));
      if(shuffled.at(-1)?.lastRound===this.round-1&&shuffled.length>1)shuffled.unshift(shuffled.pop());
      deck.push(...shuffled);
    }
    const b=deck.pop();
    b.lastRound=this.round;
    return b;
  }
  begin(){
    const pair=this.round===0?[0,2]:this.shuffle([0,1,2]);
    if(this.round>0&&this.random()<.58)pair.length=2;
    const lanes=pair.sort((a,b)=>a-b);
    this.group=lanes.map((lane,i)=>{
      const b=this.pick(lane);
      const index=lanes.length===3&&i===1?2:i===0?0:1;
      const [x,z,dir]=loungePlaces[index];
      b.place=index;b.chatDir=dir;
      b.itinerary=[...b.route,[x*1.17,0],[x*1.17,.69],[x,z]];
      return b;
    });
    this.queue=this.shuffle(this.group.slice());
    this.round++;
    this.returning=false;
  }
  step(dt){
    if(dt<=0)return;
    this.time+=dt;
    const now=this.time,rand=this.random;
    if(this.walker&&!this.walker.path.length){
      const b=this.walker;
      b.state=this.returning?'work':'idle';
      b.dir=this.returning?b.homeDir:b.chatDir;
      b.arrived=now;
      this.walker=null;
      if(this.queue.length)this.next=now+.52+rand()*1.09;
      else if(!this.returning){
        this.returning=true;
        this.queue=this.shuffle(this.group.slice());
        this.next=now+6.6+rand()*3.5;
      }else{
        this.group=[];this.next=now+10+rand()*9;
      }
    }
    if(!this.walker&&now>=this.next){
      if(!this.group.length)this.begin();
      const b=this.queue.shift();
      this.walker=b;
      b.path=this.returning?b.itinerary.slice(0,-1).reverse():b.itinerary.slice(1);
      b.state=this.returning?'returning':'leaving';
      b.speed=(b.index===0?2.65:3.06)+rand()*.45;
      b.departed=now;
    }
    const guests=this.group.filter(b=>b.state==='idle');
    if(guests.length<2){
      if(guests.length)guests[0].dir=guests[0].chatDir;
      this.speaker=null;this.turn=0;return;
    }
    if(!guests.includes(this.speaker)||now>=this.turn){
      const options=guests.filter(b=>b!==this.speaker);
      this.speaker=options[Math.floor(rand()*options.length)];
      this.talkStart=now;
      this.turn=now+1.48+rand()*.76;
    }
    for(const b of guests){
      const other=b===this.speaker?guests.find(a=>a!==b):this.speaker;
      const dx=other.p.position.x-b.p.position.x,dz=other.p.position.z-b.p.position.z;
      // Keep a three-quarter view of each face while turning towards the speaker.
      const toward=orient(b.chatDir,Math.atan2(dx,dz));
      b.dir=b.chatDir+Math.max(-.37,Math.min(.37,toward*.32));
    }
  }
}

export class Floor {
  constructor(root,onPick,onBreak=()=>{}) {
    this.onBreak=onBreak;
    seed=345;
    this.root=root;this.onPick=onPick;this.config={...defaults};
    this.mat=new Map();this.geo=new Map();this.bots=new Map();this.glows=[];this.typingBars=[];this.lamps=[];this.pods=new Map();
    this.hit=[];this.abort=new AbortController();this.focus='';this.live=true;
    this.labels=[...root.querySelectorAll('[data-room]')];this.frameNo=0;this.prev=0;this.t=0;
    this.paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.canvas=root.querySelector('canvas');
    const context=this.canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power',preserveDrawingBuffer:true});
    if(!context)throw Error('webgl');
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,context,antialias:true,alpha:true,powerPreference:'low-power'});
    const scene=this.scene=new T.Scene(),renderer=this.renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.7));
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    this.camera=new T.OrthographicCamera(-9,9,8,-8,.1,120);
    this.light=new T.HemisphereLight(0xfffaff,0xffdbc9,1.63);
    this.key=new T.DirectionalLight(0xfff2de,1.97);this.key.position.set(-4,15,7);this.key.castShadow=true;
    const sh=this.key.shadow;sh.mapSize.set(2048,2048);sh.bias=-.00035;sh.normalBias=.025;sh.radius=2.4;
    Object.assign(sh.camera,{left:-19,right:19,top:19,bottom:-19,near:.25,far:42});sh.camera.updateProjectionMatrix();
    this.fill=new T.DirectionalLight(0xe1ebff,.77);this.fill.position.set(4,4,-6);
    scene.add(this.light,this.key,this.fill);
    this.softTex=texture(128,128,(c)=>{
      const grad=c.createRadialGradient(64,64,1,64,64,64);
      grad.addColorStop(0,'#ffffff');grad.addColorStop(.5,'#ffffffb5');grad.addColorStop(.78,'#ffffff46');grad.addColorStop(1,'#ffffff00');c.fillStyle=grad;c.fillRect(0,0,128,128);
    });
    this.daySky=drawSky(false);this.darkSky=drawSky(true);this.windows=[];
    this.room=group(scene);this.architecture(this.room);
    for(const r of TEAMS)this.office(this.room,r);
    this.commons(this.room);this.codexWing(this.room);bake(this.room);
    this.ray=new T.Raycaster();this.bind();this.resize();
    this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(root);
    this.io=new IntersectionObserver(entries=>{this.live=entries[0].isIntersecting;this.refresh();});this.io.observe(root);
    this.tick=ms=>{
      this.raf=0;
      if(this.gone||!this.live||document.hidden||this.paused)return;
      if(ms-this.prev>=39){
        const delta=Math.min(.12,(ms-this.prev)/1000);this.prev=ms;this.t+=delta;
        this.pose(delta);this.draw();
      }
      this.raf=requestAnimationFrame(this.tick);
    };
  }
  material(col) {
    if(col?.isMaterial)return col;
    if(!this.mat.has(col))this.mat.set(col,new T.MeshStandardMaterial({color:col,roughness:.76}));
    return this.mat.get(col);
  }
  cached(key,fn){if(!this.geo.has(key))this.geo.set(key,fn());return this.geo.get(key);}
  place(p,geo,col,x,y,z) {
    const obj=new T.Mesh(geo,this.material(col));obj.position.set(x,y,z);
    obj.castShadow=obj.receiveShadow=true;p.add(obj);return obj;
  }
  box(p,x,y,z,w,h,d,col,r=0,seg=5) {
    return this.place(p,this.cached([w,h,d,r,seg].join(','),()=>shape(w,h,d,r,seg)),col,x,y,z);
  }
  ball(p,x,y,z,w,h,d,col,seg=12) {
    const obj=this.place(p,this.cached('s'+seg,()=>new T.SphereGeometry(1,seg,Math.max(6,seg*.7|0))),col,x,y,z);
    obj.scale.set(w,h,d);return obj;
  }
  cyl(p,x,y,z,top,bottom,h,col,seg=20) {
    return this.place(p,this.cached(['c',top,bottom,h,seg].join(','),()=>new T.CylinderGeometry(top,bottom,h,seg)),col,x,y,z);
  }
  tube(p,a,b,r,col) {
    const u=new T.Vector3(...a),v=new T.Vector3(...b),c=u.clone().lerp(v,.5);
    const ob=this.cyl(p,c.x,c.y,c.z,r,r,u.distanceTo(v),col,10);
    ob.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());return ob;
  }
  flat(p,x,y,z,w,h,tex,transparent=false) {
    const mat=new T.MeshBasicMaterial({map:tex,transparent,depthWrite:!transparent});
    const geo=this.cached('plane',()=>new T.PlaneGeometry(1,1));const o=this.place(p,geo,mat,x,y,z);
    o.scale.set(w,h,1);o.castShadow=o.receiveShadow=false;return o;
  }
  ao(p,x,y,z,w,d,strength=.26,color=0x613747) {
    const o=this.flat(p,x,y,z,w,d,this.softTex,true);o.rotation.x=-pi/2;
    o.material.color.setHex(color);o.material.opacity=strength;return o;
  }
  planter(p,x,y,z,s,pot=white) {
    const g=group(p,x,y,z);g.scale.setScalar(s);
    this.ao(g,0,.008,0,1.33,1.03,.33);
    this.cyl(g,0,.285,0,.39,.3,.56,pot,18);
    this.cyl(g,0,.54,0,.41,.41,.12,pot);
    this.cyl(g,0,.6,0,.354,.355,.026,0x684632);
    for(let i=0;i<10;i++){
      const a=2*pi*i/10+.14;
      const h=.9+rnd()*.59+(i<3?.54:0),l=.19+rnd()*.32;
      let dx=Math.cos(a)*l,dz=Math.sin(a)*l;
      this.tube(g,[0,.56,0],[dx,h,dz],.017,0x347957);
      const leaf=this.ball(g,dx,h,dz,.151+rnd()*.068,.36+rnd()*.13,.096,[0x2e8868,0x4db470,0x77b557,0x286e59,0x70c77e][i%5],9);
      leaf.rotation.order='YXZ';leaf.rotation.y=-a;leaf.rotation.z=-.35-rnd()*.59;leaf.rotation.x=.22;
    }
  }
  bookset(p,x,y,z,num,s=1) {
    const g=group(p,x,y,z);g.scale.setScalar(s);
    for(let i=0;i<num;i++){
      const a=.38+rnd()*.22;
      this.box(g,.136*i,a/2,0,.12,a,.29,[0x687ae0,0xff966b,0xffc450,0x4caf9c,0xffe2bc,0x757ab1][i%6],.012,3);
      this.box(g,.136*i,a*.76,.146,.081,.03,.012,white);
    }
  }

  station(p,i) {
    const accent=colors[i],secondary=colors2[i];
    const desk=group(p,0,0,.018);
    // Thin woven mat, chair, five-wheel base.
    this.box(desk,0,.019,.18,3.318,.035,2.936,[0xacdfd1,0xaec7f5,0xd3c2f4,0xffd3a9,0xb5c0d8,0xf9c4dc][i],.017);
    this.ao(desk,0,.044,.408,4.08,3.2,.29);
    this.ao(desk,.134,.05,-.323,1.58,1.246,.38);
    const chair=group(desk,.134,0,-.342);
    this.cyl(chair,0,.36,0,.09,.09,.539,metal);
    for(let k=0;k<5;k++){
      let a=k*2*pi/5;
      const x=Math.cos(a)*.498,z=Math.sin(a)*.498;
      this.tube(chair,[0,.194,0],[x,.152,z],.038,ink);
      this.ball(chair,x,.123,z,.085,.089,.084,0x394154);
    }
    this.box(chair,0,.672,0,1.075,.249,1.017,ink,.115);
    this.box(chair,0,.71,0,1.071,.236,1.025,accent,.115);
    this.box(chair,0,1.058,-.45,1.089,1.064,.252,ink,.124);
    this.box(chair,0,1.135,-.431,.999,.938,.312,accent,.15);
    for(let s of [-1,1]){
      this.box(chair,s*.535,.85,0,.074,.396,.074,metal,.03);
      this.box(chair,s*.535,1.033,0,.116,.111,.61,ink,.055);
    }
    // Rounded tabletop, storage, desk rails and accessories.
    const top=1.021;
    for(const s of [-1,1]){
      this.box(desk,s*1.243,.468,.946,.123,.885,.994,white,.058);
      this.box(desk,s*1.243,.106,.946,.208,.148,1.106,0xe8e0db,.062);
    }
    this.box(desk,0,.825,1.284,2.493,.158,.083,0xd49966,.02);
    this.box(desk,0,.894,.905,2.998,.142,1.248,timber,.063);
    this.box(desk,0,.961,.905,3.058,.134,1.292,0xffd7a7,.06);
    this.box(desk,-.89,.48,1.023,.635,.839,.878,0xdbb797,.055);
    for(let j=0;j<3;j++){
      this.box(desk,-.89,.221+j*.26,1.484,.594,.238,.087,white,.036);
      this.box(desk,-.89,.258+j*.26,1.541,.158,.037,.035,metal,.015);
    }
    this.box(desk,.116,top+.021,.742,1.284,.03,.652,0x4f5770,.014);
    this.box(desk,.08,top+.068,.722,.88,.073,.369,0xfcfcf2,.035);
    for(let j=0;j<3;j++)for(let k=0;k<9;k++)this.box(desk,-.283+.091*k,top+.111,.613+j*.093,.073,.023,.061,k%5?0xb5c1d1:accent,.007,3);
    this.ball(desk,.658,top+.089,.687,.091,.065,.124,white);
    // Screen angled towards the worker, power light, hinge and trackpad.
    const pc=group(desk,-.992,top,.862);
    pc.rotation.y=1.385;
    this.ao(pc,0,.023,0,1.364,.79,.34);
    this.box(pc,0,.057,0,.564,.071,.493,metal,.033);
    this.box(pc,0,.333,-.059,.148,.576,.134,metal,.042);
    const panel=group(pc,0,.729,0);panel.rotation.x=-.112;
    this.box(panel,0,0,0,1.313,.889,.14,0x363852,.067);
    this.box(panel,0,0,-.073,1.238,.78,.037,0x545d78,.018);
    this.box(panel,0,.015,-.104,.196,.138,.021,secondary,.01);
    const screen=this.flat(panel,0,.012,.076,1.198,.748,screenMap(i));
    this.glows.push(screen);
    const cursor=this.box(panel,-.352,-.235,.083,.183,.027,.012,new T.MeshBasicMaterial({color:secondary}),.005);
    cursor.castShadow=false;this.typingBars.push(cursor);
    this.ball(panel,.487,-.396,.072,.023,.013,.01,0x75f7cd);
    if(i%2===1)this.planter(desk,1.107,1.034,.636,.363,secondary);
    else{
      for(let j=0;j<3;j++){
        const b=this.box(desk,1.077,1.071+.066*j,.662,.414,.074,.501,[accent,white,secondary][j],.018);
        b.rotation.y=.114*j;
      }
    }
    const mug=group(desk,.853,1.032,1.23);
    this.ao(mug,0,.01,0,.5,.407,.313);
    this.cyl(mug,0,.146,0,.132,.114,.289,i%2?secondary:white);
    this.cyl(mug,0,.292,0,.104,.104,.009,0x55392c);
    const handle=this.place(mug,this.cached('handle',()=>new T.TorusGeometry(.079,.023,6,12)),i%2?secondary:white,-.127,.146,0);
    handle.rotation.z=pi/2;
    // Small articulated task light.
    if(i===0||i===2||i===4) {
      const lamp=group(desk,1.312,1.034,1.297);
      this.cyl(lamp,0,.036,0,.135,.15,.068,ink);
      this.tube(lamp,[0,0,0],[.084,.438,0],.026,ink);
      this.tube(lamp,[.084,.438,0],[-.088,.71,0],.024,ink);
      this.ball(lamp,.084,.438,0,.048,.048,.048,0xffba4e);
      this.cyl(lamp,-.1,.692,0,.074,.163,.173,0xffb639).rotation.z=-.437;
      this.ball(lamp,-.14,.624,0,.113,.067,.11,new T.MeshBasicMaterial({color:0xfff8d1}));
      const warm=this.ao(lamp,-.436,.016,-.16,1.529,.868,.61,0xffba5c);warm.material.blending=T.AdditiveBlending;
      const shine=this.flat(lamp,-.154,.59,.074,.753,.758,this.softTex,true);shine.material.opacity=.35;
      shine.material.blending=T.AdditiveBlending;shine.material.color.setHex(0xffc753);
      this.lamps.push(shine,warm);
    }
  }

  architecture(p){
    this.ao(p,0,-.583,-3.06,26.6,24.7,.86,0x061025);
    this.box(p,0,-.36,-3.1,17.96,.42,18.18,0x686487,.185);
    this.box(p,0,-.189,-3.1,17.99,.297,18.23,0xe6ad7d,.119);
    this.box(p,0,-.079,-3.1,17.86,.14,18.14,0xffe0bd,.056);
    for(let row=-10;row<19;row++){
      let x=-8.80;const z=-5.61+row*.62;
      for(let i=0;x<8.79;i++){
        const length=Math.min(i===0?.98+(row+12)%3*1.15:3.98,8.8-x);
        this.box(p,x+length/2,-.013,z,Math.max(.005,length-.014),.03,.611,[0xf4cea1,0xf7d5ae,0xffdfb5,0xf4cda4][(row+i+12)%4]);
        x+=length;
      }
    }
    const rear=group(p,0,0,-6.2);
    {const p=rear;
    this.box(p,0,1.72,-5.85,17.88,3.48,.21,0xe5e3fb,.09);
    this.box(p,0,3.451,-5.85,17.91,.128,.28,white,.06);
    this.box(p,-8.807,1.73,.335,.226,3.47,12.47,0xffe5cc,.085);
    this.box(p,-8.807,3.458,.335,.26,.12,12.53,white,.056);
    for(const x of [-5.8,5.8]){
      this.box(p,x,1.96,-5.661,5.16,2.47,.209,0xe3b082,.074);
      const win=this.flat(p,x,1.966,-5.525,4.967,2.231,this.daySky);
      this.windows.push(win);
      for(let i=-1;i<=1;i++)this.box(p,x+1.82*i,1.966,-5.48,.064,2.285,.1,white,.02);
      this.box(p,x,2.819,-5.48,5,.062,.087,white,.018);
      this.box(p,x,.758,-5.42,5.29,.152,.563,white,.06);
      this.planter(p,x-2.26,.845,-5.39,.416);
    }
    this.box(p,0,2.53,-5.6,4.64,1.271,.22,white,.106);
    this.flat(p,0,2.53,-5.477,4.415,1.091,sign('STUDIO   /  07','#d3f7a4'),true);
    this.box(p,0,1.414,-5.462,4.64,.12,.643,timber,.044);
    this.bookset(p,-1.979,1.473,-5.36,7,1.03);
    this.planter(p,1.788,1.473,-5.393,.427);
    for(const i of [-1,0,1]){
      this.box(p,i*.49,1.561,-5.34,.395,.16,.291,[0xc38bf4,0xffac5f,0x83dba4][i+1],.033);
    }
    }
    const clock=group(p,-8.57,2.31,-3.93);clock.rotation.y=pi/2;
    this.cyl(clock,0,0,0,.66,.66,.167,ink,40).rotation.x=pi/2;
    this.cyl(clock,0,0,.102,.58,.58,.059,white,40).rotation.x=pi/2;
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      this.box(clock,Math.sin(a)*.488,Math.cos(a)*.488,.141,.027,.077,.024,ink).rotation.z=-a;
    }
    this.tube(clock,[0,0,.157],[.316,.145,.157],.031,ink);
    this.tube(clock,[0,0,.157],[-.217,.262,.157],.038,ink);
    this.box(p,-8.633,1.644,-1.59,.12,1.771,2.437,timber,.058);
    this.box(p,-8.551,1.644,-1.59,.06,1.62,2.28,white,.028);
    for(let j=0;j<6;j++){
      const z=-2.32+j%3*.727,y=1.312+Math.floor(j/3)*.672;
      this.box(p,-8.505,y,z,.046,.497,.536,[0x89d9c6,0xffa18f,0xf4ca65,0x879deb,0xabb5df,0xffcd8b][j],.017).rotation.x=(rnd()-.5)*.24;
      for(let i=0;i<3;i++)this.box(p,-8.475,y+.083-.085*i,z,.012,.025,.361,white);
    }
    for(const x of [-2.91,2.91])for(const z of [-3.27,3.29]){
      const h=z<0?1.46:1.01;
      this.box(p,x,h/2,z,.139,h,4.94,z<0?0xa8b9cd:0xede3d8,.052);
      this.box(p,x,h,z,.195,.113,4.986,white,.044);
    }
    for(const x of [-8.8,8.8]){
      this.box(p,x,.383,3.19,.179,.78,5.336,0xe3d5ef,.071);
      this.box(p,x,.775,3.19,.232,.094,5.36,white,.041);
    }
    this.box(p,8.8,.548,-3.164,.178,1.09,5.484,0xe3d5ef,.074);
    this.box(p,8.8,1.086,-3.164,.224,.106,5.51,white,.044);
    // Floor inlays between the offices.
    for(const z of [-.49,.5])for(const x of [-5,5])this.box(p,x,.011,z,7.27,.016,.049,0xdbb68d);
    this.cyl(p,0,.023,.013,.89,.89,.036,0x506076,48);
    this.cyl(p,0,.049,.013,.79,.79,.022,0xe2f4d3,48);
    this.cyl(p,0,.065,.013,.72,.72,.018,0x587881,48);
    for(let i=-1;i<=1;i++)this.cyl(p,i*.293,.081,0,.074,.074,.027,white,16);
    // Short partitions leave one opening aligned with each desk aisle.
    for(const centre of [-5.8,5.8]){
      const x=centre-1.305;
      this.box(p,x,.648,.928,2.82,1.27,.18,0xefdecb,.073);
      this.box(p,x,1.298,.928,2.87,.104,.226,white,.036);
      const side=Math.sign(x);this.planter(p,centre+side*2.35,.007,1.46,.63);
      this.box(p,x,.79,1.091,2.769,.519,.186,0xebe5db,.038);
      for(let i=0;i<3;i++)this.box(p,x-.936+i*.923,.784,1.198,.797,.412,.032,[0x82cbb4,0xe7ae4b,0xff91ae][i],.012);
    }
    this.planter(p,-7.993,.012,-5.011,.999);
    this.planter(p,7.943,.012,-4.956,.83,0xffa259);
    this.planter(p,-8.134,.012,5.121,.953);
    this.planter(p,8.346,.012,4.896,.666);
  }
  // Rear extension. Its three hardware bays belong to a single OpenAI team.
  codexWing(p){
    this.bays=[];
    const colors=[0x83b8ff,0x55cfa5,0xb3a4ff];
    for(const side of [1]){
      this.box(p,side*8.803,.5,-8.891,.184,1.014,5.897,0xa1b6cb,.089);
      this.box(p,side*8.803,1.022,-8.891,.215,.095,5.931,white,.036);
    }
    for(const x of [-2.91,2.91]){
      this.box(p,x,.449,-9.263,.129,.894,5.202,0x7297a6,.041);
      this.box(p,x,.908,-9.263,.191,.105,5.227,white,.044);
    }
    for(const [k,device] of ['msi','mac','lab'].entries()){
      const x=(k-1)*5.8,accent=colors[k],zone=group(p,x,0,bayZ);
      this.box(zone,0,.025,.012,5.631,.048,5.438,[0xbcd9ee,0xbde6d8,0xd6d6fb][k],.024);
      this.box(zone,0,.057,2.684,5.601,.04,.104,accent,.018);
      const terminal=group(zone,.04,.054,-2.025);terminal.scale.setScalar(.648);
      this.station(terminal,1);
      const screen=this.glows.at(-1),cursor=this.typingBars.at(-1);
      const light=new T.MeshBasicMaterial({color:0x768793});
      const lamp=this.box(zone,-1.983,.881,-1.872,.657,.112,.561,light,.045);lamp.castShadow=false;
      this.box(zone,-1.983,.455,-1.872,.727,.765,.726,ink,.049);
      for(let i=0;i<4;i++){
        this.box(zone,-1.983,.222+i*.159,-1.497,.583,.104,.028,metal,.013);
        this.box(zone,-2.179,.221+i*.159,-1.466,.092,.055,.031,light,.012);
      }
      this.planter(zone,2.30,.053,-1.98,.62,white);
      this.box(zone,-1.63,.428,2.654,2.12,.788,.139,ink,.067);
      this.flat(zone,-1.63,.462,2.731,2.05,.61,sign(['CODEX  /  MSI','CODEX  /  MAC','CODEX  /  LAB'][k],['#8fbefa','#60f9c9','#cfbdff'][k]),true);
      this.box(zone,-1.63,.84,2.652,2.08,.05,.127,light,.02);
      const hit=new T.Mesh(this.cached('bay-hit',()=>new T.BoxGeometry(5.61,1.17,5.625)),new T.MeshBasicMaterial({visible:false}));
      hit.position.set(x,.586,-8.96);hit.userData={team:'openai',device};this.scene.add(hit);this.hit.push(hit);
      for(let j=0;j<8;j++){
        const dx=bayColumns[j%4],dz=bayRows[Math.floor(j/4)];
        this.box(zone,dx,.31,dz+.459,.983,.107,.508,j%2?oak:0xffddb4,.049);
        for(const side of [-1,1])this.box(zone,dx+side*.371,.188,dz+.461,.068,.282,.368,white,.03);
        this.box(zone,dx-.287,.53,dz+.483,.443,.333,.045,ink,.018).rotation.y=1.146;
        this.box(zone,dx-.262,.543,dz+.493,.395,.28,.055,accent,.017).rotation.y=1.146;
        this.box(zone,dx+.104,.382,dz+.41,.408,.047,.163,white,.021);
        this.cyl(zone,dx,.186,dz,.196,.18,.258,accent,14);
      }
      this.bays.push({device,light,screen,cursor,x});
    }
  }
  updateBays(row){
    let visible=0;
    for(const [k,bay] of this.bays.entries()){
      const station=row.stations?.find(s=>s.device===bay.device);
      const state=station?.state||'unknown',on=state==='work';
      bay.light.color.set(({work:0x39f9af,review:0xffb853,idle:0x83caff,old:0xab8790})[state]||0x708099);
      bay.screen.material.color.setScalar(on?1:.29);bay.cursor.visible=on;
      const staff=row.known?row.members.filter(w=>w.device===bay.device&&(w.state==='work'||w.state==='review')):[];
      for(let j=0;j<=8;j++){
        // The blue-capped operator marks a working machine. Only named roster entries fill the eight child seats.
        const person=j?staff[j-1]:on||state==='review'?{state}:null;
        const idx=10+k*10+j,old=this.bots.get('openai'+idx);
        if(!person){if(old)old.p.visible=old.visible=false;continue;}
        const bot=old||this.worker({id:'openai',bot:1},idx);
        bot.route=deskRoute(bay,idx);bot.lane=k;
        const [x,z]=bot.route[0];
        bot.p.scale.setScalar(j?.371:.642);
        bot.p.position.set(x,.096,z);bot.homeDir=bot.dir=.152;bot.p.rotation.y=bot.dir;
        bot.p.visible=bot.visible=true;bot.state=person.state;
        bot.hit.userData.device=bay.device;bot.hit.userData.worker=person.id||'';
        if(j)visible++;
      }
    }
    this.root.dataset.visibleCodex=String(visible);
  }
  office(p,r){
    const i=r.bot,g=group(p,r.x,0,r.z),col=ringColours[i];
    this.box(g,0,.015,.08,5.432,.035,3.951,[0xb6e4d5,0xadcdf7,0xd8cbf5,0xffddaa,0xbacff2,0xfadcdf][i],.017);
    this.box(g,0,.038,2.008,5.401,.016,.094,col);
    const table=group(g,seat[0][0]-.118,.035,seat[0][1]+.285);table.scale.setScalar(.912);
    this.station(table,i);
    const pods=[];
    for(let j=1;j<seat.length;j++){
      const [x,z]=slot(r,j),mini=group(this.scene,x,.044,z);
      this.cyl(mini,0,.252,.602,.074,.154,.484,metal);
      this.box(mini,0,.506,.619,1.196,.115,.612,oak,.055);
      this.box(mini,.11,.587,.542,.601,.065,.297,white,.022);
      const panel=group(mini,-.327,.832,.704);panel.rotation.y=1.303;
      this.box(panel,0,0,0,.642,.497,.062,ink,.029);
      this.box(panel,0,.022,.031,.538,.361,.032,colors2[i],.016);
      for(let k=0;k<3;k++)this.box(panel,-.021,.116-.092*k,.052,.361-.038*k,.041,.012,colors[i]);
      bake(mini);mini.visible=false;mini.traverse(o=>{o.castShadow=false;});
      pods.push(mini);
    }
    this.pods.set(r.id,pods);
    const target=new T.Mesh(this.cached('room-hit',()=>new T.BoxGeometry(5.58,1.04,4.64)),new T.MeshBasicMaterial({visible:false}));
    target.position.set(r.x,.52,r.z);target.userData.team=r.id;this.scene.add(target);this.hit.push(target);
  }
  commons(p){
    const g=group(p,0,.014,3.02);
    this.cyl(g,0,.012,.188,2.336,2.336,.037,0xffd897,64);
    this.cyl(g,0,.038,.188,2.207,2.207,.028,0xe9a174,64);
    this.cyl(g,0,.061,.188,2.042,2.042,.021,0xffc690,64);
    const sofa=(x,z,angle,accent)=>{
      const c=group(g,x,.061,z);c.rotation.y=angle;
      for(let v of [-1,1]){
        this.cyl(c,v*.759,.155,0,.106,.068,.312,timber);
        this.box(c,v*.525,.409,.02,1.022,.364,.943,accent,.118);
        this.box(c,v*.497,.842,-.383,.986,.863,.369,accent,.152).rotation.x=-.094;
        this.box(c,v*1.024,.583,-.014,.234,.536,.962,accent,.112);
      }
      this.box(c,-.628,.813,-.091,.581,.547,.217,white,.094).rotation.z=.183;
    };
    sofa(-2.303,.053,pi/2,0x4eb6a4);
    sofa(2.30,.053,-pi/2,0xf5a73e);
    const hit=new T.Mesh(this.cached('coffee-hit',()=>new T.BoxGeometry(5.34,1.02,4.75)),new T.MeshBasicMaterial({visible:false}));
    hit.position.set(0,.53,3.10);hit.userData.team='lounge';this.scene.add(hit);this.hit.push(hit);
    const c=group(g,0,.079,.117);this.ao(c,0,.026,0,2.116,1.716,.313);
    this.cyl(c,0,.244,0,.169,.364,.434,timber);
    this.cyl(c,0,.496,0,.795,.794,.139,white,40);
    this.cyl(c,0,.568,0,.766,.766,.032,oak,40);
    for(let i=0;i<3;i++){
      const x=.483*Math.cos(2.09*i),z=.483*Math.sin(2.09*i);
      this.cyl(c,x,.692,z,.119,.091,.227,[0x478fa5,white,0xf47b60][i]);
      this.cyl(c,x,.811,z,.103,.103,.014,0x633528);
    }
    this.planter(c,0,.592,0,.332);
    for(const j of [-1,1]){
      this.planter(g,j*2.251,0,1.977,.724);
      this.cyl(g,j*1.096,.249,2.046,.39,.346,.458,[0x77b6ee,0xed858e][j<0?0:1],24);
      this.cyl(g,j*1.096,.478,2.046,.391,.39,.061,white,24);
    }
  }
  worker(room,index){
    const i=room.bot, p=group(this.scene);p.scale.setScalar(index?.514:.91);
    const col=colors[i],col2=colors2[i];
    const body=group(p,0,.702,0);
    this.box(body,0,.322,0,.758,.721,.621,col,.23,7);
    this.box(body,0,.374,.302,.463,.343,.094,white,.042);
    this.box(body,.006,.417,.366,.241,.062,.033,col,.015);
    this.cyl(body,0,.717,0,.203,.236,.205,ink);
    bake(body);const legs=[];
    for(const side of [-1,1]){
      const leg=group(body,.196*side,.035,0);
      this.box(leg,0,-.14,0,.304,.34,.304,col,.121);
      this.box(leg,0,-.349,.007,.284,.452,.287,white,.126);
      this.box(leg,0,-.559,.069,.319,.226,.488,col,.112);
      bake(leg);legs.push(leg);
    }
    const arms=[];
    for(const s of [-1,1]){
      const arm=group(body,.393*s,.484,.078);
      arm.rotation.y=-s*.165;
      this.ball(arm,0,0,0,.163,.171,.165,col);
      this.tube(arm,[0,0,0],[.056*s,-.169,.285],.111,white);
      this.ball(arm,.056*s,-.163,.294,.139,.132,.132,ink);
      this.tube(arm,[.056*s,-.169,.285],[.01,-.114,.606],.11,col);
      this.ball(arm,.016,-.092,.677,.143,.128,.182,white);
      bake(arm);arms.push(arm);
    }
    const head=group(body,0,1.084,0);
    this.box(head,0,0,0,1.21,1.014,1.028,0xfffcf7,.364,9);
    this.box(head,0,-.024,.323,1.157,.77,.487,col,.241,9);
    this.box(head,0,-.031,.386,1.117,.727,.478,0x192743,.235,9);
    this.box(head,0,-.019,.431,1.068,.659,.438,0x182038,.218,9);
    this.ball(head,-.309,.147,.628,.092,.026,.01,0x495370);
    for(const s of [-1,1]){
      this.cyl(head,.584*s,.007,0,.267,.267,.145,col,24).rotation.z=pi/2;
      this.cyl(head,.669*s,.008,0,.179,.179,.056,col2,18).rotation.z=pi/2;
      this.cyl(head,.699*s,.008,0,.115,.115,.018,col,18).rotation.z=pi/2;
    }
    if(i===0){ // mint sprout
      this.tube(head,[0,.457,0],[0,.68,0],.038,0x1c8759);
      for(let s of [-1,1])this.ball(head,.119*s,.686,0,.178,.078,.094,s<0?0x2ec682:0x71d872).rotation.z=s*.414;
    }else if(i===1){ // baseball cap
      this.ball(head,0,.389,0,.6,.272,.51,col,24);
      this.box(head,.072,.417,.418,1.03,.09,.477,col,.043);
      this.ball(head,0,.654,0,.082,.052,.08,col2);
      this.box(head,0,.518,.481,.215,.113,.037,white,.017);
    }else if(i===2){ // two bobble antennae
      for(const s of [-1,1]){
        this.tube(head,[.212*s,.36,0],[.338*s,.679,.008],.043,col);
        this.ball(head,.338*s,.685,.008,.117,.117,.117,col);
      }
    }else if(i===3){ // pointed ears
      for(const s of [-1,1]){
        const ear=this.cyl(head,.378*s,.529,.024,.054,.234,.446,col,4);ear.rotation.z=-s*.317;ear.rotation.y=pi/4;
        this.cyl(head,.382*s,.527,.157,.012,.103,.215,0xffcd9f,4).rotation.z=-s*.317;
      }
    }else if(i===4){ // mustard headband and boom mic
      const arch=this.place(head,this.cached('band',()=>new T.TorusGeometry(.583,.066,8,32,pi)),col2,0,.015,0);arch.scale.y=1.015;
      this.tube(head,[-.654,-.003,.103],[-.55,-.224,.46],.022,ink);
      this.tube(head,[-.55,-.224,.46],[-.34,-.257,.629],.021,ink);
      this.ball(head,-.315,-.257,.635,.121,.049,.06,col2);
    }else{ // flower clip
      for(let j=0;j<6;j++){
        const a=j*pi/3;
        this.ball(head,.406+.156*Math.sin(a),.363+.158*Math.cos(a),.422,.113,.12,.091,j%2?0xff83ba:0xff589f);
      }
      this.ball(head,.41,.366,.511,.108,.11,.083,0xffd649);
    }
    bake(head);
    const eyes=[];
    const eyeColor=new T.MeshBasicMaterial({color:[0x79ffdb,0x82e8ff,0xe2bcff,0xffd999,0xffeb9d,0xffbbdf][i]});
    for(const s of [-1,1]){
      const eye=this.box(head,.209*s,-.003,.655,.09,.207,.05,eyeColor,.025);
      eyes.push(eye);
      this.ball(head,.326*s,-.147,.629,.075,.023,.02,new T.MeshBasicMaterial({color:col2}));
    }
    const smile=group(head,0,-.115,.66);
    for(const s of [-1,1])this.tube(smile,[0,-.028,0],[s*.067,.003,0],.016,eyeColor);

    this.ao(p,0,.008,0,1.861,1.61,.37);
    const hit=this.place(p,this.cached('bot-hit',()=>new T.BoxGeometry(1.3,2.7,1.2)),new T.MeshBasicMaterial({visible:false}),0,1.338,0);
    hit.userData.team=room.id;hit.userData.actor=true;this.hit.push(hit);
    p.traverse(o=>{o.castShadow=false;});
    if(!this.chatTex)this.chatTex=texture(144,111,c=>{
      rr(c,5,6,134,84,40,'#fffcf8');c.beginPath();c.moveTo(34,69);c.lineTo(37,107);c.lineTo(78,71);c.fillStyle='#fffcf8';c.fill();
      for(let a=-1;a<=1;a++)ellipse(c,72+a*28,48,8,8,'#48666c');
    });
    const chat=new T.Sprite(new T.SpriteMaterial({map:this.chatTex,transparent:true,depthWrite:false,depthTest:false}));
    chat.scale.set(.894,.704,1);chat.renderOrder=30;p.add(chat);
    const b={p,index,chat,head,legs,arms,eyes,body,hit,phase:rnd()*10,path:[],state:'idle',dir:0,visible:false};
    this.bots.set(room.id+index,b);return b;
  }
  sync(rows,_reserved,night){
    if(this.night!==night){
      this.night=night;
      for(const win of this.windows)win.material.map=night?this.darkSky:this.daySky;
      this.light.color.set(night?0xd3dbff:0xfffaff);this.light.groundColor.set(night?0xe2b2c1:0xffdbc9);
      this.light.intensity=night?1.42:1.56;this.fill.color.set(night?0x999df4:0xe1ebff);
      this.fill.intensity=night?1.01:.77;this.key.color.set(night?0xffd3a1:0xfff2de);this.key.intensity=night?1.51:1.78;
      for(const l of this.lamps)l.visible=night;
    }
    // Theme and language updates leave every journey at its current frame.
    if(!this.breaks){
      this.updateBays(rows.find(o=>o.id==='openai'));
      for(const [ri,r] of TEAMS.entries()){
        const row=rows.find(o=>o.id===r.id),pods=this.pods.get(r.id);
        this.glows[ri].material.color.setScalar(1);
        this.typingBars[ri].visible=true;
        const staff=row.members.filter(w=>!w.device);
        for(let j=0;j<=staff.length;j++){
          if(j)pods[j-1].visible=true;
          const b=this.worker(r,j);
          b.route=deskRoute(r,j);b.lane=1+Math.sign(r.x);
          const [x,z]=b.route[0];
          b.p.position.set(x,.079,z);
          b.homeDir=b.dir=j ? .2 : .105;
          b.p.rotation.y=b.dir;
          b.p.visible=b.visible=true;b.state='work';b.hit.userData.worker=staff[j-1]?.id||'';
        }
      }
      this.breaks=new LoungeBreaks(this.bots.values());
    }
    this.pose(0);this.align();this.refresh();
  }
  pose(dt){
    const time=this.t;
    this.breaks?.step(dt);
    let working=0,chatting=0;
    for(const b of this.bots.values()){
      if(!b.visible)continue;
      const pos=b.p.position,at=time+b.phase;
      const walking=b.state==='leaving'||b.state==='returning';
      const talking=b.state==='idle',typing=b.state==='work';
      const speaking=talking&&this.breaks.speaker===b;
      if(typing)working++;
      if(talking)chatting++;
      let face=b.dir,limit=walking?dt*b.speed:0;
      while(b.path.length&&limit>0){
        const [x,z]=b.path[0],d=Math.hypot(x-pos.x,z-pos.z);
        face=Math.atan2(x-pos.x,z-pos.z);
        if(d<=limit+.0001){pos.x=x;pos.z=z;limit-=d;b.path.shift();}
        else {pos.x+=(x-pos.x)*limit/d;pos.z+=(z-pos.z)*limit/d;break;}
      }
      const turn=orient(b.p.rotation.y,walking?face:b.dir);
      b.p.rotation.y+=turn*Math.min(1,dt*12);
      const stride=Math.sin(at*(b.index?15:11));
      // Blend chair, stride and gesture poses over a few frames.
      const ease=Math.min(1,dt*13);
      b.sit=(b.sit??1)+((typing?1:0)-(b.sit??1))*ease;
      b.stride=(b.stride??0)+((walking?1:0)-(b.stride??0))*ease;
      b.gesture=(b.gesture??0)+((speaking?1:0)-(b.gesture??0))*ease;
      const listening=talking&&!speaking&&this.breaks.speaker;
      const nod=listening?.075*Math.sin(Math.min(1,Math.max(0,(time-this.breaks.talkStart-.50)*1.7))*Math.PI):0;
      const beat=speaking?Math.sin((time-this.breaks.talkStart)*8):0;
      b.body.position.y=.678+b.sit*.066+Math.abs(stride)*.082*b.stride+(talking?Math.sin(at*2.72)*.016:0);
      b.head.rotation.x=typing?.12+Math.sin(at*4.2)*.066:Math.sin(at*2.24)*.05+.071*beat+nod;
      b.head.rotation.y=-.349*b.sit+Math.sin(at*1.59)*(talking?.132:.126);
      b.head.rotation.z=Math.sin(at*2.12)*(talking?.07:.031);
      b.chat.visible=speaking&&this.breaks.turn-time>.24;
      if(b.chat.visible){
        const scale=b.p.scale.x;
        const pop=Math.min(1,(time-this.breaks.talkStart)*6,(this.breaks.turn-time-.24)*6);
        b.chat.scale.set(1.18*pop/scale,.91*pop/scale,1);
        b.chat.position.set(0,2.74+(.44+.055*Math.sin(at*4))/scale,0);
      }
      const blink=at%4.17<.142;
      for(let j=0;j<2;j++){
        const k=j===0?1:-1;
        b.eyes[j].scale.y=blink?.102:1;
        b.legs[j].rotation.x=k*stride*.659*b.stride-.953*b.sit;
        const swing=1.08-k*stride*.51*b.stride;
        const hand=b.place===0?1:0;
        b.arms[j].rotation.x=swing+b.sit*(.034+.17*Math.sin(at*12+j*pi)-swing)
          +(j===hand?b.gesture*(-.88+.34*beat):0);
        b.arms[j].rotation.z=talking?k*(.08+.15*b.gesture)*Math.cos(at*2):0;
      }
    }
    const walking=this.bots.size-working-chatting;
    if(working!==this.working||chatting!==this.chatting){
      this.working=working;this.chatting=chatting;
      Object.assign(this.root.dataset,{working,chatting,walking});
      this.onBreak({working,chatting,walking});
    }
    for(const c of this.typingBars)if(c.visible)c.position.x=-.38+.704*(time*.58%1);
  }
  align(){
    if(!this.w)return;
    const labels=this.labels.map(el=>{
      const bay=this.bays.find(b=>b.device===el.dataset.room),r=TEAM[el.dataset.room];
      const v=bay?new T.Vector3(bay.x,2.78,-10.76):r?new T.Vector3(r.x-.18,this.w<600?3.1:2.53,r.z-.501):new T.Vector3(0,.272,5.559);
      v.project(this.camera);
      const x=(.5+v.x/2)*this.w,y=(.5-v.y/2)*this.h;
      return {el,x,y,w:el.offsetWidth||68,h:el.offsetHeight||25};
    });
    const used=[];
    for(const item of labels.sort((a,b)=>a.y-b.y)){
      const {el,w,h}=item;
      const x=T.MathUtils.clamp(item.x,w/2+5,this.w-w/2-5);
      let y=Math.max(item.y,h/2+4);
      for(const b of used)if(Math.abs(x-b.x)<(w+b.w)/2+2&&Math.abs(y-b.y)<(h+b.h)/2+1)y=b.y+(h+b.h)/2+2;
      const show=!this.focus&&(!this.wingFocus||this.bays.some(b=>b.device===el.dataset.room))&&item.x>=0&&item.x<=this.w&&item.y>=-20&&y+h/2<this.h-3;
      el.style.visibility=show?'visible':'hidden';
      el.style.left=x.toFixed(2)+'px';el.style.top=y.toFixed(2)+'px';
      if(show)used.push({x,y,w,h});
    }
  }
  cameraFit(){
    if(!this.w||!this.h)return;
    const {angle:a,tilt:t,zoom,panX,panZ}=this.config,st=Math.sin(t),ct=Math.cos(t),sy=Math.sin(a),cy=Math.cos(a);
    const width=18.35*Math.abs(cy)+18.67*Math.abs(sy);
    const height=st*(18.29*Math.abs(sy)+18.67*Math.abs(cy))+4.38*ct;
    this.scale=Math.min((this.w-12)/width,Math.max(100,this.h-17)/height)*zoom;
    const w=this.w/this.scale,h=this.h/this.scale,target=1.304;
    const cam=this.camera;cam.left=-w/2;cam.right=w/2;cam.top=h/2;cam.bottom=-h/2;
    cam.position.set(35*sy*ct+panX,35*st+target,35*cy*ct+panZ-3.1);
    cam.lookAt(panX,target,panZ-3.1);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    this.align();this.draw();
  }
  resize(){
    const w=this.root.clientWidth,h=this.root.clientHeight;if(!w||!h)return;
    this.w=w;this.h=h;this.renderer.setSize(w,h,false);this.cameraFit();
  }
  lookAtDesk(id){
    if(id==='lounge'){
      this.focus=id;this.wingFocus=false;
      this.config={...defaults,angle:.09,tilt:.64,zoom:2.85,panZ:5.49};
      this.cameraFit();return;
    }
    const bay=this.bays.find(b=>b.device===id),room=TEAM[id];
    if(!bay&&!room)return;
    this.focus=id;this.wingFocus=false;
    this.config={...defaults,angle:.20,tilt:bay ? .82 : .68,zoom:2.32,panX:bay?bay.x:room.x,panZ:bay?-5.84:room.z+3.1};
    this.cameraFit();
  }
  control(action){
    const c=this.config;
    if(action==='home'||action==='wing'){this.focus='';this.wingFocus=action==='wing';}
    if(action==='home')this.config={...defaults};
    if(action==='wing')this.config={...defaults,angle:.035,tilt:.793,panZ:-5.79,zoom:Math.min(1.94,Math.max(1.012,(this.w-14)/18.6*(.713*18.67+3.06)/Math.max(100,this.h-17)))};
    if(action==='plus'||action==='minus')c.zoom=T.MathUtils.clamp(c.zoom*(action==='plus'?1.19:1/1.19),.75,3.1);
    if(action==='rotate')c.angle+=pi/6;
    if(action==='pause'){this.paused=!this.paused;this.pose(0);this.refresh();}
    this.cameraFit();
  }
  bind(){
    const el=this.canvas,signal=this.abort.signal;
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal});
    on(document,'visibilitychange',()=>this.refresh());
    let down=null;
    on(el,'pointerdown',e=>{
      if(e.button!==0&&e.button!==2)return;
      down={x:e.clientX,y:e.clientY,config:{...this.config},shift:e.shiftKey||e.button===2,drag:false};
      el.setPointerCapture(e.pointerId);
    });
    on(el,'contextmenu',e=>e.preventDefault());
    on(el,'pointermove',e=>{
      if(!down)return;
      const dx=e.clientX-down.x,dy=e.clientY-down.y,c=down.config;
      if(Math.hypot(dx,dy)<5&&!down.drag)return;
      down.drag=true;
      if(down.shift){
        const sa=Math.sin(c.angle),ca=Math.cos(c.angle),s=this.scale;
        this.config.panX=T.MathUtils.clamp(c.panX-(dx*ca+dy*sa)/s,-8,8);
        this.config.panZ=T.MathUtils.clamp(c.panZ-(dy*ca-dx*sa)/s,-6,6);
      }else{
        this.config.angle=c.angle-dx*.0068;this.config.tilt=T.MathUtils.clamp(c.tilt+dy*.005,.29,1.36);
      }
      this.cameraFit();
    });
    on(el,'pointercancel',()=>down=null);
    on(el,'pointerup',e=>{
      const d=down;down=null;if(!d||d.drag||d.shift)return;
      const rect=el.getBoundingClientRect();
      this.ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),this.camera);
      const list=this.ray.intersectObjects(this.hit.filter(h=>h.parent?.visible),false);
      const target=list.find(h=>h.object.userData.actor)||list[0];
      if(target){
        const data=target.object.userData;
        if(data.actor&&Math.abs(target.object.parent.position.x)<2.7&&target.object.parent.position.z>.84)this.onPick('lounge');
        else this.onPick(data.team,data.worker,data.device);
      }
    });
  }
  refresh(){
    this.draw();
    if(!this.paused&&this.live&&!document.hidden&&!this.raf&&this.tick)this.raf=requestAnimationFrame(this.tick);
  }
  draw(){if(!this.gone&&this.w&&this.h)this.renderer.render(this.scene,this.camera);}
  destroy(){
    this.gone=true;this.abort.abort();this.io.disconnect();this.ro.disconnect();cancelAnimationFrame(this.raf);
    const set=new Set([...this.mat.values(),...this.geo.values(),this.daySky,this.darkSky,this.chatTex,this.softTex]);
    this.scene.traverse(o=>{if(o.geometry)set.add(o.geometry);if(o.material)set.add(o.material);if(o.material?.map)set.add(o.material.map);});
    for(const r of set)r?.dispose();
    this.key.shadow.dispose();this.renderer.dispose();this.renderer.forceContextLoss();
  }
}

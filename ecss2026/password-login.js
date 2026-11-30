(()=>{'use strict';
const archiveCss=document.currentScript?.dataset.roomArchive;
// Link-based access only. No password form, derivation, or stored password.
const status=document.getElementById('status');
document.querySelector('#login')?.remove();
if(status&&!status.isConnected)document.querySelector('main')?.append(status);
const intro=document.querySelector('.intro');if(intro)intro.textContent='使用研究分享連結直接閱讀。';
const slot='studio-session:'+location.pathname.replace(/(?:ecss2026\/)?[^/]*$/, '');
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
let busy=false;
const message=s=>{if(status)status.textContent=s;};
async function openShare(){
 if(busy)return;
 let secret=new URLSearchParams(location.hash.slice(1)).get('key');
 if(!secret){try{secret=sessionStorage.getItem(slot);}catch{}}
 if(!secret){message('請使用完整的研究分享連結開啟此頁。');return;}
 busy=true;message('正在開啟研究…');
 try{
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error('invalid link');
  const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
  const section=new URLSearchParams(location.hash.slice(1)).get('section')||'read';
  const asset=section==='read'?payload.reader:payload.workspace;
  const response=asset?await fetch(asset):null;if(response&&!response.ok)throw Error('load failed');
  const envelope=response?await response.json():payload;
  const zipped=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(envelope.iv)},key,bytes(envelope.data));
  const html=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  try{sessionStorage.setItem(slot,secret);sessionStorage.removeItem(slot+':locked');}catch{}
  const h=new URLSearchParams(location.hash.slice(1));h.set('key',secret);if(!h.has('view'))h.set('view','projects');
  history.replaceState(null,'',location.pathname+location.search+'#'+h.toString());
  const styled = archiveCss ? (() => {
   const presentation = new URL(archiveCss, location.href).href;
   const appearance = "(() => {\n  let saved;\n  try { saved = localStorage.getItem('research_studio_theme_v1'); } catch {}\n  document.documentElement.dataset.studioTheme = saved === 'dark' ? 'dark' : 'light';\n})();";
   const chrome = '<link rel="stylesheet" href="'+presentation+'"><script>'+appearance+'<'+ '/script>';
   const themed = html.replace(/<body(?=[\s>])/i, '<body class="room-election room-election-archive"');
   return /<\/head>/i.test(themed)
     ? themed.replace(/<\/head>/i, () => chrome+'</head>')
     : themed.replace(/<body(?=[\s>])/i, () => chrome+'<body');
  })() : html;
  document.open();document.write(styled);document.close();
 }catch{busy=false;message('此分享連結未能開啟，請重新使用完整的研究分享連結。');}
}
window.addEventListener('hashchange',openShare);openShare();
})();

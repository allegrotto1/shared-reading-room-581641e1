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

async function loadAfterglowAsset(path, scope, material, signal){
 try {
  const response = await fetch(new URL(path, location.href), {
   signal,
   referrerPolicy: 'no-referrer',
  });
  if (!response.ok) return '';
  const encrypted = await response.json();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.deriveKey({
   name: 'HKDF', hash: 'SHA-256',
   salt: encoder.encode("HK Research Studio / project access / 2026"), info: encoder.encode(scope),
  }, material, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  const compressed = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(encrypted.iv)}, key, bytes(encrypted.data));
  const asset = new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  let binary = '';
  for (let position = 0; position < asset.length; position += 8192) {
   binary += String.fromCharCode(...asset.subarray(position, position + 8192));
  }
  return btoa(binary);
 } catch {
  return '';
 }
}

async function addAfterglow(html, secret){
 const edits = [
 [
  "      <div id=\"studioProjects\" data-language-preserve></div>",
  "      <div id=\"studioProjects\" data-language-preserve></div>\n      <script id=\"roomAfterglowFile\" type=\"application/octet-stream\">__GAME_BYTES__</script>\n      <script id=\"roomAfterglowPaper\" type=\"application/octet-stream\">__PAPER_BYTES__</script>"
 ],
 [
  " function renderProjects() {",
  " const afterglowUrls = new Map();\n function afterglowHref(id) {\n  const source = el(id)?.textContent;\n  if (!source) return;\n  if (!afterglowUrls.has(id)) {\n    const data = Uint8Array.from(atob(source), character => character.charCodeAt(0));\n    afterglowUrls.set(id, URL.createObjectURL(new Blob([data], { type: 'text/html;charset=utf-8' })));\n  }\n  return afterglowUrls.get(id);\n }\n function renderProjects() {"
 ],
 [
  "    {\n      kind: ['遊戲', 'Game'],\n      title: ['尚未開放', 'Not yet available'],\n    },",
  "    {\n      kind: ['遊戲', 'Game'],\n      title: ['Afterglow：秋日湖區', 'Afterglow: Autumn Lake District'],\n      description: [\n        '在秋日湖區自由飛行，可切換北向、追蹤和駕駛艙視角。',\n        'Fly freely over the autumn lakes in north-up, chase, or cockpit view.',\n      ],\n      href: afterglowHref('roomAfterglowFile'),\n      action: ['開始遊戲', 'Play game'],\n      paperHref: afterglowHref('roomAfterglowPaper'),\n      paperAction: ['閱讀論文', 'Read paper'],\n    },"
 ],
 [
  "  el('studioProjects').innerHTML = [...published, ...personal].map((item, index) => {\n    const titleId = `room-project-title-${index}`;\n    return `<article class=\"room-project${item.target ? '' : ' room-on-hold'}\" aria-labelledby=\"${titleId}\">",
  "  el('studioProjects').innerHTML = [...published, ...personal].map((item, index) => {\n    const titleId = `room-project-title-${index}`;\n    const available = item.href || item.target || item.paperHref;\n    return `<article class=\"room-project${available ? '' : ' room-on-hold'}\" aria-labelledby=\"${titleId}\">"
 ],
 [
  "      ${item.target ? `<div class=\"room-project-actions\">\n        <button class=\"room-action\" type=\"button\" aria-describedby=\"${titleId}\" ${item.target}>${pair(item.action)}<span aria-hidden=\"true\">→</span></button>",
  "      ${available ? `<div class=\"room-project-actions\">\n        ${item.href\n          ? `<a class=\"room-action\" href=\"${escapeHTML(item.href)}\" target=\"_blank\" rel=\"noopener noreferrer\" aria-describedby=\"${titleId}\">${pair(item.action)}<span aria-hidden=\"true\">↗</span></a>`\n          : item.target ? `<button class=\"room-action\" type=\"button\" aria-describedby=\"${titleId}\" ${item.target}>${pair(item.action)}<span aria-hidden=\"true\">→</span></button>` : ''}\n        ${item.paperHref ? `<a class=\"room-action\" href=\"${escapeHTML(item.paperHref)}\" target=\"_blank\" rel=\"noopener noreferrer\" aria-describedby=\"${titleId}\">${pair(item.paperAction)}<span aria-hidden=\"true\">↗</span></a>` : ''}"
 ]
];
 if (!edits.every(([before]) => {
  const first = html.indexOf(before);
  return first !== -1 && html.indexOf(before, first + before.length) === -1;
 })) return html;

 const controller = new AbortController();
 const timeout = setTimeout(() => controller.abort(), 2500);
 try {
  const material = await crypto.subtle.importKey('raw', bytes(secret), 'HKDF', false, ['deriveKey']);
  const [game, paper] = await Promise.all([
   loadAfterglowAsset('game/afterglow.json', 'Afterglow / game asset / v1', material, controller.signal),
   loadAfterglowAsset('game/afterglow-paper.json', 'Afterglow / paper asset / v1', material, controller.signal),
  ]);
  if (!game && !paper) return html;
  for (const [before, after] of edits) {
   html = html.replace(before, () => after.replace('__GAME_BYTES__', game).replace('__PAPER_BYTES__', paper));
  }
  return html;
 } catch {
  return html;
 } finally {
  clearTimeout(timeout);
 }
}
async function openShare(){
 if(busy)return;
 let secret=new URLSearchParams(location.hash.slice(1)).get('key');
 if(!secret){try{secret=sessionStorage.getItem(slot);}catch{}}
 if(!secret){message('請從收到的訊息開啟完整分享連結。');return;}
 busy=true;message('正在開啟研究…');
 try{
  if(!/^[A-Za-z0-9_-]{43}$/.test(secret))throw Error('invalid link');
  const route=new URLSearchParams(location.hash.slice(1));
  if(route.get('view')==='tickets'){
   const material=await crypto.subtle.importKey('raw',bytes(secret),'HKDF',false,['deriveBits']);
   const enc=new TextEncoder();
   const bits=await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:enc.encode("HK Research Studio / project access / 2026"),info:enc.encode("shared-reading-room-581641e1/tickets/v1")},material,256);
   const scoped=btoa(String.fromCharCode(...new Uint8Array(bits))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
   const params=new URLSearchParams({key:scoped,view:'tickets',ticketSection:route.get('ticketSection')||'report'});
   if(route.get('ticketChapter'))params.set('ticketChapter',route.get('ticketChapter'));
   try{sessionStorage.removeItem(slot);}catch{}
   location.replace(new URL('tickets/',location.href.split('#')[0]).href+'#'+params);return;
  }
  const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
  const zipped=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(payload.iv)},key,bytes(payload.data));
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
  const enhanced = archiveCss ? styled : await addAfterglow(styled, secret);
  document.open();document.write(enhanced);document.close();
 }catch{busy=false;message('這條連結未能開啟。請向分享者索取完整的分享連結。');}
}
window.addEventListener('hashchange',openShare);openShare();
})();

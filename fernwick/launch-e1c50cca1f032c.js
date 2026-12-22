/* Sam's Research Studio. Open the scoped hotel study. */
(() => {
  'use strict';
  const files = {"scene":"scene-33909108646cde.bin"};
  const folder = new URL('./', location.href);
  const studio = new URL('../', folder);
  const projectSlot = 'studio-project:' + folder.pathname;
  const encoder = new TextEncoder();
  const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const to64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  function readSlot(name) {
    try { return sessionStorage.getItem(name); } catch { return null; }
  }

  async function projectToken() {
    const explicit = new URLSearchParams(location.hash.slice(1)).get('play');
    if (explicit !== null) return explicit;
    const stored = readSlot(projectSlot);
    if (stored) return stored;
    const parent = readSlot('studio-session:' + studio.pathname);
    if (!parent || !/^[\w-]{43}$/.test(parent)) return null;
    const material = await crypto.subtle.importKey('raw', from64(parent), 'HKDF', false, ['deriveBits']);
    const parameters = {name:'HKDF', hash:'SHA-256', salt:encoder.encode('HK Research Studio / project access / 2026'), info:encoder.encode('shared-reading-room-581641e1/fernwick/v1')};
    return to64(await crypto.subtle.deriveBits(parameters, material, 256));
  }

  async function openFile(key, name) {
    const response = await fetch(new URL(files[name], folder), { referrerPolicy:'no-referrer' });
    if (!response.ok) throw new Error('asset unavailable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    return crypto.subtle.decrypt({name:'AES-GCM', iv:bytes.subarray(0,12), additionalData:encoder.encode('fernwick/v1/'+name)}, key, bytes.subarray(12));
  }

  async function launch() {
    const status=document.getElementById('opening'),retry=document.getElementById('retry');
    retry.onclick=()=>location.reload();
    try {
      const token=await projectToken();
      if(!token){location.replace(new URL('../?project=fernwick',folder));return}
      if (!/^[\w-]{43}$/.test(token)) throw new DOMException('Invalid game link','OperationError');
      const key=await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['decrypt']);
      const zipped=await openFile(key,'scene');
      const html=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      try {sessionStorage.setItem(projectSlot,token);} catch {}
      const url=new URL(location.href);url.hash=readSlot(projectSlot)===token?'':new URLSearchParams({play:token}).toString();history.replaceState(null,'',url);
      document.open();document.write(html);document.close();
    } catch (error) {
      status.textContent=error.name==='OperationError'?'請返回 Studio 登入，再開啟酒店大堂。':'大堂暫時未能載入，請再試。';
      retry.hidden=false;
    }
  }
  launch();
})();

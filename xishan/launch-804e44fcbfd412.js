/* Sam's Research Studio. Decrypt only the selected game and requested downloads. */
(() => {
  'use strict';
  const files = {"scene":"scene-e2be92cbdc5f1f.bin","bundle":"bundle-5e09c474e57886.bin","panorama":"panorama-e586f3757238e7.bin","passage":"passage-e6350e17b467d7.bin","walkers":"walkers-8f4e288b14f50d.bin"};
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
    const parameters = {name:'HKDF', hash:'SHA-256', salt:encoder.encode('HK Research Studio / project access / 2026'), info:encoder.encode('shared-reading-room-581641e1/xishan/v1')};
    return to64(await crypto.subtle.deriveBits(parameters, material, 256));
  }

  async function openFile(key, name) {
    const response = await fetch(new URL(files[name], folder), { referrerPolicy:'no-referrer' });
    if (!response.ok) throw new Error('asset unavailable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    return crypto.subtle.decrypt({name:'AES-GCM', iv:bytes.subarray(0,12), additionalData:encoder.encode('xishan/v1/'+name)}, key, bytes.subarray(12));
  }

  function studioTools(key) {
    const help = document.getElementById('helpPanel');
    if (!help) return;
    const style = document.createElement('style');
    style.textContent = '#helpPanel{max-height:calc(100dvh - 152px);overflow:auto}.studio-files{margin-top:16px;border-top:1px solid #b4ac91;padding-top:12px}.studio-files h3{font:600 15px/1.4 var(--serif);margin:0 0 6px}.studio-files .file-links{display:flex;flex-wrap:wrap;gap:5px 14px}.studio-files button,.studio-files a{font:inherit;font-size:13px;line-height:1.7;cursor:pointer;color:#365448;background:none;border:0;padding:2px 0;text-decoration:underline}.studio-files [role=status]{display:block;font-size:12px;margin-top:4px}.studio-files [role=status]:empty{display:none}';
    document.head.appendChild(style);
    const referrer = document.createElement('meta');referrer.name='referrer';referrer.content='no-referrer';document.head.appendChild(referrer);
    const controls = document.createElement('section');controls.className='studio-files';
    controls.innerHTML = '<h3>作品下載</h3><div class="file-links"></div><span role="status" aria-live="polite"></span>';
    const links=controls.querySelector('.file-links'),status=controls.querySelector('[role=status]');
    const choices = [
      ['bundle','完整專案 ZIP','溪山行旅-完整專案.zip','application/zip'],
      ['panorama','全景截圖','01-全景.png','image/png'],
      ['passage','船上穿橋','02-船上穿橋.png','image/png'],
      ['walkers','橋上行人','03-橋上行人.png','image/png'],
    ];
    for (const [id,label,filename,type] of choices) {
      const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.asset=id;
      button.addEventListener('click',async () => {
        button.disabled=true;status.textContent='正在準備下載…';
        try {
          const bytes=await openFile(key,id),href=URL.createObjectURL(new Blob([bytes],{type}));
          const a=document.createElement('a');a.href=href;a.download=filename;document.body.appendChild(a);a.click();a.remove();
          setTimeout(()=>URL.revokeObjectURL(href),60000);status.textContent='已交給瀏覽器下載。';
        } catch {status.textContent='這次下載未完成，請再試。';}
        finally {button.disabled=false;}
      });
      links.appendChild(button);
    }
    const back=document.createElement('a');back.href=studio.href;back.textContent='返回 Studio';links.appendChild(back);help.appendChild(controls);
  }

  async function launch() {
    const status=document.getElementById('opening'),retry=document.getElementById('retry');
    retry.onclick=()=>location.reload();
    try {
      const token=await projectToken();
      if (!token) {status.textContent='請用原有的 Studio 分享連結開啟首頁，再在《溪山行旅》點選「開始遊戲」。';return;}
      if (!/^[\w-]{43}$/.test(token)) throw new DOMException('Invalid game link','OperationError');
      const key=await crypto.subtle.importKey('raw',from64(token),'AES-GCM',false,['decrypt']);
      const zipped=await openFile(key,'scene');
      const html=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
      try {sessionStorage.setItem(projectSlot,token);} catch {}
      const url=new URL(location.href);url.hash=new URLSearchParams({play:token}).toString();history.replaceState(null,'',url);
      document.open();document.write(html);document.close();studioTools(key);
    } catch (error) {
      status.textContent=error.name==='OperationError'?'這條遊戲連結未能開啟。請從原來的 Studio 分享連結進入。':'地圖暫時未能載入，請再試。';
      retry.hidden=false;
    }
  }
  launch();
})();

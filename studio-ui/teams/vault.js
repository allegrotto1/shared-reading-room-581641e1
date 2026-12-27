import {blank,restore} from './core.js?v=26a';
const encoder=new TextEncoder();
const pack=ab=>{
  const b=new Uint8Array(ab);let str='';
  for(let i=0;i<b.length;i+=16384)str+=String.fromCharCode(...b.subarray(i,i+16384));
  return btoa(str);
};
const unpack=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
export async function createVault(scoped){
  // Only an independent per-feature key from the host's scoped() API enters this module.
  const material=unpack(scoped.replace(/-/g,'+').replace(/_/g,'/'));
  const key=await crypto.subtle.importKey('raw',material,'AES-GCM',false,['encrypt','decrypt']);
  const slot='studio-teams-1:'+pack(await crypto.subtle.digest('SHA-256',material)).slice(0,24);
  const additionalData=encoder.encode('Studio Teams • 1');
  const seal=async data=>{
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const bytes=encoder.encode(JSON.stringify(data));
    return JSON.stringify({format:'studio-private/1',iv:pack(iv),body:pack(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,bytes))});
  };
  const open=async text=>{
    if(text.length>9000000)throw Error('size');
    const {format,iv,body}=JSON.parse(text);
    if(format!=='studio-private/1')throw Error('format');
    return restore(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(iv),additionalData},key,unpack(body)))));
  };
  let baseline=null,queue=Promise.resolve(),blocked=false;
  return {slot,seal,open,
    async load(){
      try{baseline=localStorage.getItem(slot);return baseline?await open(baseline):blank();}
      catch(e){blocked=true;throw e;}
    },
    save(data){
      const snapshot=structuredClone(data);
      const pending=queue.then(async()=>{
        const payload=await seal(snapshot);
        if(blocked||baseline!==localStorage.getItem(slot))throw Error('conflict');
        localStorage.setItem(slot,payload);baseline=payload;
      });
      queue=pending.catch(()=>{});return pending;
    },
    async flush(){await queue;}
  };
}

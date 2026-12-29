import {blank,restore,parseReport,FORMAT,MAX_REPORT_BYTES} from './core.js?v=29refresh1';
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
  // A separate authenticated message carries reports between two signed-in browsers.
  // It cannot be accepted as a backup or used to sign in.
  const aad=encoder.encode('Studio Teams • report transfer • 1');
  const share=async rows=>{
    const text=JSON.stringify({format:FORMAT,reports:rows});
    if(encoder.encode(text).length>MAX_REPORT_BYTES)throw Error('size');
    parseReport(text);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const stream=new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const zipped=await new Response(stream).arrayBuffer();
    const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},key,zipped);
    return 'RS1.'+pack(iv)+'.'+pack(encrypted);
  };
  const receive=async text=>{
    if(text.length>750000)throw Error('size');
    const code=text.replace(/\s/g,'').split('.');
    if(code.length!==3||code[0]!=='RS1'||code[1].length!==16)throw Error('format');
    const zipped=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(code[1]),additionalData:aad},key,unpack(code[2]));
    const input=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
    const pieces=[];let size=0;
    while(true){
      const {done,value}=await input.read();if(done)break;
      size+=value.length;
      if(size>MAX_REPORT_BYTES){await input.cancel();throw Error('size');}
      pieces.push(value);
    }
    const rows=parseReport(await new Blob(pieces).text());
    if(rows.some(r=>r.check))throw Error('not-report');
    return rows;
  };
  // A local-only, read-only pairing never travels with a backup or a report.
  const pairSlot=slot+':link';
  const pairAAD=encoder.encode('Studio Teams • local reader • 1');
  const setLink=async token=>{
    if(token===null){localStorage.removeItem(pairSlot);return;}
    if(typeof token!=='string'||!/^[\w-]{43}$/.test(token))throw Error('link');
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const boxed=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:pairAAD},key,encoder.encode(token));
    localStorage.setItem(pairSlot,pack(iv)+'.'+pack(boxed));
  };
  const getLink=async()=>{
    const raw=localStorage.getItem(pairSlot);
    if(!raw)return null;
    if(raw.length>160)throw Error('link');
    const [nonce,body]=raw.split('.');
    const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(nonce),additionalData:pairAAD},key,unpack(body));
    const token=new TextDecoder().decode(bytes);
    if(!/^[\w-]{43}$/.test(token))throw Error('link');
    return token;
  };
  let baseline=null,queue=Promise.resolve(),blocked=false;
  return {slot,seal,open,share,receive,getLink,setLink,pairSlot,hasLink:()=>!!localStorage.getItem(pairSlot),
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

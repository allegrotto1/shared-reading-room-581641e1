// Only the host's independent art scope is accepted. No Studio credentials in URLs.
const utf8 = new TextEncoder();
const encode = b => {
  const bytes = new Uint8Array(b);let text='';
  for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(text);
};
const decode = v => Uint8Array.from(atob(v.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
async function cipher(scoped) {
  const bytes=decode(scoped),key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
  const storageKey='studio-art-v1:'+encode(await crypto.subtle.digest('SHA-256',bytes)).slice(0,24);
  const alg=(iv,kind)=>({name:'AES-GCM',iv,additionalData:utf8.encode('studio-art/v1/'+kind)});
  async function seal(value,kind) {
    const iv=crypto.getRandomValues(new Uint8Array(12));
    return JSON.stringify([encode(iv),encode(await crypto.subtle.encrypt(alg(iv,kind),key,utf8.encode(JSON.stringify(value))))]);
  }
  async function open(str,kind) {
    if(!str||str.length>900000)throw Error('size');
    const [nonce,data]=JSON.parse(str);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(alg(decode(nonce),kind),key,decode(data))));
  }
  return {storageKey,seal,open};
}
export async function libraryStore(scoped) {
  const {storageKey,seal,open}=await cipher(scoped);
  let last=null;
  return {storageKey,
    async load() {
      last=localStorage.getItem(storageKey);
      if(!last)return {ids:[],images:true};
      const obj=await open(last,'bookmarks');
      if(!Array.isArray(obj?.ids)||obj.ids.length>10000||!obj.ids.every(validId)||typeof obj.images!=='boolean')throw Error('format');
      return obj;
    },
    async store(ids,images){
      if(!Array.isArray(ids)||!ids.every(validId)||typeof images!=='boolean')throw Error('format');
      const value=await seal({ids,images},'bookmarks');
      if(localStorage.getItem(storageKey)!==last)throw Error('conflict');
      localStorage.setItem(storageKey,value);last=value;
    },
    async prepare(team,brief){
      if(!validBrief({team,brief}))throw Error('format');
      return seal({at:Date.now(),team,brief},'transfer');
    }
  };
}
function validId(id){return typeof id==='string'&&/^(?:local-\d{3}|\d{10,25})$/.test(id);}
function validBrief(x){return ['openai','dot','grok','build','muse'].includes(x?.team)&&typeof x?.brief==='string'&&x.brief.length>0&&x.brief.length<=3500;}
export async function takeBrief(scoped,message) {
  const {open}=await cipher(scoped),value=await open(message,'transfer');
  const age=Date.now()-value?.at;
  if(!validBrief(value)||!Number.isFinite(age)||age<0||age>600000)return null;
  return {team:value.team,brief:value.brief};
}

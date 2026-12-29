import {TEAMS,MAX_REPORT_BYTES,applyReports,parseReport,activityFresh,rosterFresh,normalizeReport,summary,usage,quotaKey} from './core.js?v=29grok1';

// Advance only the signed-in, visible office. Do not wake a closed or background tab.
export function dueForRefresh({visible,blocked,last,returning=false,now=Date.now()}){
  if(!visible||blocked)return false;
  return !last||last>now||now-last>=(returning?10000:60000);
}

const machines=['MSI','Mac','Lab'];
const knownIssues=new Set([...machines,'codex','cursor','cursorUsage','files','dot','openai','grok','build','muse']);
export function linkToken(raw){
  if(typeof raw!=='string'||raw.length>256)throw Error('link');
  const item=JSON.parse(raw);
  if(item?.format!=='studio-local-link/1'||typeof item.token!=='string'||!/^[\w-]{43}$/.test(item.token))throw Error('link');
  return item.token;
}
export async function boundedText(res,limit){
  if(!res.ok||Number(res.headers.get('content-length'))>limit)throw Error('unavailable');
  const stream=res.body.getReader(),chunks=[];
  let length=0;
  try{
    while(true){
      const {done,value}=await stream.read();
      if(done)break;
      length+=value.length;
      if(length>limit){await stream.cancel();throw Error('size');}
      chunks.push(value);
    }
    return await new Blob(chunks).text();
  }finally{stream.releaseLock();}
}
export const READER_ORIGIN='http://127.0.0.1:53841';
export const openReader=()=>window.open(READER_ORIGIN+'/','_blank');
export async function readTab(target,signal){
  if(!target||target.closed||signal.aborted)throw Error('unavailable');
  const pipe=new MessageChannel();
  try{
    const raw=await new Promise((resolve,reject)=>{
      signal.addEventListener('abort',()=>reject(Error('closed')),{once:true});
      pipe.port1.onmessage=e=>resolve(e.data);
      pipe.port1.onmessageerror=()=>reject(Error('format'));
      target.postMessage({type:'studio-reader/read'},READER_ORIGIN,[pipe.port2]);
    });
    return validatedReaderData(raw);
  }finally{pipe.port1.close();}
}
export async function queryReader(token,signal){
  if(typeof token!=='string'||!/^[\w-]{43}$/.test(token))throw Error('link');
  // Never take a URL or a command from a report. Only a paired local reader can be queried.
  const res=await fetch('http://127.0.0.1:53841/v1/refresh',{
    method:'POST',headers:{Authorization:'Bearer '+token},signal,mode:'cors',cache:'no-store',
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
  });
  if(res.status===401)throw Error('link');
  return validatedReaderData(await boundedText(res,MAX_REPORT_BYTES));
}
export function validatedReaderData(raw){
  if(typeof raw!=='string'||raw.length>MAX_REPORT_BYTES)throw Error('format');
  const data=JSON.parse(raw);
  if(!machines.includes(data?.device)||data.format!=='studio-teams/1'||!Array.isArray(data.reports)||!Array.isArray(data.issues))throw Error('format');
  const rows=data.reports.length?parseReport(raw):[];
  const peers=Array.isArray(data.peers)?data.peers.filter(p=>machines.includes(p?.device)&&p.device!==data.device&&
    ['linked','new','waiting','old','offline','error'].includes(p?.state)).slice(0,2).map(({device,state})=>({device,state})):[];
  return {rows,device:data.device,peers,issues:data.issues.filter(code=>knownIssues.has(code))};
}

// The refresh button has a narrower scope than an explicit import. Plans, skill lists,
// evaluation results and private backups can never be changed by a refresh.
export function observations(rows,now=Date.now()){
  if(!Array.isArray(rows)||rows.length>150)throw Error('format');
  return rows.flatMap(raw=>{
    const r=normalizeReport(raw,now);
    if(Date.parse(r.at)>now+30000)throw Error('clock');
    if(!r.quota&&!r.lead&&!r.activity)return [];
    const {plan,skills,skillScope,check,...row}=r;
    return [row];
  });
}

async function pull(source,stop){
  const ctl=new AbortController();
  let timer;
  const abort=()=>ctl.abort();
  if(stop?.aborted)throw Error('closed');
  stop?.addEventListener('abort',abort,{once:true});
  try{
    return await Promise.race([
      Promise.resolve().then(()=>source.read(ctl.signal)),
      new Promise((_,reject)=>{
        timer=setTimeout(()=>{reject(Error('timeout'));abort();},source.ms||8500);
        ctl.signal.addEventListener('abort',()=>reject(Error('closed')),{once:true});
      })
    ]);
  }finally{
    clearTimeout(timer);
    stop?.removeEventListener('abort',abort);
  }
}
const reason=e=>['clock','format','timeout','link','size','retired','capacity'].includes(e?.message)?e.message:'unavailable';
export async function readSources(sources,signal){
  return Promise.all(sources.map(async source=>{
    const {name}=source;
    try{
      const value=await pull(source,signal);
      return {name,rows:observations(value.rows),device:value.device,peers:value.peers||[],issues:value.issues||[]};
    }catch(e){return {name,error:reason(e),rows:[],issues:[]};}
  }));
}
export function mergeReadings(state,results,now=Date.now()){
  let next=state,changed=0;
  const work=new Set(),received=new Set(),updates=new Set();
  const sources=results.map(source=>{
    const {name,rows,issues,device,error,peers}=source;
    const record={name,issues,device,error,peers,changed:0,received:0,current:0};
    if(error)return record;
    // An invalid source cannot roll back successful reads from other sources.
    let candidate=next;
    const active=[],usageRows=[],added=[];
    try{
      const ordered=observations(rows,now).sort((a,b)=>b.at.localeCompare(a.at));
      for(const row of ordered){
        const {team,at}=row;
        const entry=applyReports(candidate,[row],name==='reader'||name==='watch'?'device':'file',now);
        if(!entry.changed)continue;
        const priorActivity=candidate.activity||[],priorRosters=candidate.rosters;
        const wasQuota=candidate.quotas[quotaKey(row)]?.at;
        candidate=entry.next;
        added.push(team);
        record.changed+=entry.changed;
        const same=r=>r.team===team&&r.project===row.project&&r.at>=at;
        const key=d=>String(d||'').normalize('NFKC').toLowerCase();
        const workChanged=row.activity&&!priorActivity.some(r=>same(r)&&r.activity.channel===row.activity.channel&&key(r.activity.device)===key(row.activity.device));
        const rosterChanged=row.lead&&!priorRosters.some(r=>same(r)&&key(row.rosterDevice)===key(r.rosterDevice));
        const current=!!((workChanged&&activityFresh(row,now)&&['work','review','idle'].includes(row.activity.state))
          ||(rosterChanged&&rosterFresh(row,now)&&(row.lead!=='unknown'||row.workers?.some(w=>['work','review'].includes(w.state)))));
        const q=row.quota&&usage(candidate,team,now,row.quotaSource||'account');
        if(q?.at===at&&wasQuota!==at&&!q.expired&&!q.stale)usageRows.push(team);
        if(current)active.push(team);
      }
      record.received=ordered.length;
      record.current=new Set([...active,...usageRows]).size;
      for(const row of ordered)received.add(row.team);
      for(const team of active)work.add(team);
      for(const team of added)updates.add(team);
      changed+=record.changed;
      next=candidate;
    }catch{record.error='capacity';record.changed=0;}
    return record;
  });
  // A work observation never changes a usage timestamp. Tie the result to the
  // winning quota, even when two sources report the same account in one check.
  const quotaTimes={};
  for(const id of [...TEAMS.map(t=>t.id),'buildBot']){
    const at=next.quotas[id]?.at;
    if(at&&at!==state.quotas[id]?.at)quotaTimes[id]=at;
  }
  const quota=[...new Set(usageReadings(next,{quotaTimes},now).filter(row=>row.updated).map(row=>row.id))];
  return {next,changed,result:{sources,checked:new Date(now).toISOString(),received:[...received],updates:[...updates],work:[...work],quota,quotaTimes}};
}

export function coverage(state,now=Date.now()){
  return TEAMS.map(({id})=>{
    const details=summary(state,id,'',now);
    const q=usage(state,id,now);
    const live=details.devices.filter(d=>d.current&&d.activity.state===details.status);
    const roster=details.all.filter(r=>rosterFresh(r,now)&&(r.lead===details.status||r.workers?.some(w=>w.state===details.status)));
    return {id,status:details.status,at:[...live,...roster].map(r=>r.at).sort().at(-1)||details.at,
      known:['work','review','idle'].includes(details.status),used:q&&!q.stale&&!q.expired,quota:q};
  });
}

// A successful check may only have reread the same file. Never stamp a cached
// value with the check time or count a delegated Dot job as an allowance.
export function usageReadings(state,check,now=Date.now()){
  const read=(id,key,q)=>{
    const windows=q?[q,q.secondary].filter(Boolean):[];
    const updated=!!q&&q.source!=='sample'&&check?.quotaTimes?.[key]===q.at&&
      windows.some(w=>!w.stale&&!w.expired);
    return {id,key,at:q?.at,windows,updated};
  };
  return TEAMS.filter(t=>t.id!=='dot').flatMap(({id})=>{
    if(id!=='build')return [read(id,id,usage(state,id,now))];
    const bot=read(id,'buildBot',usage(state,id,now,'grok-bot'));
    const account=usage(state,id,now,'account');
    return account?[bot,read(id,'build',account)]:[bot];
  });
}

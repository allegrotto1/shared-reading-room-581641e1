// The monitor uses dated observations. Legacy handoff cards are retained only for backup compatibility.
export const TEAMS = [
  {id:'openai',name:'ChatGPT + Codex',short:'OpenAI',x:-5.8,z:-3.05,bot:0,tint:'#41c8a1',channels:['ChatGPT','Codex'],
    job:['研究、撰寫與程式驗收','Research, writing & QA'],
    tip:['ChatGPT 整理證據和初稿，Codex 實作及跑測試。兩個入口可以分工，對話和工具權限仍要逐項交接。','Use ChatGPT for synthesis and drafts, Codex for implementation and tests. Pass context and permissions explicitly.'],
    agents:['合資格的 ChatGPT 和 Codex 都能分派子代理。並行數視乎環境。','Eligible ChatGPT and Codex sessions can use subagents. Capacity varies by environment.']},
  {id:'dot',name:'ChatGPT Dot',short:'Dot',x:0,z:-3.05,bot:2,tint:'#b28af9',channels:['ChatGPT Dot'],
    job:['協調、追蹤與交接','Coordination & follow-up'],
    tip:['整理待辦、追蹤依賴，將程式或研究任務交畀合適入口。跨應用功能視乎已連接的工具和權限。','Track dependencies and route research or coding work. Access depends on connected tools and permissions.'],
    agents:['可使用背景代理及雲端對話。已轉交的任務只在實際執行組記一次。','Can use background agents and cloud threads. Count delegated work only in the executing room.']},
  {id:'grok',name:'Grok',short:'Grok',x:5.8,z:-3.05,bot:3,tint:'#f3a157',channels:['Grok'],
    job:['時事線索與交叉核對','Current events & source checks'],
    tip:['追蹤最新消息，核對原始來源同發佈時間。Grok Bot 另有獨立工位。','Track new developments and check original sources and dates. Grok Bot has its own desk.'],
    agents:['只計 Grok 回報中列明嘅子代理。未收到名單時，人數保留未知。','Only reported subagents count. Without a roster the headcount is unknown.']},
  {id:'build',name:'Grok Bot · Cursor',short:'Grok Bot',x:5.8,z:3.05,bot:4,tint:'#86afff',channels:['Grok Bot','Cursor / Grok Build'],
    job:['平行開發、除錯與測試','Parallel builds & debugging'],
    tip:['適合拆分互不干擾的改動、檢查差異及跑測試。Grok Bot 是助手，Cursor 是工作環境。','Split independent changes, inspect diffs and run tests. Grok Bot is an assistant, Cursor is a work environment.'],
    agents:['支援的開發環境可平行執行代理和子任務。以實際運行紀錄為準。','Supported coding environments can run parallel agents and subtasks. Verify them against run records.']},
  {id:'muse',name:'Meta Muse',short:'Muse',x:-5.8,z:3.05,bot:5,tint:'#f18db0',channels:['Meta Muse'],
    job:['視覺提案與內容變體','Creative concepts & variants'],
    tip:['先試做分鏡、視覺方向和文案變體，再用同一份簡報驗收。技能按可用功能及工作需要調用。','Try storyboards, art direction and copy variants. Evaluate against the same brief. Skills depend on the task and available features.'],
    agents:['暫未核實此帳戶可以管理子代理，保留未知狀態。','Subagent controls for this account are unverified. Leave the count unknown.']}
];
export const TEAM=Object.fromEntries(TEAMS.map(t=>[t.id,t]));
export const STATUS={work:['工作中','Working'],idle:['休息中','Lounge'],review:['待批核','In review'],unknown:['未回報','Unreported'],old:['上次更新','Last updated'],recent:['近期有活動','Recent activity']};
export const STAGES={draft:['待交接','To hand off'],work:['已確認開工','Confirmed work'],review:['待批核','For approval'],redo:['待修訂','Revise'],approved:['已批核','Approved'],closed:['已取消','Cancelled']};
export const FORMAT='studio-teams/1';
export const MAX_REPORT_BYTES=512000;
export const FRESH=30*60*1000;
const has=(obj,k)=>Object.hasOwn(obj,k);
function valid(ok){if(!ok)throw Error('format');}
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function label(x,n=90){
  valid(typeof x==='string'&&x.trim()&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(x));
  return x.trim();
}
const bounded=(x,min,max)=>{valid(Number.isFinite(x)&&x>=min&&x<=max);return x;};
const count=(x,min,max)=>{valid(Number.isInteger(x));return bounded(x,min,max);};
function stamp(s,now=Infinity){
  valid(typeof s==='string'&&s.length<=40&&/^\d{4}-\d\d-\d\dT\d\d:\d\d.*(Z|[+-]\d\d:\d\d)$/.test(s));
  const n=Date.parse(s);valid(Number.isFinite(n)&&n>946684800000&&n<=now+300000);
  return new Date(n).toISOString();
}
export function blank(){return {v:1,link:'unknown',plans:{},skills:{},quotas:{},rosters:[],activity:[],tasks:[],checks:[]};}
// A device snapshot counts top-level work. It can never create a person or alter a quota.
export const LIVE_WINDOW=180000;
const activityKinds=new Set(['manual','screen','reader','session']);
export function activityEntry(raw,team,at){
  valid(object(raw)&&activityKinds.has(raw.kind)&&TEAM[team].channels.includes(raw.channel));
  const device=label(raw.device,58);
  valid(raw.partial==null||typeof raw.partial==='boolean');
  const running=raw.running==null?null:count(raw.running,0,1000);
  const waiting=raw.waiting==null?null:count(raw.waiting,0,1000);
  const state=raw.state;
  valid(['work','review','idle','recent','unknown'].includes(state));
  if(state==='work')valid(running===null||running>0);
  else valid(!running);
  if(state==='review')valid(waiting===null||waiting>0);
  if((state==='unknown'||state==='recent'||state==='idle'))valid(!waiting);
  if(state==='idle')valid(!raw.partial&&raw.kind!=='reader');
  if(state==='recent'||state==='unknown')valid(running===null&&waiting===null);
  const seen=raw.seen?stamp(raw.seen):null;
  if(seen)valid(seen<=at);
  if(state==='recent')valid(seen&&raw.kind==='reader');
  if(raw.deviceWide!=null)valid(typeof raw.deviceWide==='boolean'&&raw.channel==='Codex'&&['reader','session'].includes(raw.kind));
  return {device,channel:raw.channel,kind:raw.kind,state,running,waiting,partial:raw.partial===true,seen,...(raw.deviceWide?{deviceWide:true}:{})};
}
export function activityFresh(row,now=Date.now()){
  const a=row.activity;
  const age=now-Date.parse(row.at);
  if(age< -30000)return false;
  if(row.source==='sample')return true;
  if((a.state==='recent'||a.deviceWide&&a.seen)&&now-Date.parse(a.seen)>LIVE_WINDOW)return false;
  return age<=((a.kind==='reader'||a.kind==='session')?LIVE_WINDOW:FRESH);
}
const sameDevice=(a,b)=>a.trim().normalize('NFKC').toLowerCase()===b.trim().normalize('NFKC').toLowerCase();
export function activityRows(s,team='',project='',now=Date.now()){
  const rows=(s.activity||[]).filter(r=>(!team||r.team===team)&&(!project||r.project===project))
    .map(r=>({...r,current:activityFresh(r,now)})).sort((a,b)=>Number(b.current)-Number(a.current)||b.at.localeCompare(a.at));
  if(project)return rows;
  // A newer all-device reading supersedes per-folder counts. If one folder
  // has newer data, discard the aggregate rather than count that job twice.
  return rows.filter(row=>{
    if(row.activity.channel!=='Codex'||!row.current)return true;
    const newest=rows.find(r=>r.current&&r.activity.channel==='Codex'&&sameDevice(r.activity.device,row.activity.device));
    return newest.activity.deviceWide?row===newest:!row.activity.deviceWide;
  });
}
// Only active teams contribute quota. A legacy sharing flag cannot alias two products.
export function pool(id){
  return id!=='dot'&&has(TEAM,id)?id:null;
}
function state(value){valid(['work','idle','review','unknown'].includes(value));return value;}
export function normalizeQuota(q){
  valid(object(q));
  const out={};
  if(q.limit!=null||q.used!=null){
    out.limit=bounded(q.limit,.000001,1e12);out.used=bounded(q.used,0,out.limit);
    out.unit=label(q.unit||'units',25);out.usedPct=out.used/out.limit*100;
    if(q.usedPct!=null)valid(Number.isFinite(q.usedPct)&&Math.abs(out.usedPct-q.usedPct)<=.51);
  }else out.usedPct=bounded(q.usedPct,0,100);
  if(q.minutes!=null)out.minutes=count(q.minutes,1,527040);
  if(q.reset!=null)out.reset=stamp(q.reset);
  if(q.window)out.window=label(q.window,42);
  return out;
}
function workers(arr){
  valid(Array.isArray(arr)&&arr.length<=100);const ids=new Set();
  return arr.map(a=>{
    valid(object(a));
    const id=label(a.id,80);valid(!ids.has(id));ids.add(id);
    return {id,label:label(a.label||id,80),role:label(a.role||'Agent',100),state:state(a.state)};
  });
}
function check(row,now){
  valid(object(row)&&typeof row.team==='string'&&has(TEAM,row.team)&&(typeof row.accepted==='boolean'||row.accepted===null));
  const total=count(row.total,1,100000);
  return {team:row.team,at:stamp(row.at,now),benchmark:label(row.benchmark,100),total,passed:count(row.passed,0,total),
    accepted:row.accepted,minutes:row.minutes==null?null:bounded(row.minutes,.001,525600),note:row.note?label(row.note,350):''};
}
export function normalizeReport(raw,now=Date.now()){
  valid(object(raw)&&typeof raw.team==='string'&&has(TEAM,raw.team));
  const r={team:raw.team,at:stamp(raw.at,now)};
  if(raw.project)r.project=label(raw.project,140);
  if(raw.plan)r.plan=label(raw.plan,72);
  if(raw.quotaSource!=null){
    valid(raw.team==='build'&&raw.quota!=null&&['grok-bot','cursor'].includes(raw.quotaSource));
    r.quotaSource=raw.quotaSource;
  }
  if(raw.quota!=null){
    valid(raw.team!=='dot');r.quota=normalizeQuota(raw.quota);
    if(raw.secondary!=null)r.secondary=normalizeQuota(raw.secondary);
  }
  if(raw.skills!=null){
    valid(Array.isArray(raw.skills)&&raw.skills.length<=300);r.skills=[...new Set(raw.skills.map(s=>label(s,160)))];
    if(raw.skillScope)r.skillScope=label(raw.skillScope,80);
  }
  if(raw.lead!=null||raw.workers!=null){
    valid(r.project);r.lead=state(raw.lead||'unknown');
    if(raw.workers!=null)r.workers=workers(raw.workers);
    if(raw.slots!=null)r.slots=count(raw.slots,1,1000);
    if(raw.scope)r.scope=label(raw.scope,80);
    if(raw.rosterDevice!=null)r.rosterDevice=label(raw.rosterDevice,58);
  }
  if(raw.activity!=null){
    valid(r.project);r.activity=activityEntry(raw.activity,raw.team,r.at);
    if(r.rosterDevice)valid(sameDevice(r.rosterDevice,r.activity.device));
  }
  if(raw.check)r.check=check({...raw.check,team:r.team,at:r.at},now);
  valid(r.plan||r.quota||r.skills||r.lead||r.check||r.activity);
  return r;
}
export function parseReport(text,now=Date.now()){
  valid(typeof text==='string'&&text.length<=MAX_REPORT_BYTES);
  const x=JSON.parse(text);valid(x?.format===FORMAT&&Array.isArray(x.reports)&&x.reports.length>0&&x.reports.length<=150);
  return x.reports.map(r=>normalizeReport(r,now));
}
// A Grok Bot weekly reading and Cursor account spend have different
// denominators. Preserve both, regardless of which was observed more recently.
export const quotaKey=r=>r.team==='build'&&r.quotaSource==='grok-bot'?'buildBot':r.team;
export function applyReports(s,rows,source='file',now=Date.now()){
  const received=rows.map(r=>normalizeReport(r,now));
  valid(['file','manual','sample','device'].includes(source));
  const next=structuredClone(s);next.activity??=[];let changed=0;
  for(const r of received){
    const meta={at:r.at,source};
    const write=(bucket,data,key=r.team)=>{
      if(!bucket[key]||bucket[key].at<r.at){bucket[key]={...meta,...data};changed++;}
    };
    if(r.plan)write(next.plans,{name:r.plan});
    if(r.quota)write(next.quotas,{main:r.quota,...(r.secondary?{secondary:r.secondary}:{}),...(r.quotaSource?{quotaSource:r.quotaSource}:{})},quotaKey(r));
    if(r.skills)write(next.skills,{names:r.skills,scope:r.skillScope||''});
    if(r.lead){
      const index=next.rosters.findIndex(x=>x.team===r.team&&x.project===r.project&&sameDevice(x.rosterDevice||'',r.rosterDevice||''));
      if(index<0||next.rosters[index].at<r.at){
        const item={...meta,team:r.team,project:r.project,lead:r.lead,workers:r.workers??null,scope:r.scope||'',slots:r.slots??null};
        if(r.rosterDevice)item.rosterDevice=r.rosterDevice;
        if(index<0)next.rosters.push(item);else next.rosters[index]=item;changed++;
      }
    }
    if(r.activity){
      const copy={...meta,team:r.team,project:r.project,activity:r.activity};
      const index=next.activity.findIndex(v=>v.team===r.team&&v.project===r.project&&v.activity.channel===r.activity.channel&&sameDevice(v.activity.device,r.activity.device));
      if(index<0){next.activity.push(copy);changed++;}
      else if(next.activity[index].at<r.at){next.activity[index]=copy;changed++;}
    }
    if(r.check&&!next.checks.some(c=>c.team===r.team&&c.at===r.at&&c.benchmark===r.check.benchmark)){next.checks.unshift(r.check);changed++;}
  }
  valid(next.rosters.length<=250&&next.checks.length<=500&&next.activity.length<=150);
  return {next,changed};
}
function quotaEntries(s,team){
  return (team==='build'?['build','buildBot']:[team]).flatMap(key=>{
    const q=s.quotas[key];
    if(!q)return [];
    const row={team,at:q.at,quota:q.main,secondary:q.secondary,...(q.quotaSource?{quotaSource:q.quotaSource}:{})};
    valid(quotaKey(row)===key);
    return [[q.source,row]];
  });
}
// Explicit report-only transfer. Drafts, task history and performance reviews stay on the sending device.
export function transferRows(s,filter=''){
  const rows=[];
  for(const t of TEAMS){
    const team=t.id,p=s.plans[team],k=s.skills[team];
    if(p)rows.push({team,at:p.at,plan:p.name});
    if(k)rows.push({team,at:k.at,skills:k.names,skillScope:k.scope});
    for(const [,row] of quotaEntries(s,team))rows.push(row);
  }
  for(const r of s.rosters)if(has(TEAM,r.team)&&(!filter||r.project===filter))rows.push({team:r.team,at:r.at,project:r.project,lead:r.lead,workers:r.workers,scope:r.scope,slots:r.slots,rosterDevice:r.rosterDevice});
  for(const r of s.activity||[])if(has(TEAM,r.team)&&(!filter||r.project===filter))rows.push({team:r.team,at:r.at,project:r.project,activity:r.activity});
  return rows;
}
export function usage(s,id,now=Date.now(),scope='default'){
  const key=id==='build'&&(scope==='grok-bot'||(scope==='default'&&s.quotas.buildBot))?'buildBot':pool(id);
  if(!key||!s.quotas[key])return null;
  const r={from:id,...s.quotas[key]};
  const stale=r.source!=='sample'&&(now-Date.parse(r.at)>FRESH||Date.parse(r.at)-now>30000);
  const describe=q=>q?{...q,stale,expired:!!q.reset&&Date.parse(q.reset)<=now,left:Math.round((100-q.usedPct)*100)/100}:null;
  return {...r,...describe(r.main),secondary:describe(r.secondary)};
}
export function projects(s){return [...new Set([...s.rosters,...(s.activity||[])].map(x=>x.project))];}
export const MACHINES={msi:'MSI',mac:'Mac',lab:'Lab'};
const machineOf=value=>{
  const id=String(value||'').trim().normalize('NFKC').toLowerCase();
  return has(MACHINES,id)?id:'';
};
export const rosterFresh=(r,now=Date.now())=>r.source==='sample'||(now-Date.parse(r.at)>=-30000&&now-Date.parse(r.at)<=(r.team==='openai'&&machineOf(r.rosterDevice)?LIVE_WINDOW:FRESH));
function rosterRows(s,team,project,now){
  const rows=s.rosters.filter(r=>r.team===team&&(!project||r.project===project)).sort((a,b)=>b.at.localeCompare(a.at));
  if(team!=='openai'||project)return rows;
  const live=activityRows(s,team,project,now).filter(r=>r.current&&r.activity.deviceWide);
  return rows.filter(row=>{
    if(!row.rosterDevice)return true;
    const device=live.find(r=>sameDevice(row.rosterDevice,r.activity.device));
    return !device||row.at>device.at||row.project===device.project;
  });
}
export function codexDevices(s,filter='',now=Date.now()){
  const rows=activityRows(s,'openai',filter,now).filter(r=>r.activity.channel==='Codex');
  const named=rosterRows(s,'openai',filter,now);
  return Object.entries(MACHINES).map(([device,title])=>{
    const data=rows.filter(r=>machineOf(r.activity.device)===device);
    const active=data.filter(r=>r.current);
    const history=named.filter(r=>machineOf(r.rosterDevice)===device).sort((a,b)=>b.at.localeCompare(a.at));
    const current=history.filter(r=>rosterFresh(r,now));
    const lists=current.filter(r=>r.workers!==null);
    const members=new Map();
    for(const r of lists)for(const w of r.workers)if(!members.has(w.id))members.set(w.id,{...w,project:r.project});
    const working=active.filter(r=>r.activity.state==='work');
    const counts=working.filter(r=>r.activity.running!=null);
    const incomplete=counts.length<working.length||working.some(r=>r.activity.partial);
    const running=counts.length?counts.reduce((v,r)=>v+r.activity.running,0):null;
    const reported=k=>active.some(r=>r.activity.state===k)||current.some(r=>r.lead===k);
    const state=reported('work')||[...members.values()].some(w=>w.state==='work')?'work'
      :reported('review')||[...members.values()].some(w=>w.state==='review')?'review'
      :reported('recent')?'recent'
      :reported('idle')&&active.every(r=>r.activity.state==='idle')&&active.length===data.length&&current.length===history.length&&current.every(r=>r.lead==='idle')?'idle'
      :!active.length&&!current.length&&(data.length||history.length)?'old':'unknown';
    const at=[...data,...history].map(r=>r.at).sort().at(-1);
    const partial=lists.length<history.length||active.some(r=>!lists.some(q=>q.project===r.project)||r.activity.partial);
    return {device,title,at,state,history,data,running,incomplete,partial,count:lists.length?members.size:null,members:[...members.values()]};
  });
}
export function summary(s,id,filter='',now=Date.now()){
  const all=rosterRows(s,id,filter,now);
  const fresh=all.filter(r=>rosterFresh(r,now));
  const unique=new Map();
  for(const r of fresh.length?fresh:all)for(const w of r.workers||[]){
    if(!unique.has(w.id))unique.set(w.id,{...w,project:r.project,at:r.at,device:id==='openai'?machineOf(r.rosterDevice):''});
  }
  const known=fresh.some(r=>r.workers!==null);
  const members=[...unique.values()];
  const working=members.filter(w=>w.state==='work').length;
  const devices=activityRows(s,id,filter,now),seen=devices.filter(x=>x.current);
  const at=[...all,...devices].map(r=>r.at).sort().at(-1);
  const uncovered=seen.some(d=>!fresh.some(r=>r.project===d.project&&r.workers!==null&&(!r.rosterDevice||sameDevice(r.rosterDevice,d.activity.device))));
  const partial=known&&(fresh.length!==all.length||fresh.some(r=>r.workers===null)||uncovered);
  const observed=k=>seen.some(r=>r.activity.state===k);
  const workingSources=seen.filter(x=>x.activity.state==='work');
  const totals=workingSources.filter(x=>x.activity.running!==null);
  const runningCount=totals.length?totals.reduce((sum,x)=>sum+x.activity.running,0):null;
  const incomplete=totals.length<workingSources.length||totals.some(x=>x.activity.partial);
  const staffState=k=>fresh.some(r=>r.lead===k);
  const stations=id==='openai'?codexDevices(s,filter,now):[];
  const tracked=stations.some(q=>q.at);
  const cloudOnly=id==='build'&&!filter&&seen.length>0&&seen.every(x=>x.activity.device==='Cursor Cloud')&&!fresh.length;
  const missing=cloudOnly||devices.some(r=>!r.current||r.activity.state==='unknown')||(tracked&&stations.some(q=>q.state==='unknown'||q.state==='old'));
  const stale=(!fresh.length&&all.length>0)||(!seen.length&&devices.length>0);
  // A missing or expired source cannot direct a lead to the lounge.
  const status=(known&&working>0)||observed('work')||staffState('work')||stations.some(q=>q.state==='work')?'work'
    :(known&&members.some(w=>w.state==='review'))||observed('review')||staffState('review')?'review'
    :observed('recent')?'recent'
    :!missing&&fresh.length===all.length&&fresh.every(r=>r.lead==='idle')&&(observed('idle')||staffState('idle'))?'idle'
    :!fresh.length&&!seen.length&&stale?'old':'unknown';
  return {id,status,at,known,stations,partial:partial||Boolean(tracked&&known&&stations.some(q=>q.count==null||q.partial)),working:known?working:null,count:known?members.length:null,stale,members,all,devices,runningCount,incomplete};
}
export function scorecards(s){
  const groups=new Map();
  for(const c of s.checks){
    const key=JSON.stringify([c.benchmark,c.total]);
    if(!groups.has(key))groups.set(key,{benchmark:c.benchmark,total:c.total,teams:{}});
    const table=groups.get(key).teams;table[c.team]??={n:0,passed:0,accepted:0,reviewed:0,times:[]};
    const row=table[c.team];row.n++;row.passed+=c.passed;if(c.accepted!==null){row.reviewed++;row.accepted+=Number(c.accepted);}
    if(c.minutes!=null)row.times.push(c.minutes);
  }
  return [...groups.values()].map(group=>({...group,rows:Object.entries(group.teams).map(([team,r])=>{
    r.times.sort((a,b)=>a-b);const n=r.times.length;
    return {team,n:r.n,passPct:100*r.passed/(r.n*group.total),acceptPct:r.reviewed?100*r.accepted/r.reviewed:null,median:n?(r.times[(n-1)>>1]+r.times[n>>1])/2:null};
  })}));
}
// Validate historical cards only when restoring an existing encrypted workspace.
export function task(raw,now=Date.now()){
  valid(object(raw)&&typeof raw.team==='string'&&has(TEAM,raw.team)&&typeof raw.stage==='string'&&has(STAGES,raw.stage)&&TEAM[raw.team].channels.includes(raw.channel));
  return {id:label(raw.id,80),team:raw.team,channel:raw.channel,project:label(raw.project,140),brief:label(raw.brief,3500),
    result:raw.result?label(raw.result,1800):'',stage:raw.stage,at:stamp(raw.at,now)};
}
export function restore(s,now=Date.now()){
  valid(s?.v===1&&['unknown','separate','shared'].includes(s.link));
  // A shared/separate setting only existed before Grok and the Bot were split.
  // Keep those legacy balances and work cards in their original private archive.
  const legacy=s.link!=='unknown',currentTeam=row=>!legacy||row?.team!=='grok';
  const archived=object(s.archivedGrok)?structuredClone(s.archivedGrok):{};
  const rows=[];
  for(const team of Object.keys(TEAM)){
    if(legacy&&team==='grok')continue;
    const p=s.plans[team],k=s.skills[team];
    if(p)rows.push([p.source,{team,at:p.at,plan:p.name}]);
    if(k)rows.push([k.source,{team,at:k.at,skills:k.names,skillScope:k.scope}]);
    rows.push(...quotaEntries(s,team));
  }
  valid(Array.isArray(s.rosters)&&s.rosters.length<=250&&Array.isArray(s.tasks)&&s.tasks.length<=300&&Array.isArray(s.checks)&&s.checks.length<=500);
  for(const r of s.rosters.filter(currentTeam))rows.push([r.source,{team:r.team,at:r.at,project:r.project,lead:r.lead,workers:r.workers,scope:r.scope,slots:r.slots,rosterDevice:r.rosterDevice}]);
  valid(s.activity===undefined||Array.isArray(s.activity)&&s.activity.length<=150);
  for(const r of (s.activity||[]).filter(currentTeam))rows.push([r.source,{team:r.team,at:r.at,project:r.project,activity:r.activity}]);
  let result=blank();
  for(const source of ['file','manual','device']){
    const feed=rows.filter(x=>x[0]===source).map(x=>x[1]);
    if(feed.length)result=applyReports(result,feed,source,now).next;
  }
  valid(rows.every(x=>['file','manual','device'].includes(x[0])));
  result.tasks=s.tasks.filter(currentTeam).map(t=>task(t,now));
  result.checks=s.checks.filter(currentTeam).map(c=>check(c,now));
  if(legacy){
    for(const key of ['plans','skills','quotas'])if(s[key]?.grok)archived[key]=structuredClone(s[key].grok);
    for(const key of ['rosters','activity','tasks','checks']){
      const former=(s[key]||[]).filter(row=>row?.team==='grok');
      if(former.length)archived[key]=structuredClone(former);
    }
    archived.link=s.link;
  }
  if(Object.keys(archived).length)result.archivedGrok=archived;
  return result;
}

// A sandbox, constructed on demand. Never merged into a personal workspace.
export function sample(en=false,now=Date.now()){
  const tr=(a,b)=>en?b:a;
  const p=tr('海港步行地圖','Harbour walk'),q=tr('社區口述歷史','Oral history');
  const at=new Date(now-60000).toISOString(),reset=new Date(now+39*3600000).toISOString();
  const people=(jobs)=>jobs.map(([id,zh,english,state='work'])=>({id,label:id,role:tr(zh,english),state}));
  const rows=[
    {team:'openai',project:p,lead:'work',workers:people([['A1','無障礙測試','Accessibility'],['A2','資料清理','Data cleaning'],['A3','地圖組件','Map view']]),quota:{usedPct:32,reset,minutes:10080},skills:['documents','review','spreadsheets']},
    {team:'dot',project:q,lead:'idle',workers:[],skills:['calendar','drive']},
    {team:'grok',project:q,lead:'idle',workers:[]},
    {team:'build',project:p,lead:'work',workers:people([['B1','流動版','Mobile UI'],['B2','網頁測試','Browser tests']])},
    {team:'muse',project:q,lead:'review',workers:[],quota:{used:4,limit:10,unit:tr('次','uses'),reset}}
  ].map(r=>({at,...r}));
  const s=applyReports(blank(),rows,'sample',now).next;
  s.tasks=[
    ['muse',q,'review',tr('選擇訪談封面主色','Choose a cover palette'),tr('暖橙配墨綠，已備三款封面草圖。','Three cover studies in tangerine and pine.')],
    ['openai',p,'work',tr('核對沿海步道的無障礙設施','Verify accessible routes on the waterfront')],
    ['build',p,'work',tr('修正手機地圖的縮放手勢','Fix pinch-to-zoom on mobile')]
  ].map(([team,project,stage,brief,result],i)=>task({team,project,stage,brief,result,channel:TEAM[team].channels.at(-1),at,id:'demo-'+i},now));
  s.checks=['openai','dot','openai','dot'].map((team,i)=>({team,at,benchmark:tr('逐條核對 10 個出處','Check ten source citations'),passed:[9,10,10,8][i],total:10,accepted:i!==3,minutes:[5,6,7,6][i],note:''}));
  return s;
}

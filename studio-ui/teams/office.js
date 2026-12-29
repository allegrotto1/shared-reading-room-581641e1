import {TEAM,TEAMS,MACHINES,codexDevices,STATUS,MAX_REPORT_BYTES,blank,applyReports,parseReport,projects,summary,usage,activityRows,activityFresh,rosterFresh,transferRows} from './core.js?v=29grok1';
import {createVault} from './vault.js?v=29grok1';
import {esc as h,opt,btn,ibtn,icon,portrait} from './ui.js?v=29refresh1';

import {boundedText,linkToken,queryReader,observations,readSources,mergeReadings,coverage,usageReadings,dueForRefresh,readTab,READER_ORIGIN,openReader} from './refresh.js?v=29grok1';

const now=()=>new Date().toISOString();
const round=n=>Number(n.toFixed(2));
const has=(obj,k)=>Object.hasOwn(obj,k);
const fmt=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
const withHK=value=>new Date(new Date(value).getTime()+28800000).toISOString().slice(0,16);
const timeHK=at=>new Date(Date.parse(at)+28800000).toISOString().slice(11,19);
const resetDate=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
export async function mount(el,scoped,view,hooks){
  const root=el.attachShadow({mode:'open'});
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('office.css?v=29grok1',import.meta.url);
  const loaded=new Promise((yes,no)=>{sheet.onload=yes;sheet.onerror=no;});
  root.append(sheet);
  const [vault]=await Promise.all([createVault(scoped),loaded]);
  if(hooks.signal.aborted)return;
  let state,warning=false;
  try{state=await vault.load();}catch{state=blank();warning=true;}
  if(hooks.signal.aborted)return;
  const office=new Office(root,view,hooks,vault,state,warning);
  return {update:view=>office.update(view),openReports:mode=>{
    if(office.closed)return;
    if(mode==='report')office.activityPanel();
    if(mode==='import')office.dataPanel();
  }};
}
class Office {
  constructor(root,view,hooks,vault,state,warning){
    Object.assign(this,{root,view,hooks,vault,state,warning,filter:'',closed:false});
    this.$=id=>root.getElementById(id);
    this.tr=(a,b)=>this.view.english?b:a;
    this.pick=pair=>pair[Number(this.view.english)];
    this.when=at=>fmt(at,this.view.english);
    const shell=document.createElement('div');shell.className='shell';
    shell.innerHTML='<div id="bar"></div><div class="checkline"><div id="checked" aria-live="polite" aria-atomic="true"></div><div id="quickUsage"></div></div><div id="notice" role="status" hidden></div><div data-inbox="home" aria-live="polite" hidden></div><div id="pulse"></div><div id="codexStations"></div><div class="layout"><div class="scene" id="scene"><div id="metrics"></div><div id="viewport" class="viewport"><canvas aria-hidden="true"></canvas><div id="labels"></div><div id="fallback" hidden></div></div><div id="controls"></div></div><aside id="side"></aside></div><div id="starter" hidden></div><div id="foot"></div><div id="toast" role="status" hidden></div><dialog id="modal" aria-labelledby="modalTitle"><div id="content"></div><div id="alert" role="alert" hidden></div></dialog><input id="pairFile" type="file" accept=".json,application/json" hidden><input id="file" type="file" accept=".json,application/json" hidden>';
    root.append(shell);const $=this.$;
    this.dialog=$('modal');
    this.paired=false;this.selected=[];this.inboxEpoch=0;
    this.readerTab=new URL(location.href).searchParams.get('office')==='reader'?window.opener:null;
    this.tabReady=!!this.readerTab;
    try{this.paired=vault.hasLink();}catch{this.warning=true;}
    this.signal=hooks.signal;
    this.signal.addEventListener('abort',()=>this.destroy(),{once:true});
    const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:this.signal});
    on(root,'click',e=>{
      const b=e.target.closest('[data-do]');
      if(b&&!b.disabled)this.action(b.dataset.do,b.dataset.id).catch(e=>this.error(e));
    });
    on(root,'submit',e=>{e.preventDefault();this.submit(e.target).catch(e=>this.error(e));});
    on(root,'change',e=>this.change(e.target).catch(e=>this.error(e)));
    const dragFile=e=>e.dataTransfer?.types?.includes('Files');
    on(shell,'dragover',e=>{
      if(!dragFile(e))return;
      e.preventDefault();
      e.dataTransfer.dropEffect=this.dialog.open?'none':'copy';
    });
    on(shell,'drop',e=>{
      if(!dragFile(e))return;
      e.preventDefault();
      if(this.dialog.open||e.dataTransfer.files.length!==1)return;
      this.pickFile(e.dataTransfer.files[0]).catch(e=>this.error(e));
    });
    on(this.dialog,'click',e=>{if(e.target===this.dialog&&this.dialog.open){
      const r=this.dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();
    }});
    on(this.dialog,'close',()=>{
      if(this.dialog.open)return;
      $('content').replaceChildren();$('alert').hidden=true;this.activeView=null;this.pending=null;this.backup=null;
    });
    on(window,'message',e=>{
      if(e.origin!==READER_ORIGIN||!this.readerTab||e.source!==this.readerTab)return;
      if(e.data?.type==='studio-reader/disconnected'){
        this.tabReady=false;this.readerTab=null;this.connectionEpoch=(this.connectionEpoch||0)+1;
        this.lastCheck=null;this.paintCheck();
        if(this.dialog.open&&this.activeView?.kind==='connect')this.dataPanel();
        this.toast(this.tr('本機分頁已中斷。','The reader tab disconnected.'));
      }else if(e.data?.type==='studio-reader/ready'){
        this.tabReady=true;this.lastAttempt=0;
        if(this.dialog.open&&this.activeView?.kind==='connect')this.dialog.close();
        this.updateAll().catch(err=>this.error(err));
      }
    });
    on(window,'storage',e=>{
      if(e.key===vault.pairSlot||e.key===null){this.paired=!!e.newValue;this.connectionEpoch=(this.connectionEpoch||0)+1;}
      if(e.key===vault.slot||e.key===null)this.followStorage(e);
    });
    on(document,'fullscreenchange',()=>this.controls());
    on(document,'visibilitychange',()=>{if(!document.hidden){this.refresh();this.autoRead(true);}});
    on(window,'online',()=>this.autoRead(true));
    this.clock=setInterval(()=>{if(!document.hidden){this.refresh();this.autoRead();}},15000);
    this.renderLabels();this.render(true);this.loadStage();this.autoRead();
    if(typeof ResizeObserver!=='undefined'){
      this.visibility=new ResizeObserver(()=>{
        const visible=!!root.host.getClientRects().length;
        if(visible&&!this.wasVisible)this.autoRead(true);
        this.wasVisible=visible;
      });
      this.visibility.observe(root.host);
    }
  }
  async followStorage(event){
    if(this.closed)return;
    this.connectionEpoch=(this.connectionEpoch||0)+1;
    const epoch=this.connectionEpoch;
    if(!event.newValue||this.saving||this.backup||this.pending||this.warning){
      this.warning=true;this.unwatch();this.notice();return;
    }
    // Passive monitor tabs can follow another tab's authenticated save. Never
    // replace a pending user edit, nor silently recover from a storage failure.
    this.following=true;
    try{
      const next=await this.vault.load();
      if(this.closed||epoch!==this.connectionEpoch)return;
      this.state=next;
      if(!this.names.includes(this.filter))this.filter='';
      this.render();this.refresh();
    }catch{
      if(!this.closed){this.warning=true;this.unwatch();this.notice();}
    }finally{this.following=false;}
  }
  autoRead(returning=false){
    if(this.closed)return;
    const visible=!document.hidden&&this.root.host.isConnected&&this.root.host.getClientRects().length>0;
    const blocked=this.warning||this.following||this.refreshing||this.saving||this.busy||(this.dialog.open&&(!this.activeView||this.activeView.kind==='connect'));
    if(dueForRefresh({visible,blocked,last:this.lastAttempt,returning})){
      this.updateAll(null,true).catch(e=>this.error(e));
    }else if(visible&&!blocked&&this.lastAttempt&&!this.readTimer){
      this.scheduleRead();
    }
  }
  scheduleRead(){
    clearTimeout(this.readTimer);
    const remaining=60000-(Date.now()-this.lastAttempt);
    this.readTimer=setTimeout(()=>{this.readTimer=null;this.autoRead();},Math.max(10,remaining));
  }
  get data(){return this.state;}
  get en(){return this.view.english;}
  get names(){return projects(this.data).sort((a,b)=>a.localeCompare(b,this.en?'en-GB':'zh-HK'));}
  get rows(){return TEAMS.map(t=>summary(this.data,t.id,this.filter));}
  update(view){
    if(this.closed)return;
    const old=this.view;this.view=view;
    if(old.english===view.english&&old.night===view.night)return;
    this.render();
  }
  async save(data){
    if(this.warning||this.closed||this.saving)throw Error('conflict');
    this.saving=true;
    try{await this.vault.save(data);}
    catch(e){this.warning=true;this.unwatch();this.notice();throw e;}
    finally{this.saving=false;}
    if(!this.closed)this.state=data;
  }
  async ingest(rows,source='file'){
    const {next,changed}=applyReports(this.data,rows,source);
    if(changed)await this.save(next);
    return changed;
  }
  error(reason){
    if(this.closed)return;
    if(reason?.message==='retired')return this.toast(this.tr('回報只涉及已移除嘅組別，冇匯入任何資料。','No data imported. This report contains only a former team.'));
    this.toast(this.warning?this.tr('未能寫入，請備份並重新載入。','Save unavailable. Back up and reload.'):this.tr('未能完成，請檢查數值、日期、檔案格式或瀏覽器權限。','Check the values, date, file format or browser permissions.'));
  }
  toast(message){
    if(this.closed)return;
    const x=this.$(this.dialog.open?'alert':'toast');
    x.hidden=false;x.textContent=message;clearTimeout(this.toastClock);
    this.toastClock=setTimeout(()=>x.hidden=true,4900);
  }
  notice(){
    this.paintInbox();this.paintCheck();
    const n=this.$('notice'),tr=this.tr;n.hidden=!(this.warning||this.watching);
    n.textContent=this.warning?tr('儲存空間不可用或另一個分頁已有更新。為保留原有資料，請備份再重新載入。','Storage is unavailable or another tab changed this workspace. Back up and reload before editing.'):
      this.watching?tr('正在讀取已選擇的本機檔案，僅此登入期間有效。','Reading your selected file for this sign-in only.'):'';
  }
  render(instant=false){
    if(this.closed)return;
    this.root.host.classList.toggle('light',!this.view.night);
    this.bar();this.notice();this.starter();this.metrics();this.side();this.controls();this.foot();this.sync(instant);
  }
  refresh(){
    if(this.closed)return;
    this.metrics();this.side();this.sync();this.paintCheck();
    if(this.dialog.open&&this.activeView){
      const {kind,id,worker}=this.activeView;
      if(kind==='results')this.resultsPanel();
      if(kind==='station')this.stationPanel(id);
      if(kind==='details')this.details(id,worker);
      if(kind==='activity')this.activityPanel();
    }
  }
  // Only authenticated observations enter the monitor. Backups and imports retain their own review step.
  async getInbox(signal){
    const res=await fetch(new URL('./inbox.dat',import.meta.url),{
      cache:'no-store',credentials:'omit',redirect:'error',mode:'same-origin',signal
    });
    const code=(await boundedText(res,750000)).trim();
    const rows=observations(await this.vault.receive(code));
    return {rows};
  }
  async readInbox(){
    if(this.closed||this.warning||this.readingInbox||this.refreshing)return;
    const epoch=++this.inboxEpoch;
    this.readingInbox=true;this.paintInbox();
    const [feed]=await readSources([{name:'inbox',read:s=>this.getInbox(s),ms:6000}],this.signal);
    if(this.closed||epoch!==this.inboxEpoch)return;
    this.readingInbox=false;
    this.inboxError=!!feed.error;
    if(!feed.error)this.incoming=feed.rows.length?feed.rows:null;
    this.paintInbox();
  }
  paintInbox(){
    if(this.closed)return;
    const tr=this.tr,rows=this.incoming,available=rows&&!this.warning;
    let fresh=false,full=false;
    if(available){
      try{fresh=applyReports(this.state,rows,'file').changed>0;}catch{full=true;}
    }
    for(const el of this.root.querySelectorAll('[data-inbox]')){
      let html='';
      if(full){
        html='<small>'+tr('本機名單已滿，待核對回報未匯入。','This device has no space for another report.')+'</small>';
      }else if(available&&(fresh||el.dataset.inbox==='panel')){
        const r=rows[0],multi=rows.length>1;
        const state=fresh?tr('待核對回報','Review pending'):tr('已收錄或有較新回報','Saved or superseded');
        html='<div class="receipt">'+icon('lock',18)+'<div><strong>'+state+' · '+(multi?rows.length+tr(' 份',' reports'):h(TEAM[r.team].name))+'</strong>'+
          '<small>'+(multi?'':h(r.project||tr('用量','Usage'))+' · ')+this.when(rows.map(x=>x.at).sort().at(-1))+' HKT · '+tr('單次紀錄','Snapshot')+'</small></div>'+
          btn('inbox',fresh?tr('核對回報','Review report'):tr('查看紀錄','View report'),'right',fresh?'primary':'quiet')+'</div>';
      }else if(!this.warning&&el.dataset.inbox==='panel'&&(this.readingInbox||this.inboxError)){
        html=this.readingInbox?'<small>'+tr('正在讀取加密回報…','Checking encrypted report…')+'</small>':
          '<div class="actions"><small>'+tr('暫時未能讀取加密回報，已保留本機紀錄。','Report unavailable. Local records are unchanged.')+'</small>'+btn('readInbox',tr('重試','Try again'),'reset','quiet')+'</div>';
      }
      el.innerHTML=html;el.hidden=!html;
    }
  }
  starter(){
    const tr=this.tr,slot=this.$('starter'),s=this.data;
    slot.hidden=this.warning||s.rosters.length>0||s.activity?.length>0;
    slot.innerHTML=slot.hidden?'':'<div>'+icon('info',18)+'<p>'+tr('配對一次，之後每分鐘自動讀取已連接嘅來源。','Pair once to check connected sources automatically every minute.')+'</p></div>'+btn('data',tr('回報與連接','Reports & data'),'data','quiet');
  }
  renderLabels(){
    this.$('labels').innerHTML=TEAMS.map(t=>'<button type="button" data-room="'+t.id+'" data-do="details" data-id="'+t.id+'" style="--tone:'+t.tint+'"></button>').join('') +Object.keys(MACHINES).map(id=>'<button type="button" class="bayTag" data-room="'+id+'" data-do="station" data-id="'+id+'"></button>').join('')+'<span data-room="lounge"></span>';
  }
  stationPanel(device){
    const tr=this.tr,pc=codexDevices(this.data,this.filter).find(x=>x.device===device);
    if(!pc)return;
    const history=pc.data.map(row=>'<section class="panel"><strong>'+h(row.project)+'</strong><p>'+(row.current?'':tr('當時 ','Previously '))+h(this.workLabel(row.activity))+' · '+this.activitySource(row.activity.kind)+'</p><small>'+h(this.lastUpdated(row.at))+' HKT'+'</small></section>').join('');
    const people=pc.members.map(w=>'<li class="person"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.project)+' · '+h(w.role)+'</small></div>'+this.badge(w.state)+'</li>').join('');
    const when=pc.at?this.lastUpdated(pc.at)+' HKT':tr('等待首次回報','Awaiting first report');
    this.modal('Codex · '+pc.title,'<div class="row">'+(pc.state==='old'?'':this.badge(pc.state,pc.at))+'<small>'+h(when)+'</small></div>'+
     '<h3>'+tr('本機工作紀錄','Local observations')+'</h3>'+(history+pc.history.filter(r=>!pc.data.some(d=>d.project===r.project&&d.at===r.at)).map(r=>'<section class="panel"><div class="row"><strong>'+h(r.project)+'</strong>'+(rosterFresh(r)?this.badge(r.lead,true):'')+'</div><small>'+h(this.lastUpdated(r.at))+' HKT · '+this.source(r.source)+'</small></section>').join('')||'<p class="hint">'+tr('暫未有呢部機嘅工作回報。','No observations for this device yet.')+'</p>')+
     '<h3>'+tr('已核實子代理','Reported subagents')+' · '+(pc.count??'—')+'</h3>'+
     (people?'<ul class="people">'+people+'</ul>':'<p class="hint">'+(pc.count===0?tr('所報範圍內有 0 個子代理。','Zero agents in the reported scope.'):tr('未有最新名單，唔會當作零人。','No current roster. Headcount is unknown.'))+'</p>')+
     '<div class="actions">'+btn('details',tr('查看全組','View team'),'users','quiet','openai')+'</div>',{kind:'station',id:device});
  }
  lastUpdated(at,seconds=false){
    if(!at)return this.tr('未有更新紀錄','No updates yet');
    return this.pick(STATUS.old)+' '+this.when(at)+(seconds?timeHK(at).slice(-3):'');
  }
  shortTime(at){
    if(!at)return '';
    const stamp=withHK(at);
    return (stamp.slice(0,10)===withHK(now()).slice(0,10)?'':stamp.slice(5,10).replace('-','/')+' ')+stamp.slice(11,16);
  }
  stations(list){
    const tr=this.tr;
    const cards=list.map(pc=>{
      if(!pc.at)return '<button type="button" class="station" data-do="station" data-status="unknown" data-id="'+pc.device+'"><span><b>'+pc.title+'</b></span><small>'+tr('未有更新紀錄','No updates yet')+'</small></button>';
      const shortDate=this.shortTime(pc.at);
      if(pc.state==='old')return '<button type="button" class="station" data-do="station" data-status="old" data-id="'+pc.device+'" aria-label="'+pc.title+' · '+h(this.lastUpdated(pc.at))+'"><span><b>'+pc.title+'</b><small>'+this.pick(STATUS.old)+'</small></span><small>'+h(shortDate)+'</small></button>';
      const amount=pc.count===null?'—':pc.count+(pc.count&&pc.partial?'+':'');
      const state=pc.state==='work'&&pc.running?pc.running+(pc.incomplete?'+':'')+tr(' 項工作中',' running'):this.statusText(pc.state,pc.at);
      return '<button type="button" class="station" data-do="station" data-status="'+pc.state+'" data-id="'+pc.device+'"><span><b>'+pc.title+'</b><small>'+h(state)+'</small></span><small>'+tr('子代理 ','Agents ')+amount+' · '+h(shortDate)+'</small></button>';
    }).join('');
    const area=this.$('codexStations');
    const html='<div class="stationIntro"><strong>Codex</strong><small>'+tr('三部電腦 · 更新時間','Three devices · Updates')+'</small></div>'+cards;
    if(html!==this.stationHTML){area.innerHTML=html;this.stationHTML=html;}
  }
  bar(){
    const tr=this.tr;
    this.$('quickUsage').innerHTML=this.usageButton();
    this.$('bar').innerHTML='<div class="heading"><h1>'+tr('AI 團隊辦公室','AI team office')+'</h1><div class="actions headtools">'+
      '<select id="projectFilter" aria-label="'+tr('按項目篩選','Filter by project')+'">'+opt('',tr('全部項目','All projects'),!this.filter)+this.names.map(n=>opt(n,n,n===this.filter)).join('')+'</select>'+
      btn('data',tr('回報與連接','Reports & data'),'data','quiet')+'</div>'+
      '<button id="updateAll" class="primary" type="button" data-do="refreshAll">'+icon('refresh',19)+'<span></span></button></div>';
    this.paintCheck();
  }
  paintCheck(){
    if(this.closed)return;
    const tr=this.tr,box=this.$('checked'),button=this.$('updateAll'),record=this.lastCheck;
    if(!button)return;
    button.disabled=!!(this.refreshing||this.warning);
    button.setAttribute('aria-busy',String(!!this.refreshing));
    button.querySelector('span').textContent=this.refreshing?tr('更新中…','Checking…'):tr('更新全部','Refresh all');
    if(this.dialog.open&&this.activeView?.kind==='usage')this.usagePanel();
    const checked=record?this.shortTime(record.checked):'';
    let message='';
    if(this.refreshing&&(!this.automatic||!record))message=tr('正在檢查各組用量同工作狀態…','Checking team usage and activity…');
    else if(record){
      const current=coverage(this.state);
      const n=current.filter(x=>x.known).length,q=current.filter(x=>x.used).length;
      const failed=record.sources.filter(r=>r.error||r.issues?.length).length;
      const fresh=new Set([...record.work,...record.quota]).size;
      const prefix=failed===record.sources.length&&!record.sources.some(s=>s.received)?tr('未能更新','Update failed'):
        failed?tr('部分來源未能更新','Some sources unavailable'):
        fresh?fresh+tr(' 組有新資料',fresh===1?' team updated':' teams updated'):
        record.updates.length?tr('已讀取上次紀錄','Last readings shown'):tr('未有新回報','No newer reports');
      const activity=record.automatic?tr('自動檢查 ','Auto-checked '):tr('已檢查 ','Checked ');
      const possible=current.filter(row=>row.id!=='dot').length;
      const totals=tr('狀態 '+n+'/'+current.length+' 組 · 用量 '+q+'/'+possible+' 組','Status '+n+'/'+current.length+' · Usage '+q+'/'+possible);
      const info=failed||!record.automatic?prefix:totals;
      message=activity+checked+' · '+info;
    }
    const html=message?'<small>'+h(message)+'</small>'+(this.refreshing&&!record?'':btn('results',tr('詳情','Details'),'right','link')):'';
    if(this.checkHtml!==html){
      const focused=box.contains(this.root.activeElement);
      box.innerHTML=html;box.hidden=!html;this.checkHtml=html;
      if(focused)box.querySelector('button')?.focus({preventScroll:true});
    }
  }
  async selectedRows(entry){
    const file=await entry.handle.getFile();
    if(file.size>MAX_REPORT_BYTES)throw Error('size');
    const raw=await file.text();
    const rows=observations(raw.trim().startsWith('RS1.')?await this.vault.receive(raw.trim()):parseReport(raw));
    if(!rows.length||entry.teams&&rows.some(r=>!entry.teams.includes(r.team)))throw Error('format');
    return {rows};
  }
  async selectReports(){
    const tr=this.tr;
    try{
      const handles=await window.showOpenFilePicker({multiple:true,types:[{description:'Studio',accept:{'application/json':['.json'],'text/plain':['.txt']}}]});
      if(!handles.length||this.closed)return;
      if(handles.length>12){this.toast(tr('一次最多連接 12 份回報。','Select up to 12 reports.'));return;}
      const selected=await Promise.all(handles.map(async handle=>{
        const {rows}=await this.selectedRows({handle});
        return {handle,teams:[...new Set(rows.map(r=>r.team))]};
      }));
      if(this.closed||!this.dialog.open||this.refreshing)return;
      this.selected=selected;this.lastCheck=null;this.dialog.close();await this.updateAll(null,true);
    }catch(e){
      if(e.name!=='AbortError')this.toast(tr('請選擇有效嘅 Studio 用量或狀態回報。原有連接已保留。','Choose valid Studio usage or activity reports. Existing connections are unchanged.'));
    }
  }
  async updateAll(newLink=null,automatic=false){
    if(this.closed||this.warning||this.refreshing||this.saving||this.following)return;
    if(this.readerTab?.closed){this.readerTab=null;this.tabReady=false;}
    const tr=this.tr,epoch=this.connectionEpoch;
    const wasFocused=this.root.activeElement===this.$('updateAll');
    this.lastAttempt=Date.now();this.scheduleRead();this.automatic=automatic;this.refreshing=true;this.inboxEpoch++;this.readingInbox=false;this.paintCheck();
    const pair=this.root.querySelector('[data-do="pair"]');
    if(pair&&newLink)pair.disabled=true;
    let linked=false;
    try{
      const sources=[{name:'inbox',ms:6500,read:s=>this.getInbox(s)}];
      if(this.tabReady&&!newLink)sources.push({name:'reader',ms:11000,read:s=>readTab(this.readerTab,s)});
      else if(this.paired||newLink)sources.push({name:'reader',ms:newLink?35000:11000,read:async s=>{
        const token=newLink||await this.vault.getLink().catch(()=>null);
        return queryReader(token,s);
      }});
      if(this.watching){
        const handle=this.watching;
        sources.push({name:'watch',read:async()=>{
          const file=await handle.getFile();
          if(file.size>MAX_REPORT_BYTES)throw Error('size');
          return {rows:this.localRows(parseReport(await file.text()))};
        }});
      }
      this.selected.forEach((entry,i)=>sources.push({name:'file'+(i+1),read:()=>this.selectedRows(entry)}));
      const results=await readSources(sources,this.signal);
      if(this.closed||this.signal.aborted||epoch!==this.connectionEpoch||this.warning)return;
      if(automatic&&(document.hidden||!this.root.host.getClientRects().length))return;
      const inbox=results.find(x=>x.name==='inbox'),local=results.find(x=>x.name==='reader');
      this.inboxError=!!inbox.error;
      if(!inbox.error)this.incoming=inbox.rows.length?inbox.rows:null;
      if(newLink&&local&&!local.error){
        await this.vault.setLink(newLink);
        this.paired=true;this.tabReady=false;this.readerTab=null;linked=true;
      }
      if(this.closed||this.warning||this.following)return;
      const {next,changed,result}=mergeReadings(this.state,results);
      if(changed)await this.save(next);
      if(this.closed)return;
      this.lastCheck={...result,automatic,attempt:this.lastAttempt};
      if(linked&&this.dialog.open&&this.activeView?.kind==='connect')this.dialog.close();
      if(newLink&&!linked){
        this.toast(local?.error==='link'?tr('配對檔唔吻合。請用這部電腦嘅 Studio-Link.json。','The pairing file does not match this computer.'):
          tr('未能直接配對，請檢查本機權限或揀「開啟本機分頁」。','Check local access or choose Open reader tab.'));
      }
      // Preserve the current project and scroll position when the set of options changes.
      const select=this.$('projectFilter');
      if(changed&&select){
        select.innerHTML=opt('',tr('全部項目','All projects'),!this.filter)+this.names.map(n=>opt(n,n,n===this.filter)).join('');
      }
      this.refresh();this.starter();this.paintInbox();
    }finally{
      this.refreshing=false;this.automatic=false;
      if(!this.closed){
        this.paintCheck();
        if(pair)pair.disabled=false;
        if(wasFocused&&!this.dialog.open&&!this.root.activeElement)this.$('updateAll')?.focus({preventScroll:true});
      }
    }
  }
  usageButton(){
    return '<button type="button" class="usageButton" data-do="usage" aria-haspopup="dialog">'+icon('refresh',17)+this.tr('更新用量','Refresh usage')+'</button>';
  }
  usagePanel(){
    const tr=this.tr,busy=!!this.refreshing;
    const check=!busy&&!this.warning&&this.lastCheck?.attempt===this.lastAttempt?this.lastCheck:null;
    const data=usageReadings(this.data,check);
    const fresh=new Set(data.filter(r=>r.updated).map(r=>r.id)).size;
    const failed=check?.sources.some(s=>s.error||s.issues?.some(x=>['codex','cursorUsage','muse','grok','build','files','openai'].includes(x)));
    const result=fresh?tr(fresh+' 組有新讀數',fresh+' updated'):tr('未有新讀數','No new readings');
    const heading=busy?tr('正在讀取用量…','Checking usage…'):
      !check?tr('暫時未能更新','Could not refresh'):
      tr('已檢查 ','Checked ')+timeHK(check.checked)+' · '+result;
    const label=w=>w.window||(w.minutes===10080?tr('每週','Weekly'):w.minutes&&w.minutes%60===0?w.minutes/60+tr(' 小時',' hr'):w.minutes?w.minutes+tr(' 分鐘',' min'):'');
    const rows=data.map(({id,key,at,windows,updated})=>{
      const t=TEAM[id],title=key==='buildBot'?'Grok Bot':key==='build'?this.quotaLabel(id,windows[0]):id==='openai'?'Codex':t.name;
      const reportOnly=key==='buildBot'||id==='muse'||id==='grok';
      const source=reportOnly&&at?'<small class="usageSource">'+(updated?tr('新回報','New report'):tr('上次回報','Last report'))+'</small>':'';
      const numbers=windows.map(w=>{
        const current=updated&&!w.expired&&!w.stale;
        const used=(current?tr('已用 ','Used '):tr('上次已用 ','Last used '))+round(w.usedPct)+'%';
        const left=w.expired?tr('等候新週期讀數','Awaiting next reading'):(current?tr('餘 ','Left '):tr('當時餘 ','Then left '))+w.left+'%';
        return '<div class="usageWindow"><div><b>'+h([label(w),used].filter(Boolean).join(' · '))+'</b><span>'+h(left)+'</span></div>'+
          this.meter({...w,stale:!current})+
          (w.reset&&!w.expired?'<small>'+tr('重設 ','Reset ')+h(this.when(w.reset))+'</small>':'')+'</div>';
      }).join('');
      const stamp=at?'<time datetime="'+h(at)+'">'+this.lastUpdated(at,true)+'</time>':'';
      const pending=busy?tr('讀取中…','Checking…'):reportOnly?tr('未收到用量回報','No usage report yet'):tr('未有用量資料','No usage data');
      return '<section class="usageTeam" style="--tone:'+t.tint+'"><header><span><strong>'+h(title)+'</strong>'+source+'</span>'+stamp+'</header>'+
        (numbers||'<small>'+pending+'</small>')+'</section>';
    }).join('');
    const guidance=!busy&&!fresh&&!this.tabReady&&!this.paired&&!this.selected.length&&!this.watching?tr('未連接本機讀取器。可喺「回報與連接」配對。','Pair a reader in Reports & data for local usage.'):'';
    this.modal(tr('各組用量','Team usage'),
      '<div class="usageLead" role="status" aria-atomic="true"><strong>'+h(heading)+'</strong><small>'+tr('香港時間','HKT')+'</small></div>'+
      '<div class="usageList" aria-busy="'+busy+'">'+rows+
      '<section class="usageTeam"><header><strong>ChatGPT Dot</strong><small>'+tr('按執行端計算','Counted by the runner')+'</small></header></section></div>'+
      '<details class="usageHelp"'+(this.$('content').querySelector('.usageHelp')?.open?' open':'')+'><summary>'+tr('Grok、Grok Bot 同 Muse 嘅用量來源','Usage sources for Grok, Grok Bot and Muse')+'</summary>'+
      '<p><b>Grok</b>　'+tr('帳戶 → 用量。只顯示 Grok 本身嘅回報。','Account → Usage. Only readings reported for Grok appear here.')+'</p>'+
      '<p><b>Grok Bot</b>　'+tr('設定','Settings')+' → Usage &amp; billing → Usage limits</p>'+
      '<p><b>Meta Muse</b>　'+tr('選單 → 設定 → 用量','Menu → Settings → Usage')+'</p>'+
      '<p>'+tr('工作室每次都會重讀已連接嘅回報。上次更新按來源時間顯示。Cursor 帳戶用量另計。','Studio checks linked reports and keeps their observation times. Cursor account usage is separate.')+'</p>'+
      '<p>'+tr('共用嘅 Codex 配額只計一次。其他 ChatGPT 功能可能另有限額。','Shared Codex usage is counted once. Other ChatGPT features may have separate limits.')+'</p></details>'+
      (failed||guidance?'<p class="hint">'+(failed?tr('部分來源未能讀取。','Some sources could not be read. '):'')+guidance+'</p>':'')+
      '<div class="actions usageActions">'+btn('data',tr('回報與連接','Reports & data'),'data','quiet')+
      '<button type="button" class="primary" data-do="usage" aria-busy="'+busy+'"'+(busy?' disabled':'')+'>'+icon('refresh',17)+(busy?tr('更新中…','Checking…'):tr('再次更新','Refresh again'))+'</button></div>',{kind:'usage'});
  }
  resultsPanel(){
    const tr=this.tr,check=this.lastCheck;
    if(!check)return this.dataPanel();
    const errors={link:tr('請重新配對','Pair again'),clock:tr('請核對裝置時間','Check device clock'),timeout:tr('超時','Timed out'),
      format:tr('回報格式無效','Invalid report'),capacity:tr('容量不足','Storage full'),size:tr('檔案過大','Too large'),retired:tr('無適用回報','No applicable data')};
    const sourceTitle=item=>item.name==='inbox'?tr('加密回報','Encrypted feed'):item.name==='reader'?tr('本機讀取器','Local reader')+(item.device?' · '+item.device:''):
      item.name==='watch'?tr('本機檔案','Watched file'):tr('已選檔案 ','Selected file ')+item.name.slice(4);
    const feeds=check.sources.map(item=>{
      const issue=x=>({codex:'Codex',cursor:'Cursor Cloud',cursorUsage:tr('Cursor 用量','Cursor usage'),files:tr('回報檔','Report file')})[x]||TEAM[x]?.short||x;
      const text=item.error?(errors[item.error]||tr('未能連接','Unavailable')):!item.received?tr('未有資料','No data'):!item.changed?tr('未有新回報','No newer reports'):!item.current?tr('上次紀錄','Previous reading'):tr('已讀取','Updated');
      const peerHint={
        linked:tr('已連接','Connected'),new:tr('等候首次連接','Not connected yet'),
        waiting:tr('等候回覆','Waiting for response'),old:tr('未有新資料','No new data'),
        offline:tr('未能同步','Sync unavailable'),error:tr('請核對配對','Check pairing')
      };
      const machines=(item.peers||[]).map(p=>{
        const last=p.state==='old'&&codexDevices(this.state,'').find(x=>x.title===p.device)?.at;
        return '<div class="sourceRow"><span>OneDrive · '+h(p.device)+'</span><small>'+h(last?this.lastUpdated(last):peerHint[p.state])+'</small></div>';
      }).join('');
      return '<div class="sourceRow"><span>'+h(sourceTitle(item))+'</span><small>'+h(text)+(item.issues?.length?' · '+tr('未讀取 ','Missing ')+h(item.issues.map(issue).join('、')):'')+'</small></div>'+machines;
    }).join('');
    const coverageNow=coverage(this.state);
    const count=coverageNow.filter(x=>x.known).length,quotas=coverageNow.filter(x=>x.used).length;
    const rows=coverageNow.map(item=>{
      const {id,at,status,quota:q}=item;
      const qty=(q&&this.quotaLabel(id,q)?this.quotaLabel(id,q)+' · ':'')+this.balance(id)+(q?' · '+this.shortTime(q.at):'');
      return '<button type="button" class="resultRow" data-do="details" data-id="'+id+'"><strong>'+TEAM[id].name+'</strong>'+(status==='old'?this.badge('old'):this.badge(status,at))+
        '<small>'+h(qty)+'</small><small>'+(at?h(this.shortTime(at)):tr('未收到狀態','No activity data'))+'</small></button>';
    }).join('');
    const headline=tr('已確認 '+count+' 組狀態 · '+quotas+' 組有用量資料','Activity confirmed for '+count+' · Usage for '+quotas);
    this.modal(tr('更新詳情','Refresh details'),'<strong>'+h(headline)+'</strong><p class="hint">'+tr('檢查時間 ','Checked ')+this.when(check.checked)+' HKT · '+tr('全部項目','All projects')+'<br>'+tr('開住辦公室時每分鐘自動檢查，離開或登出就會暫停。','Automatic checks run every minute while this office is visible and signed in.')+'</p><div class="resultList">'+rows+'</div>'+
      '<p class="hint">'+tr('每組左邊係用量同讀取時間，右邊係工作狀態同回報時間。Dot 交畀其他工具執行嘅用量跟執行端計。','Usage and activity each show their own observation time. Delegated Dot usage belongs to its runner.')+'</p>'+
      '<h3>'+tr('資料來源','Sources')+'</h3><div>'+feeds+(!this.paired&&!this.tabReady&&!check.sources.some(s=>s.name==='reader')?'<div class="sourceRow"><span>'+tr('本機讀取器','Local reader')+'</span><small>'+tr('未配對','Not paired')+'</small></div>':'')+'</div>'+
      '<p class="hint">'+tr('未收到新回報會保留上次紀錄。電腦狀態有效 3 分鐘，用量 30 分鐘後標為上次讀數。','Prior readings are retained. Device activity ages out after 3 minutes, usage after 30 minutes.')+'</p>'+
      '<div class="actions">'+btn('data',tr('回報與連接','Reports & data'),'data','quiet')+btn('close',tr('完成','Done'),'check','primary')+'</div>',{kind:'results'});
  }

  metrics(){
    const tr=this.tr,rows=this.rows,known=rows.filter(r=>r.known),count=known.reduce((s,r)=>s+r.count,0);
    this.activityBar(rows);this.stations(rows[0].stations);
    const busy=rows.filter(r=>r.status==='work').length;
    this.$('metrics').innerHTML='<div class="tally">'+icon('users',16)+(busy?'<b>'+busy+'</b> '+tr('組工作中','working'):'<b>'+rows.length+'</b> '+tr('組長','leads'))+' <i></i> <b>'+(known.length&&!(count===0&&known.some(r=>r.partial))?count+(known.some(r=>r.partial)?'+':''):'—')+'</b> '+tr('子代理','subagents')+'</div><span class="coverage">'+tr('助手名單 ','Rosters ')+known.length+' / '+rows.length+'</span>';
    for(const el of this.$('labels').children){
      const id=el.dataset.room,r=rows.find(a=>a.id===id);
      if(!r&&has(MACHINES,id)){
        const pc=rows[0].stations.find(s=>s.device===id);
        el.dataset.status=pc.state;el.innerHTML='<i></i>'+pc.title+' <b>'+(pc.count??'—')+'</b>';
        el.title='Codex · '+pc.title+' · '+this.statusText(pc.state,pc.at)+' · '+tr('子代理 ','Subagents ')+(pc.count??'—');el.setAttribute('aria-label',el.title);
        continue;
      }
      if(!r){el.textContent=tr('休息室','Lounge');continue;}
      const total=r.count===null||(r.count===0&&r.partial)?'—':r.count+(r.partial?'+':'');
      el.dataset.status=r.status;
      el.innerHTML='<i></i>'+TEAM[id].short+' <b>'+total+'</b>';
      el.title=TEAM[id].name+' · '+this.statusText(r.status,r.at)+' · '+tr('子代理 ','Subagents ')+total;
      el.setAttribute('aria-label',tr('查看 ','View ')+el.title);
    }
    if(this.noGL)this.fallback();
  }
  async loadStage(){
    try{
      const {Floor}=await import('./stage.js?v=29grok1');
      if(this.closed)return;
      this.stage=new Floor(this.$('viewport'),(id,w,device)=>{if(device&&!w)this.stationPanel(device);else this.details(id,w);});
      this.sync(true);this.$('scene').dataset.ready='3d';
      this.$('viewport').querySelector('canvas').addEventListener('webglcontextlost',()=>{if(!this.closed){this.noGL=true;this.stage?.destroy();this.stage=null;this.$('scene').dataset.ready='flat';this.fallback();this.controls();}},{once:true,signal:this.signal});
    }catch{
      if(!this.closed){this.stage?.destroy();this.stage=null;this.noGL=true;this.$('scene').dataset.ready='flat';this.fallback();}
    }
    if(!this.closed)this.controls();
  }
  sync(instant=false){this.stage?.sync(this.rows,'',this.view.night,instant);}
  fallback(){
    const $=this.$,tr=this.tr;
    $('labels').hidden=true;$('viewport').querySelector('canvas').hidden=true;
    $('fallback').hidden=false;
    $('fallback').innerHTML=this.rows.map(r=>'<button data-do="details" data-id="'+r.id+'">'+portrait(TEAM[r.id])+'<strong>'+TEAM[r.id].short+'</strong><small>'+this.statusText(r.status,r.at)+' · '+(r.count??'—')+' '+tr('助手','agents')+'</small></button>').join('')+'<div class="meeting">'+tr('會議室','Meeting room')+'</div><div class="lounge">'+tr('休息室','Lounge')+'<small>'+tr('平面檢視','Floor plan')+'</small></div>';
  }
  controls(){
    const tr=this.tr,p=this.stage?.paused;
    this.$('controls').innerHTML='<span class="tip">'+(this.noGL?tr('揀房間睇狀態','Select a room for status'):tr('撳房間睇狀態 · 拖動轉向','Select a room for status · Drag to rotate'))+'</span>'+
     (this.noGL?'':'<div class="tools">'+btn('wing','Codex','','wingFocus')+ibtn('pause',p?tr('播放動畫','Play animation'):tr('暫停動畫','Pause animation'),p?'play':'pause')+ibtn('rotate',tr('旋轉視角','Rotate'),'rotate')+ibtn('minus',tr('縮小','Zoom out'),'minus')+ibtn('plus',tr('放大','Zoom in'),'plus')+ibtn('home',tr('重設視角','Reset view'),'reset')+(document.fullscreenEnabled?ibtn('full',document.fullscreenElement?tr('離開全螢幕','Exit full screen'):tr('全螢幕','Full screen'),'expand'):'')+'</div>');
  }

  statusText(status,reported=false){
    if(status==='old'&&typeof reported==='string')return this.lastUpdated(reported);
    return reported&&status==='unknown'?this.tr('狀態待核','Unconfirmed'):this.pick(STATUS[status]);
  }
  workBadge(row){
    const name=row.status==='old'?this.pick(STATUS.old):this.statusText(row.status,row.at);
    const detail=row.status==='work'&&row.runningCount!==null?' · '+row.runningCount+(row.incomplete?'+':'')+this.tr(' 項',''):'';
    return '<span class="state '+row.status+'"><i></i>'+h(name+detail)+'</span>';
  }
  activitySource(kind){
    return this.pick(({manual:['手動回報','Manual'],screen:['畫面紀錄','Screen reading'],reader:['電腦讀取器','Device reader'],session:['工作階段','Session']})[kind]||['未知','Unknown']);
  }
  workLabel(a){
    const tr=this.tr;
    if(a.state==='work'&&a.running!==null)return a.running+(a.partial?'+':'')+tr(' 項工作中',' running');
    if(a.state==='review'&&a.waiting!==null)return a.waiting+tr(' 項待批核',' awaiting review');
    return this.pick(STATUS[a.state]);
  }
  activityLine(row){
    const a=row.activity;
    return [a.channel,a.device,(activityFresh(row)?'':this.tr('當時 ','Previously '))+this.workLabel(a),this.activitySource(a.kind)].filter(Boolean).join(' · ');
  }
  activityBar(rows){
    const tr=this.tr,el=this.$('pulse');
    const work=rows.filter(r=>r.status==='work');
    const current=rows.filter(r=>['work','review','idle'].includes(r.status));
    const review=rows.filter(r=>r.status==='review');
    const recent=rows.filter(r=>r.status==='recent');
    const latest=rows.map(r=>r.at).filter(Boolean).sort().at(-1);
    const heading=work.length?work.map(r=>TEAM[r.id].short).join(' · ')+tr(' 工作中',' working')
      :review.length?review.map(r=>TEAM[r.id].short).join(' · ')+tr(' 待批核',' awaiting review')
      :recent.length?tr('近期有活動，未確認仲有冇工作','Recent activity, work unconfirmed')
      :current.length?tr('暫時未有組別回報工作中','No teams reporting work')
      :latest?tr('未有可確認嘅最新工作狀態','Current activity unconfirmed')
      :tr('未收到工作回報','No activity reports yet');
    const detail=latest?tr('已確認 ','Confirmed ')+current.length+' / '+rows.length+tr(' 組 · 上次更新 ',' teams · Last updated ')+this.when(latest)+' HKT'
      :tr('未回報嘅組別會留喺房門，確認休息先去休息室。','Unreported leads wait at their door until they report a status.');
    const html='<button class="pulseText" data-do="activity">'+icon('screen',20)+'<span><strong>'+h(heading)+'</strong><small>'+h(detail)+'</small></span>'+icon('right',16)+'</button>';
    if(this.lastPulse!==html){el.innerHTML=html;this.lastPulse=html;}
    el.dataset.state=work.length?'work':review.length?'review':'unknown';
  }
  deviceCards(team=''){
    const tr=this.tr,reports=activityRows(this.data,team,this.filter);
    if(!reports.length)return '<p class="hint">'+tr('未有裝置回報。工作狀態未知，唔代表冇工作。','No device reports. Activity is unknown.')+'</p>';
    return reports.map(r=>{
      const a=r.activity;
      const detail=a.state==='recent'?tr('只見到更新時間，未能確認仲有幾多項運行中。','Only a recent update is visible. The number of running tasks is unknown.'):
        a.state==='unknown'?tr('未能確認工作狀態。','Activity could not be verified.'):
        a.partial?tr('只計見到嘅工作，可能仲有其他任務。','Only visible work is counted. Other tasks may exist.'):'';
      return '<section class="panel device"><div class="row"><strong>'+h(a.channel)+' · '+h(a.device)+'</strong>'+(r.current?this.badge(a.state):'')+'</div>'+
        '<p>'+h(r.project)+' · '+(r.current?'':tr('當時 ','Previously '))+h(this.workLabel(a))+(a.running&&a.waiting?' · '+a.waiting+tr(' 項待批核',' awaiting review'):'')+'</p>'+
        '<small>'+h(this.activitySource(a.kind))+' · '+this.lastUpdated(r.at)+' HKT'+(a.seen?' · '+tr('活動 ','Activity ')+this.when(a.seen):'')+'</small>'+
        (detail?'<small>'+detail+'</small>':'')+
        '</section>';
    }).join('');
  }
  activityPanel(){
    const tr=this.tr;
    this.modal(tr('工作狀態','Activity'),
      this.rows.map(row=>'<button type="button" class="statusLine" data-do="details" data-id="'+row.id+'"><span><strong>'+h(TEAM[row.id].name)+'</strong><small>'+h(this.evidenceLabel(row))+'</small></span>'+this.workBadge(row)+icon('right',16)+'</button>').join('')+
      '<p class="hint">'+tr('工作狀態按最近 3 分鐘嘅電腦訊號，或最近 30 分鐘嘅其他紀錄顯示。之後會顯示上次更新時間。','Activity uses the last 3 minutes of device signals or 30 minutes of other observations. After that, you see the last update time.')+'</p>',{kind:'activity'});
  }
  async shareReports(){
    const tr=this.tr,rows=transferRows(this.state,this.filter);
    if(!rows.length){this.toast(tr('未有可轉移嘅回報。','No reports to copy.'));return;}
    if(rows.length>150){this.toast(tr('請先揀一個項目。','Select a project first.'));return;}
    const code=await this.vault.share(rows);
    if(this.closed||!this.dialog.open)return;
    this.textModal(tr('加密回報','Encrypted reports'),code,
     tr('複製以下加密回報，喺另一部裝置登入同一個 Studio，打開「回報與連接」貼上，再核對。呢份係當次紀錄，冇持續連線。','Copy the encrypted snapshot. Sign in to the same Studio on the other device and paste it into Reports & data for review. This is a one-time transfer.'));
  }
  badge(status,reported=false){return '<span class="state '+status+'"><i></i>'+this.statusText(status,reported)+'</span>';}
  meter(q){return '<span class="meter'+(!q||q.expired?' empty':q.stale?' dated':'')+'"><i style="width:'+(q&&!q.expired?round(q.usedPct):0)+'%"></i></span>';}
  balance(id){
    const tr=this.tr,q=usage(this.data,id);
    if(id==='dot')return tr('按執行端','Per runner');
    if(q?.expired)return tr('上次 ','Last ')+round(q.usedPct)+'%';
    if(q)return (q.stale?tr('上次 ','Last '):tr('已用 ','Used '))+round(q.usedPct)+'%';
    return tr('未讀取','No data');
  }
  evidenceLabel(r){
    if(r.status==='old'&&r.at)return this.when(r.at);
    const records=[...r.devices,...r.all].sort((a,b)=>b.at.localeCompare(a.at));
    const match=records.find(row=>row.activity?row.current&&row.activity.state===r.status:
      rosterFresh(row)&&(row.lead===r.status||row.workers?.some(w=>w.state===r.status)));
    const source=match||records[0];
    if(!source)return this.tr('等候首次回報','Awaiting first report');
    if(r.id==='build'&&source.activity?.device==='Cursor Cloud'&&source.activity?.state==='idle'&&source.current)return this.tr('雲端無執行，其他入口待核','Cloud idle · Other sources unknown');
    const device=source.activity?.device||source.rosterDevice||'';
    if(r.id==='openai'&&source.activity?.deviceWide){
      const names=r.stations.filter(x=>x.state===r.status).map(x=>x.title);
      return [this.shortTime(source.at),'Codex',names.join(' / ')||device].join(' · ');
    }
    return [this.shortTime(source.at),device,source.project===TEAM[r.id]?.name?'':source.project].filter(Boolean).join(' · ');
  }
  side(){
    const tr=this.tr,el=this.$('side');
    const heading='<div class="sidehead"><h2>'+tr('各組狀態','Team status')+'</h2>'+this.usageButton()+'<span class="legend">'+tr('子代理 · 用量','Agents · Usage')+'</span></div>';
    if(this.lastHeading!==heading){
      el.innerHTML=heading+'<div class="teamrows"></div>';
      this.lastHeading=heading;this.lastSide=null;
    }
    const html=this.rows.map(r=>{
      const t=TEAM[r.id],q=usage(this.data,t.id),total=r.count===null||(r.count===0&&r.partial)?'—':r.count+(r.partial?'+':'');
      const info=h(this.evidenceLabel(r));
      return '<button type="button" class="team" style="--tone:'+t.tint+'" data-do="details" data-id="'+t.id+'">'+portrait(t)+'<span class="teamtext"><strong>'+t.name+'</strong><span class="line">'+this.workBadge(r)+this.meter(q)+'</span><small title="'+info+'">'+info+'</small></span><span class="nums" title="'+(q?h(this.source(q.source)+' · '+this.lastUpdated(q.at,true)+' HKT'):h(this.poolLabel(t.id)))+'"><b>'+icon('users',15)+total+'</b><small>'+this.balance(t.id)+'</small>'+(q?'<small class="quotaStamp">'+(this.quotaLabel(t.id,q)?this.quotaLabel(t.id,q)+' · ':'')+h(this.shortTime(q.at))+'</small>':'')+'</span></button>';
    }).join('');
    if(this.lastSide!==html){
      const focused=el.contains(this.root.activeElement)?this.root.activeElement?.dataset.id:null;
      el.querySelector('.teamrows').innerHTML=html;this.lastSide=html;
      if(focused&&has(TEAM,focused))el.querySelector('[data-id="'+focused+'"]')?.focus({preventScroll:true});
    }
  }
  foot(){
    const tr=this.tr;
    this.$('foot').innerHTML='<span>'+icon('lock',14)+tr('只在此瀏覽器加密儲存 · 香港時間','Encrypted in this browser · Hong Kong time')+'</span><div class="actions">'+btn('activity',tr('狀態說明','About status'),'info','link')+btn('logout',tr('登出','Sign out'),'exit','link')+'</div>';
  }
  source(value){return this.pick(({manual:['手動','Manual'],file:['檔案回報','File'],device:['讀取器或已連接檔案','Reader or paired file'],sample:['示範','Demo']})[value]||['未知','Unknown']);}
  quotaLabel(id,q){
    if(id==='openai')return 'Codex';
    if(id!=='build'||!q)return '';
    if(q.quotaSource==='grok-bot')return 'Grok Bot';
    if(q.quotaSource==='cursor'||q.window==='Cursor · included')return 'Cursor';
    return this.tr('組別紀錄','Team report');
  }
  poolLabel(id){
    const tr=this.tr;
    if(id==='openai')return tr('Codex 用量按回報顯示，其他 ChatGPT 功能可能另有限額。','Codex usage as reported. Other ChatGPT features may have separate limits.');
    if(id==='dot')return tr('轉交工作跟執行端計算，不重複扣數。','Delegated work is counted at its destination.');
    if(id==='grok')return tr('只顯示 Grok 帳戶嘅用量回報。Grok Bot 嘅讀數會分開顯示，兩邊唔會加埋。','Grok account reports only. Grok Bot readings appear separately and are never added together.');
    if(id==='muse')return tr('按最近一份用量回報顯示。即時數字見 Muse 選單 → 設定 → 用量。','Latest report. For live readings, open Muse → Menu → Settings → Usage.');
    return tr('Grok Bot 週額見設定 → Usage & billing → Usage limits。Cursor 帳戶用量獨立顯示。','Check Grok Bot → Settings → Usage & billing → Usage limits. Cursor account readings are shown separately.');
  }
  quotaDetail(id){
    const tr=this.tr,q=usage(this.data,id),plan=this.data.plans[id];
    const one=window=>'<div class="usage"><div class="row"><b>'+(window.expired?tr('等候新週期讀數','Awaiting next reading'):(window.stale?tr('上次已用 ','Last used '):tr('已用 ','Used '))+round(window.usedPct)+'%')+'</b><span>'+
      (window.window?h(window.window):window.minutes===10080?tr('每週','Weekly'):window.minutes?window.minutes+tr(' 分鐘',' min'):'')+'</span></div>'+this.meter(window)+
      '<small>'+(window.expired?tr('上次已用 ','Last used ')+round(window.usedPct):(window.stale?tr('當時餘 ','Then left '):tr('餘 ','Left '))+window.left)+'%'+(window.limit?' · '+window.used+' / '+window.limit+' '+h(window.unit):'')+
      (window.reset?' · '+tr('重設 ','Reset ')+resetDate(window.reset,this.en)+' HKT':' · '+tr('未有重設時間','Reset unknown'))+'</small></div>';
    return (plan?'<div class="plan">'+h(plan.name)+'</div>':'')+
      '<p class="hint">'+this.poolLabel(id)+'</p>'+
      (q?one(q)+(q.secondary?one(q.secondary):'')+'<small>'+this.source(q.source)+' · '+h(this.quotaLabel(id,q)||TEAM[q.from].short)+' · '+this.lastUpdated(q.at,true)+' HKT</small>':
       id!=='dot'?'<p class="hint">'+tr('未讀取用量','No usage report')+'</p>':'');
  }
  modal(title,html,view=null){
    const $=this.$,old=this.activeView;
    const refresh=this.dialog.open&&view&&old&&view.kind===old.kind&&view.id===old.id&&view.worker===old.worker;
    const markup='<div class="modalhead"><h2 id="modalTitle">'+h(title)+'</h2>'+ibtn('close',this.tr('關閉','Close'),'close')+'</div><div class="modalbody">'+html+'</div>';
    if(refresh&&markup===this.lastMarkup)return;
    const top=refresh?this.dialog.scrollTop:0;
    const active=refresh?Array.from($('content').querySelectorAll('button')).indexOf(this.root.activeElement):0;
    this.activeView=view;this.lastMarkup=markup;
    $('alert').hidden=true;$('content').innerHTML=markup;
    if(!this.dialog.open)this.dialog.showModal();
    this.dialog.scrollTop=top;
    $('content').querySelectorAll('button')[Math.max(0,active)]?.focus({preventScroll:true});
  }
  details(id,worker=''){
    const tr=this.tr,t=TEAM[id],r=summary(this.data,id,this.filter),skills=this.data.skills[id];
    const roster=r.all.map(row=>{
      const stale=!rosterFresh(row);
      const list=(row.workers||[]).map(w=>'<li class="person '+(w.id===worker?'emphasis':'')+'"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.role)+'</small></div>'+(stale?'':this.badge(w.state))+'</li>').join('');
      const number=row.workers?.length;
      return '<section class="panel"><div class="row"><strong>'+h(row.project)+'</strong>'+(stale?'':this.badge(row.lead,true))+'</div><small>'+this.lastUpdated(row.at)+' HKT · '+this.source(row.source)+(row.rosterDevice?' · '+h(row.rosterDevice):'')+(row.scope?' · '+h(row.scope):'')+'</small>'+
        '<p>'+tr('子代理 ','Subagents ')+(number??tr('未回報','unknown'))+(row.slots?tr(' · 此工作階段共 ',' · Session capacity ')+row.slots+tr(' 席（連組長）',' including lead'):'')+'</p>'+
        (list?'<ul class="people">'+list+'</ul>':'')+
        (stale?'<small>'+tr('以上係上次記錄嘅人數。','Headcount at the last update.')+'</small>':'')+
        '</section>';
    }).join('');
    this.modal(t.name,'<div class="agentline">'+portrait(t)+'<div><strong>'+this.pick(t.job)+'</strong><small>'+h(this.evidenceLabel(r))+'</small></div>'+this.workBadge(r)+'</div>'+
      '<h3>'+tr('裝置狀態','Device activity')+'</h3>'+this.deviceCards(id)+
      '<h3>'+tr('項目與人手','Projects & people')+'</h3>'+(roster||'<p class="hint">'+tr('未收到子代理名單，未能確定助手人數。','No roster for this selection. The number of assistants is unknown.')+'</p>')+
      (id==='openai'?'<small>'+tr('Codex 每部機顯示最多 8 個在席子代理，完整人數以名單為準。','Up to eight seated agents per Codex device. See the roster for the full count.')+'</small>':r.members.length>3?'<small>'+tr('每房顯示最多三個小助手。完整名單及數字見上方。','Each room displays up to three small avatars. The roster above includes all IDs.')+'</small>':'')+
      '<h3>'+tr('配額','Allowance')+'</h3><section class="panel" style="--tone:'+t.tint+'">'+this.quotaDetail(id)+'</section>'+
      '<h3>'+tr('已回報技能','Reported skills')+'</h3>'+
      (skills?'<small>'+this.source(skills.source)+(skills.scope?' · '+h(skills.scope):'')+' · '+this.when(skills.at)+' HKT · '+skills.names.length+'</small><div class="chips">'+skills.names.map(n=>'<span>'+h(n)+'</span>').join('')+'</div>':'<p class="hint">'+tr('未有技能清單。','No skills reported.')+'</p>'),{kind:'details',id,worker});
  }
  textModal(title,value,hint){
    this.modal(title,'<p>'+h(hint)+'</p><textarea id="copyBox" readonly rows="10" aria-label="'+h(title)+'">'+h(value)+'</textarea><div class="actions">'+btn('copyBox',this.tr('複製文字','Copy text'),'copy','primary')+btn('close',this.tr('完成','Done'),'','quiet')+'</div>');
  }
  connections(){
    const tr=this.tr;
    return '<section class="panel connectPanel"><h3>'+tr('自動更新','Automatic refresh')+'</h3>'+
      '<p>'+tr('進入辦公室同每分鐘自動查加密回報、已選檔案同配對電腦。要即時讀取 Codex，先喺同一部電腦開啟 Studio 讀取器。','The office checks the encrypted feed, linked files and paired computer on open and once a minute while visible. Start the Studio reader on this computer for live Codex usage and activity.')+'</p>'+
      '<div class="sourceRow"><span>'+tr('本機讀取器','Local reader')+'</span><small>'+(this.tabReady?tr('已連接本機分頁','Reader tab linked'):this.paired?tr('已配對','Paired'):tr('未配對','Not paired'))+'</small></div>'+
      '<div class="actions">'+btn('pair',this.paired?tr('重新配對','Pair again'):tr('連接這部電腦','Connect this computer'),'screen','quiet')+
        (this.paired||this.tabReady?btn('unpair',tr('解除配對','Forget reader'),'close','link'):'')+'</div>'+
      '<small>'+tr('第一次揀讀取器產生嘅 Studio-Link.json。配對檔只限這部機使用，請勿轉發。關閉讀取器就會停止即時讀取。','Select the reader’s Studio-Link.json once. Keep this file private. Closing the reader stops live checks.')+'</small>'+
      (this.tabReady?'<small>'+tr('保持本機分頁開啟，辦公室就會每分鐘更新。','Keep the reader tab open for automatic updates.')+'</small>':
       '<div class="actions">'+btn('linkTab',tr('開啟本機分頁','Open reader tab'),'screen','quiet')+'</div><small>'+tr('如果瀏覽器連唔到讀取器，可以喺本機分頁選取配對檔。連接後請保留該分頁。','If a direct connection fails, pair inside a reader tab and leave it open.')+'</small>')+
      (window.showOpenFilePicker?'<div class="sourceRow"><span>'+tr('指定回報','Selected reports')+'</span><small>'+this.selected.length+tr(' 份',' files')+'</small></div>'+
        '<div class="actions">'+btn('selectReports',this.selected.length?tr('重新選擇','Choose again'):tr('連接多份回報','Link report files'),'data','quiet')+
        (this.selected.length?btn('clearSelected',tr('移除連接','Disconnect'),'close','link'):'')+'</div>'+
        '<small>'+tr('可同時揀多部機或多組嘅回報。今次登入會自動讀取，登出或重新載入後要再揀。','Select several device or team reports. They refresh automatically while visible. Select again after a reload or sign-out.')+'</small>':'')+'</section>';
  }
  dataPanel(){
    const tr=this.tr;
    this.modal(tr('回報與連接','Reports & data'),this.connections()+
      '<div data-inbox="panel" aria-live="polite" hidden></div><h3>'+tr('匯入回報','Import report')+'</h3>'+
      '<p class="hint">'+tr('匯入電郵附件或 Studio 檔案，先核對再儲存。各部裝置會保留自己嘅紀錄。','Preview an email attachment or a Studio report before saving. Records are stored in this browser.')+'</p>'+
      '<div class="actions">'+btn('file',tr('匯入回報','Import report'),'upload','quiet')+'</div>'+
      (this.watching?'<section class="panel"><p>'+tr('已連接本機回報。關閉此頁或登出即停止。','Reading the local file until close or sign-out.')+'</p>'+btn('unwatch',tr('停止讀取','Disconnect'),'close','quiet')+'</section>':
        window.showOpenFilePicker?'<section class="panel"><h3>'+tr('電腦上嘅 Codex','Local Codex')+'</h3><p>'+tr('啟動 Mac 或 Windows 讀取器後，揀佢產生的 JSON。此頁在前台時每 20 秒檢查檔案有冇更新。','Start the Mac or Windows reader, then select its JSON. This tab checks for file changes every 20 seconds while visible.')+'</p>'+btn('watch',tr('連接本機檔案','Watch local file'),'data','quiet')+'</section>':'')+
      '<h3>'+tr('跨裝置回報','Move reports')+'</h3><p class="hint">'+tr('用同一個 Studio 帳戶喺另一部裝置貼上加密回報。只合併較新嘅裝置狀態、人手、額度、計劃同技能。','Paste an encrypted report in another browser signed in to the same Studio. Only newer device, roster, quota, plan and skill records merge.')+'</p><div class="actions">'+btn('shareReports',tr('產生加密回報','Prepare encrypted report'),'lock','quiet')+'</div><form data-form="paste"><label>'+tr('貼上加密回報或 JSON','Paste encrypted report or JSON')+'<textarea name="json" rows="3" maxlength="750000" required placeholder=\'{"format":"studio-teams/1","reports":[…]}\'></textarea></label><button type="submit" class="quiet">'+tr('預覽匯入','Preview import')+'</button></form>'+
      '<h3>'+tr('私人備份','Private backup')+'</h3><p class="hint">'+tr('用同一個 Studio 登入先可以還原。在其他裝置匯入時會先問你是否取代本機資料。','Restore with the same Studio access. You will be asked before local data is replaced.')+'</p><div class="actions">'+btn('backup',tr('匯出加密備份','Encrypted backup'),'download','quiet')+btn('restore',tr('還原備份','Restore'),'upload','quiet')+'</div>',{kind:'connect'});
    this.paintInbox();
  }

  preview(rows,handle=null){
    const tr=this.tr;
    const changes=applyReports(this.state,rows,'file').changed;
    const items=rows.map(r=>'<div class="panel"><b>'+TEAM[r.team].name+'</b> <small>'+this.lastUpdated(r.at)+' HKT</small><p>'+[
      r.project&&h(r.project),r.plan&&h(r.plan),r.quota&&tr('已用 ','Used ')+round(r.quota.usedPct)+'%',r.skills&&(r.skillScope?h(r.skillScope)+' ':'')+tr('技能 ','Skills ')+r.skills.length,
      r.activity&&h(this.activityLine(r)),!r.activity&&r.rosterDevice&&h(r.rosterDevice),r.lead&&rosterFresh(r)&&this.statusText(r.lead,true),r.workers&&tr('子代理 ','Subagents ')+r.workers.length,r.check&&h(r.check.benchmark)+' '+r.check.passed+'/'+r.check.total
    ].filter(Boolean).join(' · ')+'</p>'+(r.scope?'<p class="reportScope">'+h(r.scope)+'</p>':'')+'</div>').join('');
    this.pending={rows,handle};
    this.modal(tr('核對回報','Review report'),'<p>'+tr('只更新時間較新的欄位。請確認來源可靠。','Only newer fields will change. Verify the source.')+'</p>'+items+
      (rows===this.incoming?'<p class="hint">'+tr('以上係團隊自行提交嘅單次回報。確認只會更新呢部裝置嘅 Office 紀錄，唔會啟動任務或將數據寫入研究庫。','This snapshot is self-reported by the team. Confirming updates Office on this device only. Tasks and research records stay unchanged.')+'</p>':'')+
      (handle?'<p>'+tr('確認後只會由此檔案更新 Codex 用量、技能、裝置狀態同本機人手。','After confirmation this file can update Codex usage, skills, device activity and local rosters.')+'</p>':'')+
      '<div class="actions">'+(changes||handle?btn('apply',tr('確認匯入','Confirm import')+' · '+changes,'check','primary'):'<span>'+tr('沒有較新資料','No newer data')+'</span>')+btn('close',tr('取消','Cancel'),'','quiet')+'</div>');
  }
  async pickFile(file,backup=false,handle=null){
    if(!file)return;
    if(file.size>(backup?9000000:MAX_REPORT_BYTES))throw Error('size');
    const raw=await file.text(),tr=this.tr;if(this.closed)return;
    if(backup){
      const data=await this.vault.open(raw);
      if(this.closed)return;
      this.backup=data;
      this.modal(tr('取代本機資料？','Replace local data?'),'<p>'+tr('目前辦公室會被備份內容取代。建議先匯出現有資料。','This will replace the current office. Export a backup first.')+'</p><p>'+data.rosters.length+tr(' 份人手回報',' rosters')+'</p><div class="actions">'+btn('applyBackup',tr('確認取代','Replace now'),'check','primary')+btn('close',tr('取消','Cancel'),'','quiet')+'</div>');return;
    }
    const rows=parseReport(raw);
    if(handle){this.localRows(rows);this.handleTime=file.lastModified;}
    this.preview(rows,handle);
  }
  localRows(rows){
    if(rows.some(r=>r.team!=='openai'||r.check||r.plan||(r.activity&&(r.activity.kind!=='reader'||r.activity.channel!=='Codex'))))throw Error('local-only');
    return rows;
  }
  unwatch(){
    this.watching=null;clearInterval(this.watchClock);this.watchClock=0;this.notice();
  }
  async readLive(){
    const handle=this.watching;
    if(!handle||this.closed||this.busy||this.refreshing||(this.dialog.open&&(!this.activeView||this.activeView.kind==='connect'))||document.hidden)return;
    this.busy=true;
    try{
      const file=await handle.getFile();
      if(file.lastModified<=this.handleTime)return;
      if(file.size>MAX_REPORT_BYTES)throw Error('size');
      const rows=this.localRows(parseReport(await file.text()));
      if(handle!==this.watching||this.closed||this.refreshing||this.saving)return;
      const changed=await this.ingest(rows,'device');this.handleTime=file.lastModified;
      if(changed&&!this.closed){this.refresh();this.bar();this.starter();}
    }catch{
      if(!this.closed){this.unwatch();this.metrics();this.toast(this.tr('已暫停本機連接，請重新選擇有效的 Codex 檔案。','Local sync paused. Reselect a valid Codex file.'));}
    }finally{this.busy=false;}
  }
  async download(){
    const text=await this.vault.seal(this.state);
    if(this.closed)return;
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='studio-private-'+now().slice(0,10)+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  async change(el){
    if(el.id==='projectFilter'){this.filter=el.value;this.render(true);return;}
    if(el.id==='pairFile'){
      const file=el.files?.[0];el.value='';
      if(!file)return;
      try{
        if(file.size>256)throw Error('link');
        const token=linkToken(await file.text());
        if(!this.closed)await this.updateAll(token);
      }catch{this.toast(this.tr('請選擇這部電腦讀取器產生嘅 Studio-Link.json。','Select Studio-Link.json from this computer’s reader.'));}
      return;
    }
    if(el.id==='file'){
      const file=el.files?.[0];el.value='';
      if(file)await this.pickFile(file,this.fileMode==='backup');return;
    }
  }
  async submit(form){
    if(form.dataset.form==='paste'){
      const get=n=>String(new FormData(form).get(n)??'').trim();
      const text=get('json');const rows=text.startsWith('RS1.')?await this.vault.receive(text):parseReport(text);
      if(!this.closed&&form.isConnected&&this.dialog.open)this.preview(rows);return;
    }
  }
  async action(action,id){
    const tr=this.tr,$=this.$;
    if(['rotate','pause','home','plus','minus','wing'].includes(action)){this.stage?.control(action);this.controls();return;}
    if(this.refreshing&&['pair','unpair','selectReports','clearSelected','apply','applyBackup','unwatch','watch'].includes(action)){
      this.toast(tr('正在檢查，請稍候。','Refresh in progress.'));return;
    }
    switch(action){
      case 'refreshAll':return this.updateAll();
      case 'usage':{
        // Join any in-flight automatic check. Present the existing readings now,
        // then update this view in place only if the user kept it open.
        const pending=this.updateAll();
        this.usagePanel();
        return pending;
      }
      case 'results':return this.resultsPanel();
      case 'pair':$('pairFile').click();return;
      case 'linkTab':{
        if(this.readerTab&&!this.readerTab.closed){this.readerTab.focus();return;}
        this.readerTab=openReader();this.tabReady=false;
        if(!this.readerTab)this.toast(tr('請允許開啟讀取器分頁。','Allow the reader tab to open.'));
        return;
      }
      case 'unpair':await this.vault.setLink(null);this.tabReady=false;this.readerTab=null;this.paired=false;this.lastCheck=null;this.paintCheck();this.dataPanel();return;
      case 'selectReports':return this.selectReports();
      case 'clearSelected':this.selected=[];this.lastCheck=null;this.paintCheck();this.dataPanel();return;
      case 'full':if(document.fullscreenElement)await document.exitFullscreen();else await $('scene').requestFullscreen();return;
      case 'close':this.dialog.close();return;
      case 'station':this.stationPanel(id);return;
      case 'details':this.details(id);return;
      case 'logout':await this.vault.flush();this.hooks.logout();return;
      case 'activity':this.activityPanel();return;
      case 'shareReports':await this.shareReports();return;
      case 'data':this.dataPanel();return;
      case 'readInbox':await this.readInbox();return;
      case 'inbox':if(!this.closed&&!this.warning&&this.incoming)this.preview(this.incoming);return;
      case 'copyBox':{
        const el=$('copyBox');el.select();
        try{await navigator.clipboard.writeText(el.value);this.toast(tr('已複製加密回報。','Encrypted report copied.'));}
        catch{this.toast(tr('文字已選取，請用複製快捷鍵。','Selected. Use your copy shortcut.'));}return;
      }
      case 'file':case 'restore':
        this.fileMode=action==='restore'?'backup':'report';$('file').click();return;
      case 'watch':{
        try{
          const [handle]=await window.showOpenFilePicker({multiple:false,types:[{description:'Studio JSON',accept:{'application/json':['.json']}}]});
          if(!this.closed)await this.pickFile(await handle.getFile(),false,handle);
        }catch(e){if(e.name!=='AbortError')this.toast(tr('請選擇本機讀取器產生的 Codex JSON。','Choose the Codex JSON produced by the local reader.'));}
        return;
      }
      case 'unwatch':this.unwatch();this.metrics();this.dataPanel();return;
      case 'apply':{
        if(!this.pending)return;
        const {rows,handle}=this.pending;
        const n=await this.ingest(rows,handle?'device':'file');
        if(handle){
          this.unwatch();this.watching=handle;this.watchClock=setInterval(()=>this.readLive(),20000);
        }
        this.dialog.close();this.render();this.toast(tr('已更新 ','Updated ')+n+tr(' 項',' fields'));return;
      }
      case 'backup':return this.download();
      case 'applyBackup':{
        if(!this.backup)return;
        this.unwatch();this.lastCheck=null;this.selected=[];await this.save(this.backup);this.filter='';this.dialog.close();this.render(true);return;
      }
    }
  }
  destroy(){
    this.visibility?.disconnect();clearTimeout(this.readTimer);this.closed=true;this.unwatch();clearInterval(this.clock);clearTimeout(this.toastClock);
    this.stage?.destroy();this.dialog.close();this.root.replaceChildren();
    this.readerTab=null;this.tabReady=false;this.selected=[];this.lastCheck=null;this.incoming=null;this.state=null;this.pending=null;this.backup=null;
  }
}

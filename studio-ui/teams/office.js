import {TEAM,TEAMS,MACHINES,codexDevices,STATUS,MAX_REPORT_BYTES,blank,applyReports,parseReport,projects,summary,usage,activityRows,activityFresh,rosterFresh,transferRows} from './core.js?v=28monitor1';
import {createVault} from './vault.js?v=28team4';
import {esc as h,opt,btn,ibtn,icon,portrait} from './ui.js?v=28team4';

const now=()=>new Date().toISOString();
const round=n=>Number(n.toFixed(2));
const has=(obj,k)=>Object.hasOwn(obj,k);
const fmt=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
const withHK=value=>new Date(new Date(value).getTime()+28800000).toISOString().slice(0,16);
const resetDate=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
export async function mount(el,scoped,view,hooks){
  const root=el.attachShadow({mode:'open'});
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('office.css?v=28monitor1',import.meta.url);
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
    shell.innerHTML='<div id="bar"></div><div id="notice" role="status" hidden></div><div data-inbox="home" aria-live="polite" hidden></div><div id="pulse"></div><div id="codexStations"></div><div class="layout"><div class="scene" id="scene"><div id="metrics"></div><div id="viewport" class="viewport"><canvas aria-hidden="true"></canvas><div id="labels"></div><div id="fallback" hidden></div></div><div id="controls"></div></div><aside id="side"></aside></div><div id="starter" hidden></div><div id="foot"></div><div id="toast" role="status" hidden></div><dialog id="modal" aria-labelledby="modalTitle"><div id="content"></div><div id="alert" role="alert" hidden></div></dialog><input id="file" type="file" accept=".json,application/json" hidden>';
    root.append(shell);const $=this.$;
    this.dialog=$('modal');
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
    on(window,'storage',e=>{if(e.key===vault.slot||e.key===null){this.warning=true;this.unwatch();this.notice();}});
    on(document,'fullscreenchange',()=>this.controls());
    on(document,'visibilitychange',()=>{if(!document.hidden){this.refresh();this.readLive();}});
    this.clock=setInterval(()=>{if(!document.hidden)this.refresh();},15000);
    this.renderLabels();this.render(true);this.loadStage();this.readInbox();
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
    if(this.warning)throw Error('conflict');
    try{await this.vault.save(data);}
    catch(e){this.warning=true;this.unwatch();this.notice();throw e;}
    this.state=data;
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
    this.paintInbox();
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
    this.metrics();this.side();this.sync();
    if(this.dialog.open&&this.activeView){
      const {kind,id,worker}=this.activeView;
      if(kind==='station')this.stationPanel(id);
      if(kind==='details')this.details(id,worker);
      if(kind==='activity')this.activityPanel();
    }
  }
  // A single signed-in download can offer a snapshot. Only the normal preview can commit it.
  async readInbox(){
    if(this.closed||this.warning||this.readingInbox)return;
    this.readingInbox=true;this.paintInbox();
    try{
      const res=await fetch(new URL('./inbox.dat',import.meta.url),{
        cache:'no-store',credentials:'omit',redirect:'error',mode:'same-origin',signal:this.signal
      });
      if(!res.ok||Number(res.headers.get('content-length'))>16384)throw Error('unavailable');
      const code=(await res.text()).trim();
      if(code.length>16384)throw Error('size');
      const rows=await this.vault.receive(code);
      const allowed=['team','at','project','lead','workers','scope','rosterDevice'];
      if(rows.length!==1||Object.keys(rows[0]).some(k=>!allowed.includes(k))||
        !rows[0].lead||!rows[0].scope||!rows[0].rosterDevice||rows[0].workers!=null)throw Error('scope');
      if(this.closed||this.signal.aborted)return;
      this.incoming=rows;this.inboxError=false;
    }catch(e){
      if(this.closed||this.signal.aborted)return;
      if(e.message==='retired'){this.incoming=null;this.inboxError=false;}
      else this.inboxError=true;
    }finally{
      this.readingInbox=false;
      if(!this.closed&&!this.signal.aborted)this.paintInbox();
    }
  }
  paintInbox(){
    if(this.closed)return;
    const tr=this.tr,rows=this.incoming,available=rows&&!this.warning;
    let fresh=false,full=false;
    if(available){
      try{fresh=applyReports(this.state,rows,'file').changed===1;}catch{full=true;}
    }
    for(const el of this.root.querySelectorAll('[data-inbox]')){
      let html='';
      if(full){
        html='<small>'+tr('本機名單已滿，待核對回報未匯入。','This device has no space for another report.')+'</small>';
      }else if(available&&(fresh||el.dataset.inbox==='panel')){
        const r=rows[0];
        const state=fresh?tr('待核對回報','Review pending'):tr('已收錄或有較新回報','Saved or superseded');
        html='<div class="receipt">'+icon('lock',18)+'<div><strong>'+state+' · '+h(TEAM[r.team].name)+'</strong>'+
          '<small>'+h(r.project)+' · '+this.when(r.at)+' HKT · '+tr('單次紀錄','Snapshot')+'</small></div>'+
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
    slot.innerHTML=slot.hidden?'':'<div>'+icon('info',18)+'<p>'+tr('可匯入最新回報，或者連接本機檔案。','Import a recent report or connect a local file.')+'</p></div>'+btn('file',tr('匯入回報','Import report'),'upload','quiet');
  }
  renderLabels(){
    this.$('labels').innerHTML=TEAMS.map(t=>'<button type="button" data-room="'+t.id+'" data-do="details" data-id="'+t.id+'" style="--tone:'+t.tint+'"></button>').join('') +Object.keys(MACHINES).map(id=>'<button type="button" class="bayTag" data-room="'+id+'" data-do="station" data-id="'+id+'"></button>').join('')+'<span data-room="lounge"></span>';
  }
  stationPanel(device){
    const tr=this.tr,pc=codexDevices(this.data,this.filter).find(x=>x.device===device);
    if(!pc)return;
    const history=pc.data.map(row=>'<section class="panel"><strong>'+h(row.project)+'</strong><p>'+(row.current?'':tr('當時 ','Previously '))+h(this.workLabel(row.activity))+' · '+this.activitySource(row.activity.kind)+'</p><small>'+h(this.when(row.at))+' HKT'+(row.current?'':' · '+this.pick(STATUS.old))+'</small></section>').join('');
    const people=pc.members.map(w=>'<li class="person"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.project)+' · '+h(w.role)+'</small></div>'+this.badge(w.state)+'</li>').join('');
    const when=pc.at?this.when(pc.at)+' HKT':tr('等待首次回報','Awaiting first report');
    this.modal('Codex · '+pc.title,'<div class="row">'+this.badge(pc.state,pc.at)+'<small>'+h(when)+'</small></div>'+
     '<h3>'+tr('本機工作紀錄','Local observations')+'</h3>'+(history+pc.history.filter(r=>!pc.data.some(d=>d.project===r.project&&d.at===r.at)).map(r=>'<section class="panel"><div class="row"><strong>'+h(r.project)+'</strong>'+this.badge(rosterFresh(r)?r.lead:'old',true)+'</div><small>'+h(this.when(r.at))+' HKT · '+this.source(r.source)+'</small></section>').join('')||'<p class="hint">'+tr('暫未有呢部機嘅工作回報。','No observations for this device yet.')+'</p>')+
     '<h3>'+tr('已核實子代理','Reported subagents')+' · '+(pc.count??'—')+'</h3>'+
     (people?'<ul class="people">'+people+'</ul>':'<p class="hint">'+(pc.count===0?tr('所報範圍內有 0 個子代理。','Zero agents in the reported scope.'):tr('未有最新名單，唔會當作零人。','No current roster. Headcount is unknown.'))+'</p>')+
     '<div class="actions">'+btn('details',tr('查看全組','View team'),'users','quiet','openai')+'</div>',{kind:'station',id:device});
  }
  shortTime(at){
    if(!at)return '';
    const stamp=withHK(at);
    return (stamp.slice(0,10)===withHK(now()).slice(0,10)?'':stamp.slice(5,10).replace('-','/')+' ')+stamp.slice(11,16);
  }
  stations(list){
    const tr=this.tr;
    const cards=list.map(pc=>{
      const shortDate=this.shortTime(pc.at);
      const amount=pc.count===null?'—':pc.count+(pc.count&&pc.partial?'+':'');
      const state=pc.state==='work'&&pc.running?pc.running+(pc.incomplete?'+':'')+tr(' 項工作中',' running'):this.statusText(pc.state,pc.at);
      return '<button type="button" class="station" data-do="station" data-status="'+pc.state+'" data-id="'+pc.device+'"><span><b>'+pc.title+'</b><small>'+h(state)+'</small></span><small>'+tr('子代理 ','Agents ')+amount+' · '+(pc.at?h(shortDate):tr('未有紀錄','No data'))+'</small></button>';
    }).join('');
    const area=this.$('codexStations');
    const html='<div class="stationIntro"><strong>Codex</strong><small>'+tr('三部電腦 · 最近回報','Three devices · Latest reports')+'</small></div>'+cards;
    if(html!==this.stationHTML){area.innerHTML=html;this.stationHTML=html;}
  }
  bar(){
    const tr=this.tr;
    this.$('bar').innerHTML='<div class="heading"><div class="headingRow"><div><div class="eyebrow"><span class="pips"><i></i><i></i><i></i></span> ROOM 07 &nbsp;/&nbsp; STUDIO</div><h1>'+tr('AI 團隊辦公室','AI team office')+'</h1></div></div><div class="actions headtools">'+
      '<select id="projectFilter" aria-label="'+tr('按項目篩選','Filter by project')+'">'+opt('',tr('全部項目','All projects'),!this.filter)+this.names.map(n=>opt(n,n,n===this.filter)).join('')+'</select>'+
      btn('data',tr('回報與連接','Reports & data'),'data','quiet')+'</div></div>';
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
      const {Floor}=await import('./stage.js?v=28monitor1');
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
    return reported&&status==='unknown'?this.tr('狀態待核','Unconfirmed'):this.pick(STATUS[status]);
  }
  workBadge(row){
    const name=this.statusText(row.status,row.at);
    const detail=row.status==='work'&&row.runningCount!==null?' · '+row.runningCount+(row.incomplete?'+':'')+this.tr(' 項',''):'';
    return '<span class="state '+row.status+'"><i></i>'+h(name+detail)+'</span>';
  }
  activitySource(kind){
    return this.pick(({manual:['手動回報','Manual'],screen:['截圖紀錄','Screenshot'],reader:['電腦讀取器','Device reader'],session:['工作階段','Session']})[kind]||['未知','Unknown']);
  }
  workLabel(a){
    const tr=this.tr;
    if(a.state==='work'&&a.running!==null)return a.running+(a.partial?'+':'')+tr(' 項工作中',' running');
    if(a.state==='review'&&a.waiting!==null)return a.waiting+tr(' 項待批核',' awaiting review');
    return this.pick(STATUS[a.state]);
  }
  activityLine(row){
    const a=row.activity;
    return [a.channel,a.device,this.workLabel(a),this.activitySource(a.kind),activityFresh(row)?'':this.pick(STATUS.old)].filter(Boolean).join(' · ');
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
    const detail=latest?tr('已確認 ','Confirmed ')+current.length+' / '+rows.length+tr(' 組 · 最後回報 ',' teams · Latest ')+this.when(latest)+' HKT'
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
      return '<section class="panel device"><div class="row"><strong>'+h(a.channel)+' · '+h(a.device)+'</strong>'+this.badge(r.current?a.state:'old')+'</div>'+
        '<p>'+h(r.project)+' · '+(r.current?'':tr('當時 ','Previously '))+h(this.workLabel(a))+(a.running&&a.waiting?' · '+a.waiting+tr(' 項待批核',' awaiting review'):'')+'</p>'+
        '<small>'+h(this.activitySource(a.kind))+' · '+this.when(r.at)+' HKT'+(a.seen?' · '+tr('活動 ','Activity ')+this.when(a.seen):'')+'</small>'+
        (detail?'<small>'+detail+'</small>':'')+
        '</section>';
    }).join('');
  }
  activityPanel(){
    const tr=this.tr;
    this.modal(tr('工作狀態','Activity'),
      this.rows.map(row=>'<button type="button" class="statusLine" data-do="details" data-id="'+row.id+'"><span><strong>'+h(TEAM[row.id].name)+'</strong><small>'+h(this.evidenceLabel(row))+'</small></span>'+this.workBadge(row)+icon('right',16)+'</button>').join('')+
      '<p class="hint">'+tr('裝置讀取器、工作階段同三部 Codex 電腦嘅名單，3 分鐘後過時。其他人手回報、手動紀錄同截圖保留 30 分鐘。舊紀錄唔計入現況。','Device readers, sessions and Codex machine rosters expire after 3 minutes. Other rosters, manual reports and screenshots expire after 30 minutes. Older reports are history only.')+'</p>',{kind:'activity'});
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
  meter(q){return '<span class="meter'+(!q||q.expired?' empty':'')+'"><i style="width:'+(q&&!q.expired?q.left:0)+'%"></i></span>';}
  balance(id){
    const tr=this.tr,q=usage(this.data,id);
    if(id==='dot')return tr('按執行端','Per runner');
    if(q?.expired)return tr('待更新','Refresh due');
    if(q)return tr('餘 ','Left ')+q.left+'%';
    return tr('未讀取','No data');
  }
  evidenceLabel(r){
    const records=[...r.devices,...r.all].sort((a,b)=>b.at.localeCompare(a.at));
    const match=records.find(row=>row.activity?row.current&&row.activity.state===r.status:
      rosterFresh(row)&&(row.lead===r.status||row.workers?.some(w=>w.state===r.status)));
    const source=match||records[0];
    if(!source)return this.tr('等候首次回報','Awaiting first report');
    const device=source.activity?.device||source.rosterDevice||'';
    return [this.shortTime(source.at),device,source.project].filter(Boolean).join(' · ');
  }
  side(){
    const tr=this.tr,el=this.$('side');
    const html='<div class="sidehead"><h2>'+tr('各組狀態','Team status')+'</h2><span class="legend">'+tr('子代理 · 餘額','Agents · Left')+'</span></div><div class="teamrows">'+this.rows.map(r=>{
      const t=TEAM[r.id],q=usage(this.data,t.id),total=r.count===null||(r.count===0&&r.partial)?'—':r.count+(r.partial?'+':'');
      const info=h(this.evidenceLabel(r));
      return '<button type="button" class="team" style="--tone:'+t.tint+'" data-do="details" data-id="'+t.id+'">'+portrait(t)+'<span class="teamtext"><strong>'+t.name+'</strong><span class="line">'+this.workBadge(r)+this.meter(q)+'</span><small title="'+info+'">'+info+'</small></span><span class="nums" title="'+(q?h(this.source(q.source)+' · '+this.when(q.at)+' HKT'):h(this.poolLabel(t.id)))+'"><b>'+icon('users',15)+total+'</b><small>'+this.balance(t.id)+'</small></span></button>';
    }).join('')+'</div>';
    if(this.lastSide!==html){
      const focused=el.contains(this.root.activeElement)?this.root.activeElement?.dataset.id:null;
      el.innerHTML=html;this.lastSide=html;
      if(focused&&has(TEAM,focused))el.querySelector('[data-id="'+focused+'"]')?.focus({preventScroll:true});
    }
  }
  foot(){
    const tr=this.tr;
    this.$('foot').innerHTML='<span>'+icon('lock',14)+tr('只在此瀏覽器加密儲存 · 香港時間','Encrypted in this browser · Hong Kong time')+'</span><div class="actions">'+btn('activity',tr('狀態說明','About status'),'info','link')+btn('logout',tr('登出','Sign out'),'exit','link')+'</div>';
  }
  source(value){return this.pick(({manual:['手動','Manual'],file:['檔案回報','File'],device:['本機檔案','Local file'],sample:['示範','Demo']})[value]||['未知','Unknown']);}
  poolLabel(id){
    const tr=this.tr;
    if(id==='openai')return tr('Codex 用量按回報顯示，其他 ChatGPT 功能可能另有限額。','Codex usage as reported. Other ChatGPT features may have separate limits.');
    if(id==='dot')return tr('轉交工作跟執行端計算，不重複扣數。','Delegated work is counted at its destination.');
    if(id==='muse')return tr('跟帳戶顯示的限額','Use the limit shown on the account');
    return tr('只計 Grok Bot · Cursor 自己嘅用量回報。','Only usage reported for Grok Bot · Cursor is counted.');
  }
  quotaDetail(id){
    const tr=this.tr,q=usage(this.data,id),plan=this.data.plans[id];
    const one=window=>'<div class="usage"><div class="row"><b>'+(window.expired?tr('已過重設時間','Reset has passed'):tr('餘 ','Left ')+window.left+'%')+'</b><span>'+
      (window.minutes===10080?tr('每週','Weekly'):window.minutes?window.minutes+tr(' 分鐘',' min'):h(window.window||''))+'</span></div>'+this.meter(window)+
      '<small>'+(window.expired?tr('上次已用 ','Last used '):tr('已用 ','Used '))+round(window.usedPct)+'%'+(window.limit?' · '+window.used+' / '+window.limit+' '+h(window.unit):'')+
      (window.reset?' · '+tr('重設 ','Reset ')+resetDate(window.reset,this.en)+' HKT':' · '+tr('未有重設時間','Reset unknown'))+'</small></div>';
    return (plan?'<div class="plan">'+h(plan.name)+'</div>':'')+
      '<p class="hint">'+this.poolLabel(id)+'</p>'+
      (q?one(q)+(q.secondary?one(q.secondary):'')+'<small>'+this.source(q.source)+' · '+h(TEAM[q.from].short)+' · '+this.when(q.at)+' HKT</small>':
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
      const list=(row.workers||[]).map(w=>'<li class="person '+(w.id===worker?'emphasis':'')+'"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.role)+'</small></div>'+this.badge(stale?'old':w.state)+'</li>').join('');
      const number=row.workers?.length;
      return '<section class="panel"><div class="row"><strong>'+h(row.project)+'</strong>'+this.badge(stale?'old':row.lead,true)+'</div><small>'+this.when(row.at)+' HKT · '+this.source(row.source)+(row.rosterDevice?' · '+h(row.rosterDevice):'')+(row.scope?' · '+h(row.scope):'')+'</small>'+
        '<p>'+tr('子代理 ','Subagents ')+(number??tr('未回報','unknown'))+(row.slots?tr(' · 此工作階段共 ',' · Session capacity ')+row.slots+tr(' 席（連組長）',' including lead'):'')+'</p>'+
        (list?'<ul class="people">'+list+'</ul>':'')+
        (stale?'<small>'+tr('回報已過時，人數未計入現況。','This report has expired and is excluded from current counts.')+'</small>':'')+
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
  dataPanel(){
    const tr=this.tr;
    this.modal(tr('回報與連接','Reports & data'),'<div data-inbox="panel" aria-live="polite" hidden></div><p>'+tr('辦公室只顯示收到嘅回報。每部裝置各自儲存，可以匯入電郵附件或連接本機檔案。','This office displays received reports. Each browser stores its own records. Import a report from an email or connect a local file.')+'</p>'+
      '<div class="actions">'+btn('file',tr('匯入回報','Import report'),'upload','primary')+'</div>'+
      (this.watching?'<section class="panel"><p>'+tr('已連接本機回報。關閉此頁或登出即停止。','Reading the local file until close or sign-out.')+'</p>'+btn('unwatch',tr('停止讀取','Disconnect'),'close','quiet')+'</section>':
        window.showOpenFilePicker?'<section class="panel"><h3>'+tr('電腦上嘅 Codex','Local Codex')+'</h3><p>'+tr('啟動 Mac 或 Windows 讀取器後，揀佢產生的 JSON。此頁在前台時每 20 秒檢查檔案有冇更新。','Start the Mac or Windows reader, then select its JSON. This tab checks for file changes every 20 seconds while visible.')+'</p>'+btn('watch',tr('連接本機檔案','Watch local file'),'data','quiet')+'</section>':'')+
      '<h3>'+tr('跨裝置回報','Move reports')+'</h3><p class="hint">'+tr('用同一個 Studio 帳戶喺另一部裝置貼上加密回報。只合併較新嘅裝置狀態、人手、額度、計劃同技能。','Paste an encrypted report in another browser signed in to the same Studio. Only newer device, roster, quota, plan and skill records merge.')+'</p><div class="actions">'+btn('shareReports',tr('產生加密回報','Prepare encrypted report'),'lock','quiet')+'</div><form data-form="paste"><label>'+tr('貼上加密回報或 JSON','Paste encrypted report or JSON')+'<textarea name="json" rows="3" maxlength="750000" required placeholder=\'{"format":"studio-teams/1","reports":[…]}\'></textarea></label><button type="submit" class="quiet">'+tr('預覽匯入','Preview import')+'</button></form>'+
      '<h3>'+tr('私人備份','Private backup')+'</h3><p class="hint">'+tr('用同一個 Studio 登入先可以還原。在其他裝置匯入時會先問你是否取代本機資料。','Restore with the same Studio access. You will be asked before local data is replaced.')+'</p><div class="actions">'+btn('backup',tr('匯出加密備份','Encrypted backup'),'download','quiet')+btn('restore',tr('還原備份','Restore'),'upload','quiet')+'</div>');
    this.paintInbox();
  }

  preview(rows,handle=null){
    const tr=this.tr;
    const changes=applyReports(this.state,rows,'file').changed;
    const items=rows.map(r=>'<div class="panel"><b>'+TEAM[r.team].name+'</b> <small>'+this.when(r.at)+' HKT</small><p>'+[
      r.project&&h(r.project),r.plan&&h(r.plan),r.quota&&tr('已用 ','Used ')+round(r.quota.usedPct)+'%',r.skills&&(r.skillScope?h(r.skillScope)+' ':'')+tr('技能 ','Skills ')+r.skills.length,
      r.activity&&h(this.activityLine(r)),!r.activity&&r.rosterDevice&&h(r.rosterDevice),r.lead&&(!rosterFresh(r)?tr('舊回報','Old report'):this.statusText(r.lead,true)),r.workers&&tr('子代理 ','Subagents ')+r.workers.length,r.check&&h(r.check.benchmark)+' '+r.check.passed+'/'+r.check.total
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
    if(!handle||this.closed||this.busy||(this.dialog.open&&!this.activeView)||document.hidden)return;
    this.busy=true;
    try{
      const file=await handle.getFile();
      if(file.lastModified<=this.handleTime)return;
      if(file.size>MAX_REPORT_BYTES)throw Error('size');
      const rows=this.localRows(parseReport(await file.text()));
      if(handle!==this.watching||this.closed)return;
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
    switch(action){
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
        this.unwatch();await this.save(this.backup);this.filter='';this.dialog.close();this.render(true);return;
      }
    }
  }
  destroy(){
    this.closed=true;this.unwatch();clearInterval(this.clock);clearTimeout(this.toastClock);
    this.stage?.destroy();this.dialog.close();this.root.replaceChildren();
    this.incoming=null;this.state=null;this.pending=null;this.backup=null;
  }
}

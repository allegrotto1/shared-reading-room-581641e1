import {TEAM,TEAMS,MACHINES,codexDevices,STATUS,STAGES,FORMAT,FRESH,MAX_REPORT_BYTES,blank,applyReports,parseReport,sample,projects,summary,usage,task,scorecards,draftUrl,activityRows,activityFresh,transferRows} from './core.js?v=28chat';
import {createVault} from './vault.js?v=27a';
import {esc as h,opt,btn,ibtn,icon,portrait} from './ui.js?v=27a';

const now=()=>new Date().toISOString();
const round=n=>Number(n.toFixed(2));
const has=(obj,k)=>Object.hasOwn(obj,k);
const fmt=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
const withHK=value=>new Date(new Date(value).getTime()+28800000).toISOString().slice(0,16);
const limit=(value,n)=>Array.from(value).length>n?Array.from(value).slice(0,n).join('')+'…':value;
const resetDate=(value,en)=>new Intl.DateTimeFormat(en?'en-GB':'zh-HK',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Hong_Kong'}).format(new Date(value));
export async function mount(el,scoped,view,hooks){
  const root=el.attachShadow({mode:'open'});
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href=new URL('office.css?v=28review',import.meta.url);
  const loaded=new Promise((yes,no)=>{sheet.onload=yes;sheet.onerror=no;});
  root.append(sheet);
  const [vault]=await Promise.all([createVault(scoped),loaded]);
  if(hooks.signal.aborted)return;
  let state,warning=false;
  try{state=await vault.load();}catch{state=blank();warning=true;}
  if(hooks.signal.aborted)return;
  const office=new Office(root,view,hooks,vault,state,warning);
  return {update:view=>office.update(view),openReports:mode=>{
    if(office.closed||office.demoing)return;
    if(mode==='report')office.quick();
    if(mode==='import')office.dataPanel();
  },draftFromArt:({team,brief})=>{
    if(office.closed||!has(TEAM,team)||typeof brief!=='string'||!brief.trim()||brief.length>3500)return;
    office.drafts[team]={text:brief,project:office.tr('美術提案','Art direction')};
    office.call(team);
    const field=office.$('briefForm').elements.brief;
    field.focus({preventScroll:true});field.setSelectionRange(0,0);
    office.toast(office.tr('已帶入美術參考。核對草稿後再建立交接卡。','Reference added. Review the draft before creating a handoff.'));
  }};
}
class Office {
  constructor(root,view,hooks,vault,state,warning){
    Object.assign(this,{root,view,hooks,vault,state,warning,tab:'tasks',filter:'',mode:'mine',called:'',drafts:{},draftChannel:{},demo:null,closed:false});
    this.$=id=>root.getElementById(id);
    this.tr=(a,b)=>this.view.english?b:a;
    this.pick=pair=>pair[Number(this.view.english)];
    this.when=at=>fmt(at,this.view.english);
    const shell=document.createElement('div');shell.className='shell';
    shell.innerHTML='<div id="bar"></div><div id="notice" role="status" hidden></div><div data-inbox="home" aria-live="polite" hidden></div><div id="pulse"></div><div id="codexStations"></div><div class="layout"><div class="scene" id="scene"><div id="metrics"></div><div id="viewport" class="viewport"><canvas aria-hidden="true"></canvas><div id="labels"></div><div id="fallback" hidden></div></div><div id="controls"></div></div><aside id="side"></aside></div><div id="starter" hidden></div><div id="tabs"></div><section id="board"></section><div id="foot"></div><div id="toast" role="status" hidden></div><dialog id="modal" aria-labelledby="modalTitle"><div id="content"></div><div id="alert" role="alert" hidden></div></dialog><input id="file" type="file" accept=".json,application/json" hidden>';
    root.append(shell);const $=this.$;
    this.dialog=$('modal');
    this.signal=hooks.signal;
    this.signal.addEventListener('abort',()=>this.destroy(),{once:true});
    const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:this.signal});
    on(root,'click',e=>{
      const b=e.target.closest('[data-do]');
      if(b&&!b.disabled)this.action(b.dataset.do,b.dataset.id,b).catch(()=>this.error());
    });
    on(root,'submit',e=>{e.preventDefault();this.submit(e.target).catch(()=>this.error());});
    on(root,'change',e=>this.change(e.target).catch(()=>this.error()));
    const dragFile=e=>e.dataTransfer?.types?.includes('Files');
    on(shell,'dragover',e=>{
      if(!dragFile(e))return;
      e.preventDefault();
      e.dataTransfer.dropEffect=this.demoing||this.dialog.open?'none':'copy';
    });
    on(shell,'drop',e=>{
      if(!dragFile(e))return;
      e.preventDefault();
      if(this.demoing||this.dialog.open||e.dataTransfer.files.length!==1)return;
      this.pickFile(e.dataTransfer.files[0]).catch(()=>this.error());
    });
    on(root,'input',e=>{if(e.target.closest('#briefForm'))this.keepDraft();});
    on(this.dialog,'click',e=>{if(e.target===this.dialog&&this.dialog.open){
      const r=this.dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)this.dialog.close();
    }});
    on(this.dialog,'close',()=>{
      if(this.dialog.open)return;
      $('content').replaceChildren();$('alert').hidden=true;this.raw=null;this.pending=null;this.backup=null;
    });
    on(window,'storage',e=>{if(e.key===vault.slot||e.key===null){this.warning=true;this.unwatch();this.notice();}});
    on(document,'fullscreenchange',()=>this.controls());
    on(document,'visibilitychange',()=>{if(!document.hidden){this.refresh();this.readLive();}});
    this.clock=setInterval(()=>{if(!document.hidden)this.refresh();},30000);
    this.renderLabels();this.render(true);this.loadStage();this.readInbox();
  }
  get data(){return this.mode==='demo'?this.demo:this.state;}
  get en(){return this.view.english;}
  get demoing(){return this.mode==='demo';}
  get names(){
    const names=[...projects(this.data),...(this.demoing?[]:this.view.projects)];
    return [...new Set(names.filter(v=>typeof v==='string'&&v.length&&v.length<=140))];
  }
  get mainProject(){return this.filter||this.names[0]||'Research Studio';}
  get rows(){return TEAMS.map(t=>summary(this.data,t.id,this.filter));}
  keepDraft(){
    const f=this.$('briefForm');
    if(this.called&&f){
      this.drafts[this.called]={text:f.elements.brief.value,project:f.elements.project.value};
      this.draftChannel[this.called]=f.elements.channel.value;
    }
  }
  update(view){
    if(this.closed)return;
    const old=this.view;this.view=view;
    if(old.english===view.english&&old.night===view.night&&JSON.stringify(old.projects)===JSON.stringify(view.projects))return;
    this.keepDraft();this.render();
  }
  async save(data){
    if(this.demoing){this.demo=data;return;}
    if(this.warning)throw Error('conflict');
    try{await this.vault.save(data);}
    catch(e){this.warning=true;this.unwatch();this.notice();throw e;}
    this.state=data;
  }
  async ingest(rows,source='manual'){
    const {next,changed}=applyReports(this.data,rows,source);
    if(changed)await this.save(next);
    return changed;
  }
  error(){
    if(this.closed)return;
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
    const n=this.$('notice'),tr=this.tr;n.hidden=!(this.warning||this.demoing||this.watching);
    n.textContent=this.warning?tr('儲存空間不可用或另一個分頁已有更新。為保留原有資料，請備份再重新載入。','Storage is unavailable or another tab changed this workspace. Back up and reload before editing.'):
      this.demoing?tr('示範模式 · 所有員工、用量及項目均屬模擬。離開示範後會清除。','Demo only · Simulated staff, usage and projects are cleared on exit.'):
      this.watching?tr('正在讀取已選擇的本機檔案，僅此登入期間有效。','Reading your selected file for this sign-in only.'):'';
  }
  render(instant=false){
    if(this.closed)return;
    this.root.host.classList.toggle('light',!this.view.night);
    this.bar();this.notice();this.starter();this.metrics();this.side();this.controls();this.bottom();this.sync(instant);
  }
  refresh(){
    if(this.closed)return;
    this.metrics();if(!this.called)this.side();this.sync();if(this.tab==='quota')this.bottom();
  }
  // A single signed-in download can offer a snapshot. Only the normal preview can commit it.
  async readInbox(){
    if(this.closed||this.warning||this.demoing||this.readingInbox)return;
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
    }catch{
      if(this.closed||this.signal.aborted)return;
      this.inboxError=true;
    }finally{
      this.readingInbox=false;
      if(!this.closed&&!this.signal.aborted)this.paintInbox();
    }
  }
  paintInbox(){
    if(this.closed)return;
    const tr=this.tr,rows=this.incoming,available=rows&&!this.demoing&&!this.warning;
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
      }else if(!this.demoing&&!this.warning&&el.dataset.inbox==='panel'&&(this.readingInbox||this.inboxError)){
        html=this.readingInbox?'<small>'+tr('正在讀取加密回報…','Checking encrypted report…')+'</small>':
          '<div class="actions"><small>'+tr('暫時未能讀取加密回報，已保留本機紀錄。','Report unavailable. Local records are unchanged.')+'</small>'+btn('readInbox',tr('重試','Try again'),'reset','quiet')+'</div>';
      }
      el.innerHTML=html;el.hidden=!html;
    }
  }
  starter(){
    const tr=this.tr,slot=this.$('starter'),s=this.data;
    slot.hidden=this.demoing||this.warning||s.rosters.length>0||s.activity?.length>0||s.tasks.length>0||[s.plans,s.skills,s.quotas].some(x=>Object.keys(x).length);
    slot.innerHTML=slot.hidden?'':'<div>'+icon('info',18)+'<p>'+tr('可匯入 Studio-Start.json 或新回報。每部裝置要分開匯入。','Import Studio-Start.json or a new report on each device.')+'</p></div>'+btn('file',tr('匯入回報','Import report'),'upload','quiet');
  }
  renderLabels(){
    this.$('labels').innerHTML=TEAMS.map(t=>'<button type="button" data-room="'+t.id+'" data-do="call" data-id="'+t.id+'" style="--tone:'+t.tint+'"></button>').join('') +Object.keys(MACHINES).map(id=>'<button type="button" class="bayTag" data-room="'+id+'" data-do="station" data-id="'+id+'"></button>').join('')+'<span data-room="lounge"></span>';
  }
  chatLink(channel='',label=''){
    if(!this.hooks.chatUrl||this.demoing)return '';
    const dest=this.hooks.chatUrl+(channel?'#'+channel:'');
    return '<a class="roomChat'+(channel?' localChat':'')+'" target="_blank" rel="noopener noreferrer" href="'+h(dest)+'">'+
      '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.4 18.2 3 22l6.5-1.8c6.7 1.5 12-2.6 12-9S16.5 2 12 2a9.6 9.6 0 0 0-9.6 9.4q0 3.8 3 6.8Z"/><path d="M8 10h8m-8 4h5"/></svg>'+
      h(label||this.tr('團隊聊天室','Team chat'))+icon('right',14)+'</a>';
  }
  stationPanel(device){
    const tr=this.tr,pc=codexDevices(this.data,this.filter).find(x=>x.device===device);
    if(!pc)return;
    const history=pc.data.map(row=>'<section class="panel"><strong>'+h(row.project)+'</strong><p>'+h(this.workLabel(row.activity))+' · '+this.activitySource(row.activity.kind)+'</p><small>'+h(this.when(row.at))+' HKT'+(row.current?'':' · '+this.pick(STATUS.old))+'</small></section>').join('');
    const people=pc.members.map(w=>'<li class="person"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.project)+' · '+h(w.role)+'</small></div>'+this.badge(w.state)+'</li>').join('');
    const when=pc.at?this.when(pc.at)+' HKT':tr('等待首次回報','Awaiting first report');
    this.modal('Codex · '+pc.title,'<div class="row">'+this.badge(pc.state)+'<small>'+h(when)+'</small></div>'+
     this.chatLink(device,tr('開啟 ','Open ')+pc.title+tr(' 對話',' chat'))+
     '<h3>'+tr('本機工作紀錄','Local observations')+'</h3>'+(history||'<p class="hint">'+tr('暫未有呢部機嘅工作回報。','No observations for this device yet.')+'</p>')+
     '<h3>'+tr('已核實子代理','Reported subagents')+' · '+(pc.count??'—')+'</h3>'+
     (people?'<ul class="people">'+people+'</ul>':'<p class="hint">'+(pc.count===0?tr('所報範圍內有 0 個子代理。','Zero agents in the reported scope.'):tr('未有最新名單，唔會當作零人。','No current roster. Headcount is unknown.'))+'</p>')+
     '<p class="hint">'+tr('工作紀錄只保留喺呢個瀏覽器。即時更新請開聊天室，揀「接入組員」。','Local reports stay in this browser. For live updates, open chat and choose Connect.')+'</p>'+
     '<div class="actions">'+btn('details',tr('全組人手及技能','All team members'),'users','quiet','openai')+btn('data',tr('匯入回報','Import report'),'upload','quiet')+'</div>');
  }
  stations(list){
    const tr=this.tr;
    const cards=list.map(pc=>{
      const stamped=pc.at?withHK(pc.at):'';
      const shortDate=stamped?((stamped.slice(0,10)===withHK(now()).slice(0,10)?'':stamped.slice(5,10).replace('-','/')+' ')+stamped.slice(11,16)):'';
      const amount=pc.count===null?'—':pc.count+(pc.count&&pc.partial?'+':'');
      const state=pc.state==='work'&&pc.running?pc.running+(pc.incomplete?'+':'')+tr(' 項工作中',' running'):pc.state==='old'?tr('上次回報','Last seen'):this.pick(STATUS[pc.state]);
      return '<button type="button" class="station" data-do="station" data-id="'+pc.device+'"><span><b>'+pc.title+'</b><small>'+h(state)+'</small></span><small>'+tr('子代理 ','Agents ')+amount+' · '+(pc.at?h(shortDate):tr('等待連接','Awaiting data'))+'</small></button>';
    }).join('');
    const area=this.$('codexStations');
    const html='<div class="stationIntro"><strong>Codex</strong><small>'+tr('三機工作區 · 本機紀錄','Three devices · Local reports')+'</small></div>'+cards;
    if(html!==this.stationHTML){area.innerHTML=html;this.stationHTML=html;}
  }
  bar(){
    const tr=this.tr;
    this.$('bar').innerHTML='<div class="heading"><div class="headingRow"><div><div class="eyebrow"><span class="pips"><i></i><i></i><i></i></span> ROOM 07 &nbsp;/&nbsp; '+(this.demoing?'DEMO':'STUDIO')+'</div><h1>'+tr('AI 團隊辦公室','AI team office')+'</h1></div>'+this.chatLink()+'</div><div class="actions headtools">'+
      '<select id="projectFilter" aria-label="'+tr('按項目篩選','Filter by project')+'">'+opt('',tr('全部項目','All projects'),!this.filter)+this.names.map(n=>opt(n,n,n===this.filter)).join('')+'</select>'+
      btn('demo',this.demoing?tr('返回我的辦公室','Exit demo'):tr('睇示範','Try demo'),this.demoing?'back':'play',this.demoing?'primary':'quiet')+
      btn('data',tr('回報與連接','Reports & data'),'data','quiet')+
      btn('browse',tr('作品館藏','Catalogue'),'down','quiet jump')+'</div></div>';
  }
  metrics(){
    const tr=this.tr,rows=this.rows,known=rows.filter(r=>r.known),count=known.reduce((s,r)=>s+r.count,0);
    this.activityBar(rows);this.stations(rows[0].stations);
    const busy=rows.filter(r=>r.status==='work').length;
    this.$('metrics').innerHTML='<div class="tally">'+icon('users',16)+(busy?'<b>'+busy+'</b> '+tr('組工作中','working'):'<b>5</b> '+tr('組長','leads'))+' <i></i> <b>'+(known.length&&!(count===0&&known.some(r=>r.partial))?count+(known.some(r=>r.partial)?'+':''):'—')+'</b> '+tr('子代理','subagents')+'</div><span class="coverage">'+tr('助手名單 ','Rosters ')+known.length+' / 5</span>';
    for(const el of this.$('labels').children){
      const id=el.dataset.room,r=rows.find(a=>a.id===id);
      if(!r&&has(MACHINES,id)){
        const pc=rows[0].stations.find(s=>s.device===id);
        el.dataset.status=pc.state;el.innerHTML='<i></i>'+pc.title+' <b>'+(pc.count??'—')+'</b>';
        el.title='Codex · '+pc.title+' · '+this.pick(STATUS[pc.state])+' · '+tr('子代理 ','Subagents ')+(pc.count??'—');el.setAttribute('aria-label',el.title);
        continue;
      }
      if(!r){el.textContent=tr('休息室','Lounge');continue;}
      const total=r.count===null||(r.count===0&&r.partial)?'—':r.count+(r.partial?'+':'');
      el.dataset.status=id===this.called?'called':r.status;
      el.innerHTML='<i></i>'+TEAM[id].short+' <b>'+total+'</b>';
      el.title=TEAM[id].name+' · '+this.statusText(r.status,r.at)+' · '+tr('子代理 ','Subagents ')+total;
      el.setAttribute('aria-label',tr('召集 ','Call ')+el.title);
      el.classList.toggle('selected',id===this.called);
    }
    if(this.noGL)this.fallback();
  }
  async loadStage(){
    try{
      const {Floor}=await import('./stage.js?v=28chat');
      if(this.closed)return;
      this.stage=new Floor(this.$('viewport'),(id,w,device)=>{if(device&&!w)this.stationPanel(device);else if(w)this.details(id,w);else this.call(id);});
      this.sync(true);this.$('scene').dataset.ready='3d';
      this.$('viewport').querySelector('canvas').addEventListener('webglcontextlost',()=>{if(!this.closed){this.noGL=true;this.stage?.destroy();this.stage=null;this.$('scene').dataset.ready='flat';this.fallback();this.controls();}},{once:true,signal:this.signal});
    }catch{
      if(!this.closed){this.stage?.destroy();this.stage=null;this.noGL=true;this.$('scene').dataset.ready='flat';this.fallback();}
    }
    if(!this.closed)this.controls();
  }
  sync(instant=false){this.stage?.sync(this.rows,this.called,this.view.night,instant);}
  fallback(){
    const $=this.$,tr=this.tr;
    $('labels').hidden=true;$('viewport').querySelector('canvas').hidden=true;
    $('fallback').hidden=false;
    $('fallback').innerHTML=this.rows.map(r=>'<button data-do="call" data-id="'+r.id+'">'+portrait(TEAM[r.id])+'<strong>'+TEAM[r.id].short+'</strong><small>'+this.statusText(this.called===r.id?'called':r.status,r.at)+' · '+(r.count??'—')+' '+tr('助手','agents')+'</small></button>').join('')+'<div>'+tr('休息室','Lounge')+'<small>'+tr('平面檢視','Floor plan')+'</small></div>';
  }
  controls(){
    const tr=this.tr,p=this.stage?.paused;
    this.$('controls').innerHTML='<span class="tip">'+(this.noGL?tr('裝置未能開啟 3D，仍可選房間派工。','3D unavailable. Select a room to brief a lead.'):this.called?tr('組長到中央聽取指令','Lead called to the centre'):tr('揀房間召集組長 · 拖動轉向','Pick a room to call a lead · Drag to rotate'))+'</span>'+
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
    el.hidden=this.demoing;
    if(el.hidden){el.innerHTML='';this.lastPulse='';return;}
    const devices=activityRows(this.data,'',this.filter);
    const focus=devices.find(r=>r.current&&r.activity.state==='work')||devices.find(r=>r.current&&r.activity.state==='review')||devices[0];
    const active=rows.filter(r=>r.status==='work');
    let heading,detail,state='unknown';
    if(focus){
      const a=focus.activity;
      state=focus.current?a.state:'old';
      heading=a.channel+' · '+a.device+' · '+(focus.current?this.workLabel(a):this.pick(STATUS.old));
      detail=this.activitySource(a.kind)+' · '+this.when(focus.at)+' HKT'+
        (!focus.current?tr(' · 當時',' · Then ')+this.workLabel(a):this.following(focus)?tr(' · 追蹤中',' · Watching'):tr(' · 非即時',' · Snapshot'))+
        (devices.length>1?tr(' · 另有 ',' · +')+(devices.length-1)+tr(' 份',''):'');
    }else if(active.length){
      heading=active.map(t=>TEAM[t.id].short).join(' · ')+tr(' 工作中',' working');
      detail=tr('根據工作卡或組長回報。未連接其他裝置。','From handoffs or lead reports. Other devices are not connected.');
      state='work';
    }else{
      heading=this.filter?tr('此項目未有裝置回報','No device report for this project'):tr('未收到裝置工作狀態','No device activity reported');
      detail=tr('組長喺房門等候，確認休息先去休息室。','Unreported leads wait by their door. Only confirmed idle leads use the lounge.');
    }
    const html='<button class="pulseText" data-do="activity">'+icon('screen',20)+'<span><strong>'+h(heading)+'</strong><small>'+h(detail)+'</small></span>'+icon('right',16)+'</button>'+
      btn('quick',tr('記錄工作','Log work'),'plus','quiet');
    if(el.innerHTML!==html&&this.lastPulse!==html){el.innerHTML=html;this.lastPulse=html;}
    el.dataset.state=state;
  }
  deviceCards(team=''){
    const tr=this.tr,reports=activityRows(this.data,team,this.filter);
    if(!reports.length)return '<p class="hint">'+tr('未有裝置回報。工作狀態未知，唔代表冇工作。','No device reports. Activity is unknown.')+'</p>';
    return reports.map(r=>{
      const a=r.activity,index=this.data.activity.findIndex(v=>v.activity===a);
      const detail=a.state==='recent'?tr('只見到更新時間，未能確認仲有幾多項運行中。','Only a recent update is visible. The number of running tasks is unknown.'):
        a.state==='unknown'?tr('未能確認工作狀態。','Activity could not be verified.'):
        a.partial?tr('只計見到嘅工作，可能仲有其他任務。','Only visible work is counted. Other tasks may exist.'):'';
      return '<section class="panel device"><div class="row"><strong>'+h(a.channel)+' · '+h(a.device)+'</strong>'+this.badge(r.current?a.state:'old')+'</div>'+
        '<p>'+h(r.project)+' · '+(r.current?'':tr('當時','Previously '))+h(this.workLabel(a))+(a.running&&a.waiting?' · '+a.waiting+tr(' 項待批核',' awaiting review'):'')+'</p>'+
        '<small>'+h(this.activitySource(a.kind))+' · '+this.when(r.at)+' HKT'+(a.seen?' · '+tr('活動 ','Activity ')+this.when(a.seen):'')+'</small>'+
        (detail?'<small>'+detail+'</small>':'')+
        '<div class="end">'+btn('quick',tr('更新狀態','Update'),'edit','link',index)+ibtn('forgetDevice',tr('移除紀錄','Remove report'),'trash',index)+'</div></section>';
    }).join('');
  }
  activityPanel(){
    const tr=this.tr;
    this.modal(tr('裝置工作狀態','Device activity'),
      '<p>'+tr('每份回報只代表列明嘅裝置、工具同項目。兩項工作可以由同一個組長完成，子代理人數要另外核實。','Each report covers its named device, tool and project. Two tasks can share one lead. Subagents require a separate roster.')+'</p>'+
      '<div class="actions">'+btn('quick',tr('記錄工作','Log work'),'plus','primary')+btn('data',tr('回報與連接','Reports & data'),'data','quiet')+'</div>'+
      this.deviceCards()+'<p class="hint">'+tr('電腦或工作階段回報 3 分鐘後過時，手動及截圖紀錄保留 30 分鐘。未更新前只當歷史紀錄。','Reader and session updates expire after 3 minutes. Manual and screenshot reports expire after 30 minutes. Older entries appear as history.')+'</p>');
  }
  quick(id=''){
    if(this.demoing)return;
    const tr=this.tr,old=id===''?null:this.data.activity?.[Number(id)];
    const a=old?.activity;
    const channels=TEAMS.flatMap(t=>t.channels);
    const devices=[...new Set((this.data.activity||[]).map(r=>r.activity.device))];
    const state=a?.state==='idle'?'idle':a?.state==='review'?'review':'work';
    const project=old?.project||this.filter||'';
    this.modal(tr('記錄裝置工作','Log device activity'),'<form id="quickForm" data-form="quick">'+
      '<p>'+tr('按你喺 App 見到嘅狀態記錄。只會更新辦公室畫面，唔會啟動任務或新增助手。','Record what you see in the app. This changes the display only. It never starts tasks or creates agents.')+'</p>'+
      '<div class="pair"><label>'+tr('工具','Tool')+'<select name="channel"'+(old?' disabled':'')+'>'+channels.map(c=>opt(c,c,c===(a?.channel||'Codex'))).join('')+'</select></label>'+
      '<label>'+tr('執行裝置','Device')+'<input name="device" list="deviceNames" placeholder="'+tr('電腦名稱','Computer name')+'" maxlength="58" required value="'+h(a?.device||'')+'"'+(old?' readonly':'')+'></label></div>'+
      '<datalist id="deviceNames">'+devices.map(s=>opt(s,s,false)).join('')+'</datalist>'+
      '<label>'+tr('項目或資料夾','Project or folder')+'<input name="project" list="deviceProjects" placeholder="'+tr('選填','Optional')+'" maxlength="140" value="'+h(project)+'"'+(old?' readonly':'')+'></label>'+this.datalist('deviceProjects')+
      '<div class="pair"><label>'+tr('工作狀態','Activity')+'<select id="workState" name="state">'+['work','review','idle','unknown'].map(k=>opt(k,this.pick(STATUS[k]),state===k)).join('')+'</select></label>'+
      '<label id="workNumber"><span id="workCaption"></span><input type="number" name="count" inputmode="numeric" step="1" min="1" max="1000" placeholder="'+tr('未知可留空','Optional')+'" value="'+h(state==='work'?a?.running:state==='review'?a?.waiting:'')+'"></label></div>'+
      '<label>'+tr('見到狀態嘅時間（香港）','Observed at (Hong Kong)')+'<input type="datetime-local" name="at" required value="'+withHK(now())+'" max="'+withHK(now())+'"></label>'+
      '<label class="tick"><input type="checkbox" name="screen">'+tr('根據截圖記錄','Based on a screenshot')+'</label>'+
      '<p class="hint">'+tr('只記主工作數。30 分鐘後自動顯示為舊回報。','Only count main jobs. This becomes a historical report after 30 minutes.')+'</p>'+
      '<button type="submit" class="primary">'+tr('儲存工作狀態','Save status')+'</button></form>');
    this.quickFields();
  }
  quickFields(){
    const s=this.$('workState').value;
    this.$('workNumber').hidden=!['work','review'].includes(s);
    this.$('workNumber').querySelector('input').disabled=this.$('workNumber').hidden;
    this.$('workCaption').textContent=s==='review'?this.tr('待批核數目','Awaiting review'):this.tr('主工作數','Running tasks');
  }
  async saveQuick(get,form){
    const tr=this.tr;
    const channel=form.elements.channel.value,team=TEAMS.find(t=>t.channels.includes(channel))?.id;
    const state=get('state'),count=get('count')?Number(get('count')):null;
    const time=new Date(get('at')+'+08:00').toISOString();
    const at=get('at')===withHK(now())?now():time;
    if(Date.parse(at)>Date.now()+30000)throw Error('future');
    const row={at,team,project:get('project')||'—',activity:{device:get('device'),channel,state,kind:get('screen')?'screen':'manual',
      running:state==='work'?count:state==='idle'?0:null,waiting:state==='review'?count:null}};
    const changed=await this.ingest([row],'manual');
    this.keepDraft();this.dialog.close();if(this.filter&&row.project!==this.filter)this.filter='';
    this.render();
    this.toast(!changed?tr('已保留較新嘅回報。','Kept the newer report.'):!activityFresh(row)?tr('已儲存為歷史回報。','Saved as historical.'):tr('已記錄工作，子代理名單不變。','Activity saved. Roster unchanged.'));
  }
  async shareReports(){
    const tr=this.tr,rows=transferRows(this.state,this.filter);
    if(!rows.length){this.toast(tr('未有可轉移嘅回報。','No reports to copy.'));return;}
    if(rows.length>150){this.toast(tr('請先揀一個項目。','Select a project first.'));return;}
    const code=await this.vault.share(rows);
    if(this.closed||!this.dialog.open||this.demoing)return;
    this.textModal(tr('加密回報','Encrypted reports'),code,
     tr('複製以下加密回報，喺另一部裝置登入同一個 Studio，打開「回報與連接」貼上，再核對。呢份係當次紀錄，冇持續連線。','Copy the encrypted snapshot. Sign in to the same Studio on the other device and paste it into Reports & data for review. This is a one-time transfer.'));
  }
  badge(status,reported=false){return '<span class="state '+status+'"><i></i>'+this.statusText(status,reported)+'</span>';}
  meter(q){return '<span class="meter'+(!q||q.expired?' empty':'')+'"><i style="width:'+(q&&!q.expired?q.left:0)+'%"></i></span>';}
  balance(id){
    const tr=this.tr,q=usage(this.data,id);
    if(id==='dot')return tr('按執行端','Per runner');
    if(id==='build'&&this.data.link==='shared')return tr('共用 Grok','With Grok');
    if(q?.expired)return tr('待更新','Refresh due');
    if(q)return tr('餘 ','Left ')+q.left+'%';
    return tr('未讀取','No data');
  }
  side(){
    const tr=this.tr,$=this.$;
    if(this.called)return this.brief();
    $('side').innerHTML='<div class="sidehead"><h2>'+tr('組長與人手','Team leads')+'</h2><span class="legend">'+tr('子代理 · 餘額','Agents · Left')+'</span></div><div class="teamrows">'+this.rows.map(r=>{
      const t=TEAM[r.id],q=usage(this.data,t.id),total=r.count===null||(r.count===0&&r.partial)?'—':r.count+(r.partial?'+':'');
      return '<button type="button" class="team" style="--tone:'+t.tint+'" data-do="call" data-id="'+t.id+'">'+portrait(t)+'<span class="teamtext"><strong>'+t.name+'</strong><small>'+this.pick(t.job)+'</small><span class="line">'+this.workBadge(r)+this.meter(q)+'</span></span><span class="nums" title="'+(q?h(this.source(q.source)+' · '+this.when(q.at)+' HKT'):h(this.poolLabel(t.id)))+'"><b>'+icon('users',15)+total+'</b><small>'+this.balance(t.id)+'</small></span></button>';
    }).join('')+'</div><div class="sideend">'+btn('new',tr('安排工作','New brief'),'plus','primary wide')+'</div>';
  }
  call(id,move=true){
    if(!has(TEAM,id))return;
    this.keepDraft();this.called=id;
    this.side();this.metrics();this.sync();this.controls();
    if(document.fullscreenElement&&this.$('scene')===this.root.fullscreenElement)document.exitFullscreen().catch(()=>{});
    if(move&&matchMedia('(max-width: 915px)').matches)this.$('side').scrollIntoView({block:'nearest',behavior:'instant'});
  }
  leave(){
    this.keepDraft();this.called='';this.side();this.metrics();this.sync();this.controls();
  }
  datalist(id){return '<datalist id="'+id+'">'+this.names.map(n=>opt(n,n,false)).join('')+'</datalist>';}
  brief(){
    const tr=this.tr,t=TEAM[this.called],r=summary(this.data,t.id,this.filter),d=this.drafts[t.id];
    const channel=this.draftChannel[t.id]||t.channels[0];
    this.$('side').innerHTML='<div class="brief"><div class="sidehead">'+btn('leave',tr('全部組長','All leads'),'back','link')+btn('details',tr('人手及技能','Roster & skills'),'users','link',t.id)+'</div>'+
      '<div class="agentline">'+portrait(t)+'<div><h2>'+t.name+'</h2><small>'+this.pick(t.job)+'</small></div></div>'+
      '<div class="summary"><span>'+tr('子代理 ','Agents ')+(r.count??'—')+'</span><span>'+this.balance(t.id)+'</span>'+this.badge('called')+'</div>'+this.chatLink(t.id,tr('開啟分組對話','Open team chat'))+
      '<form id="briefForm" data-form="brief"><label>'+tr('項目','Project')+'<input name="project" maxlength="140" required list="knownProjects" value="'+h(d?.project||this.mainProject)+'"></label>'+this.datalist('knownProjects')+
      '<label>'+tr('交給','Send to')+'<select name="channel">'+t.channels.map(c=>opt(c,c,c===channel)).join('')+'</select></label>'+
      '<label>'+tr('工作指令','Brief')+'<textarea name="brief" required maxlength="3500" rows="4" placeholder="'+tr('要交付甚麼？點樣先算完成？','Deliverable and acceptance criteria')+'">'+h(d?.text)+'</textarea></label>'+
      '<p class="hint">'+tr('先建立交接卡。複製指令到相應工具，收到回覆後再確認開工。','Create a card, copy the brief into the tool and confirm once it starts.')+'</p>'+
      '<button class="primary wide" type="submit">'+icon('clipboard')+tr('建立交接卡','Create handoff')+'</button></form></div>';
  }
  bottom(){
    const $=this.$,tr=this.tr;
    $('tabs').innerHTML='<nav aria-label="'+tr('辦公室工具','Office tools')+'">'+[['tasks',tr('工作交接','Handoffs'),'clipboard'],['quota',tr('配額及技能','Usage & skills'),'data'],['scores',tr('實測比較','Benchmarks'),'chart']].map(([id,name,ic])=>'<button type="button" data-do="tab" data-id="'+id+'" aria-pressed="'+(id===this.tab)+'">'+icon(ic)+name+'</button>').join('')+'</nav>'+
      (this.tab==='scores'?btn('record',tr('登記測試','Log test'),'plus','quiet'):this.tab==='quota'?btn('manual',tr('更新回報','Update report'),'edit','quiet','openai'):btn('new',tr('新增工作','New brief'),'plus','quiet'));
    if(this.tab==='tasks')this.tasks();else if(this.tab==='scores')this.scores();else this.quotas();
    $('foot').innerHTML='<span>'+icon('lock',14)+(this.demoing?tr('示範資料不會儲存','Demo data is temporary'):tr('只在此瀏覽器加密儲存 · 香港時間','Encrypted in this browser · Hong Kong time'))+'</span><div class="actions">'+btn('about',tr('點樣計？','How it works'),'info','link')+btn('logout',tr('登出','Sign out'),'exit','link')+'</div>';
  }
  tasks(){
    const tr=this.tr,list=this.data.tasks.filter(x=>!this.filter||x.project===this.filter);
    const card=j=>'<button type="button" data-do="task" data-id="'+h(j.id)+'" class="task" style="--tone:'+TEAM[j.team].tint+'"><span class="row"><span class="channel">'+h(j.channel)+'</span><small>'+this.pick(STAGES[j.stage])+'</small></span><strong>'+h(limit(j.brief,98))+'</strong><small>'+h(j.project)+' · '+this.when(j.at)+'</small></button>';
    const groups=[[tr('待交接','To hand off'),['draft','redo']],[tr('執行中','In progress'),['work']],[tr('待你批核','Your approval'),['review']]];
    const history=list.filter(j=>['approved','closed'].includes(j.stage));
    this.$('board').innerHTML='<div class="board">'+groups.map(([name,stages],ix)=>{
      const part=list.filter(j=>stages.includes(j.stage));
      const hints=[tr('揀一位組長，寫低交付要求。','Pick a lead to draft instructions.'),tr('收到開工回覆後，確認狀態。','Confirm once the tool starts.'),tr('收到成果後，喺交接卡登記。','Record results on a handoff card.')];
      return '<section><h3>'+name+' <em>'+part.length+'</em></h3>'+ (part.length?part.map(card).join(''):'<p class="hint">'+hints[ix]+'</p>')+'</section>';
    }).join('')+'</div>'+(history.length?'<details><summary>'+tr('已批核及取消','Approved & cancelled')+' · '+history.length+'</summary><div class="history">'+history.map(card).join('')+'</div></details>':'');
  }
  source(value){return this.pick(({manual:['手動','Manual'],file:['檔案回報','File'],device:['本機檔案','Local file'],sample:['示範','Demo']})[value]||['未知','Unknown']);}
  poolLabel(id){
    const tr=this.tr;
    if(id==='openai')return tr('Codex 用量按回報顯示，其他 ChatGPT 功能可能另有限額。','Codex usage as reported. Other ChatGPT features may have separate limits.');
    if(id==='dot')return tr('轉交工作跟執行端計算，不重複扣數。','Delegated work is counted at its destination.');
    if(id==='muse')return tr('跟帳戶顯示的限額','Use the limit shown on the account');
    const link=this.data.link;
    return link==='shared'?tr('Grok 及 Grok Bot 共用 · 只記一次','Shared Grok pool · counted once'):link==='separate'?tr('分開計算','Separate allowances'):tr('Grok Bot 共用情況待核實','Grok Bot sharing unverified');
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
  quotas(){
    const tr=this.tr;
    this.$('board').innerHTML='<div class="hints"><p>'+tr('餘額按帳戶回報，切換項目不會改變配額。','Account quotas are independent of the project filter.')+'</p>'+btn('link',tr('Grok 共用設定','Grok sharing'),'edit','link')+'</div><div class="quota-grid">'+TEAMS.map(t=>{
      const k=this.data.skills[t.id];
      return '<section style="--tone:'+t.tint+'"><h3>'+t.name+'</h3>'+this.quotaDetail(t.id)+'<div class="end">'+btn('details',tr('技能 ','Skills ')+(k?.names.length??'—'),'','link',t.id)+btn('manual',tr('更新','Update'),'edit','link',t.id)+'</div></section>';
    }).join('')+'</div>';
  }
  scores(){
    const tr=this.tr,groups=scorecards(this.data);
    const cards=groups.map(g=>'<section class="evidence"><h3>'+h(g.benchmark)+' · '+g.total+tr(' 項檢查',' checks')+'</h3><div class="table"><table><thead><tr>'+[tr('組別','Team'),tr('次數','Samples'),tr('檢查通過率','Checks passed'),tr('首次驗收率','Accepted first try'),tr('中位分鐘','Median min')].map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+
      g.rows.map(r=>'<tr><td>'+TEAM[r.team].name+'</td><td>'+r.n+'</td><td>'+round(r.passPct)+'%</td><td>'+(r.acceptPct==null?'—':round(r.acceptPct)+'%')+'</td><td>'+(r.median==null?'—':round(r.median))+'</td></tr>').join('')+'</tbody></table></div></section>').join('');
    this.$('board').innerHTML='<div class="hints"><p>'+tr('同一題、相同檢查項數先放埋一起。保留樣本數，不按自評或已裝技能排名。','Only like tasks with the same check count are grouped. Skills and self-ratings are never scored.')+'</p>'+btn('rubric',tr('取測試題','Get test briefs'),'copy','link')+'</div>'+
      (cards||'<div class="blank"><h3>'+tr('未有可比較的驗收紀錄','No measured outcomes yet')+'</h3><p>'+tr('用同一份材料做相同任務，再登記通過幾多項、首次驗收和所需時間。','Run the same task on identical input. Record checks passed, first-try acceptance and elapsed time.')+'</p></div>')+
      (cards?'<details><summary>'+tr('原始紀錄','Test log')+'</summary>'+this.data.checks.map((c,i)=>'<div class="logrow"><div><b>'+TEAM[c.team].short+' · '+h(c.benchmark)+'</b><p>'+c.passed+'/'+c.total+' · '+this.when(c.at)+' · '+(c.accepted===null?tr('待人工驗收','Awaiting review'):c.accepted?tr('首次通過','First pass'):tr('需修訂','Revised'))+' '+h(c.note)+'</p></div>'+ibtn('removeCheck',tr('移除測試','Remove test'),'trash',i)+'</div>').join('')+'</details>':'');
  }

  modal(title,html){
    const $=this.$;$('alert').hidden=true;
    $('content').innerHTML='<div class="modalhead"><h2 id="modalTitle">'+h(title)+'</h2>'+ibtn('close',this.tr('關閉','Close'),'close')+'</div><div class="modalbody">'+html+'</div>';
    if(!this.dialog.open)this.dialog.showModal();
    this.dialog.scrollTop=0;
    $('content').querySelector('button')?.focus({preventScroll:true});
  }
  teamOptions(id){return TEAMS.map(t=>opt(t.id,t.name,t.id===id)).join('');}
  choose(){
    const tr=this.tr;
    this.modal(tr('揀一位組長','Choose a lead'),'<p>'+tr('建議分工可按每次驗收結果調整。','Suggested roles can change with results.')+'</p><div class="choose">'+TEAMS.map(t=>'<button type="button" data-do="choose" data-id="'+t.id+'">'+portrait(t)+'<span><strong>'+t.name+'</strong><small>'+this.pick(t.job)+'</small></span>'+icon('right')+'</button>').join('')+'</div>');
  }
  details(id,worker=''){
    const tr=this.tr,t=TEAM[id],r=summary(this.data,id,this.filter),skills=this.data.skills[id];
    const roster=r.all.map(row=>{
      const stale=row.source!=='sample'&&Date.now()-Date.parse(row.at)>(id==='openai'&&has(MACHINES,String(row.rosterDevice||'').toLowerCase())?180000:FRESH);
      const list=(row.workers||[]).map(w=>'<li class="person '+(w.id===worker?'emphasis':'')+'"><div><strong>'+h(w.label)+'</strong> <small>'+h(w.role)+'</small></div>'+this.badge(w.state)+'</li>').join('');
      const number=row.workers?.length;
      return '<section class="panel"><div class="row"><strong>'+h(row.project)+'</strong>'+this.badge(stale?'old':row.lead,true)+'</div><small>'+this.when(row.at)+' HKT · '+this.source(row.source)+(row.rosterDevice?' · '+h(row.rosterDevice):'')+(row.scope?' · '+h(row.scope):'')+'</small>'+
        '<p>'+tr('子代理 ','Subagents ')+(number??tr('未回報','unknown'))+(row.slots?tr(' · 此工作階段共 ',' · Session capacity ')+row.slots+tr(' 席（連組長）',' including lead'):'')+'</p>'+
        (list?'<ul class="people">'+list+'</ul>':'')+
        (stale?'<small>'+tr('回報已過時，人數未計入現況。','This report has expired and is excluded from current counts.')+'</small>':'')+
        '<div class="end">'+btn('editRoster',tr('更新名單','Update roster'),'edit','link',this.data.rosters.indexOf(row))+ibtn('forgetRoster',tr('移除這份名單','Remove roster'),'trash',this.data.rosters.indexOf(row))+'</div></section>';
    }).join('');
    this.modal(t.name,'<div class="agentline">'+portrait(t)+'<div><strong>'+this.pick(t.job)+'</strong><small>'+tr('建議分工','Suggested role')+'</small></div></div><p>'+this.pick(t.tip)+'</p><p class="hint">'+this.pick(t.agents)+'</p>'+
      '<div class="actions">'+btn('choose',tr('召集組長','Call lead'),'hand','primary',id)+btn('manual',tr('更新回報','Update report'),'edit','quiet',id)+btn('request',tr('索取回報','Request report'),'copy','quiet',id)+'</div>'+
      '<h3>'+tr('裝置工作','Work by device')+'</h3>'+this.deviceCards(id)+
      '<h3>'+tr('項目與人手','Projects & people')+'</h3>'+(roster||'<p class="hint">'+tr('未收到子代理名單，未能確定助手人數。','No roster for this selection. The number of assistants is unknown.')+'</p>')+
      (id==='openai'?'<small>'+tr('Codex 每部機顯示最多 8 個在席子代理，完整人數以名單為準。','Up to eight seated agents per Codex device. See the roster for the full count.')+'</small>':r.members.length>3?'<small>'+tr('每房顯示最多三個小助手。完整名單及數字見上方。','Each room displays up to three small avatars. The roster above includes all IDs.')+'</small>':'')+
      '<h3>'+tr('配額','Allowance')+'</h3><section class="panel" style="--tone:'+t.tint+'">'+this.quotaDetail(id)+'</section>'+
      '<h3>'+tr('已回報技能','Reported skills')+'</h3>'+
      (skills?'<small>'+this.source(skills.source)+(skills.scope?' · '+h(skills.scope):'')+' · '+this.when(skills.at)+' HKT · '+skills.names.length+'</small><div class="chips">'+skills.names.map(n=>'<span>'+h(n)+'</span>').join('')+'</div>':'<p class="hint">'+tr('未有技能清單。可匯入回報，或手動填寫。','No inventory. Import a report or enter skills manually.')+'</p>'));
  }
  stateOptions(selected){return ['unknown','work','idle','review'].map(k=>opt(k,this.pick(STATUS[k]),selected===k)).join('');}
  workerLine(w={}){
    const tr=this.tr;
    return '<div class="worker"><input name="wid" required maxlength="80" aria-label="ID" placeholder="ID" value="'+h(w.id)+'"><input name="role" aria-label="'+tr('職責','Role')+'" required maxlength="100" placeholder="'+tr('職責','Role')+'" value="'+h(w.role)+'" data-label="'+h(w.label||'')+'"><select name="duty" aria-label="'+tr('狀態','State')+'">'+this.stateOptions(w.state||'work')+'</select>'+ibtn('minusWorker',tr('移除助手','Remove agent'),'close')+'</div>';
  }
  manual(id,row=null){
    const tr=this.tr,s=this.data,t=TEAM[id],q=s.quotas[id]?.main,p=s.plans[id],k=s.skills[id];
    const current=row||s.rosters.find(r=>r.team===id&&r.project===this.mainProject&&!r.rosterDevice);
    this.modal(tr('更新組別回報','Update team report'),'<form data-form="manual" id="manualForm"><label>'+tr('組別','Team')+'<select id="manualTeam" name="team">'+this.teamOptions(id)+'</select></label>'+
      '<label>'+tr('帳戶計劃（選填）','Plan (optional)')+'<input name="plan" maxlength="72" value="'+h(p?.name)+'"></label>'+
      '<p class="hint">'+tr('只勾選今次核實過的項目。舊回報的時間不會因其他欄位更新而改變。','Only check what you verified now. Other timestamps will remain unchanged.')+'</p>'+
      (id!=='dot'?'<fieldset><legend><label class="tick"><input type="checkbox" name="hasQuota" data-toggle="qFields">'+tr('登記用量','Usage')+'</label></legend><div id="qFields" hidden><p class="hint">'+this.poolLabel(id)+'</p><label>'+tr('已用百分比','Used percent')+'<input type="number" name="pct" min="0" max="100" step=".01" placeholder="0 – 100"></label>'+
        '<span class="hint">'+tr('或填已用量及總額','Or enter used and total')+'</span><div class="pair"><label>'+tr('已用量','Used')+'<input type="number" min="0" step="any" name="used"></label><label>'+tr('總額','Limit')+'<input type="number" min=".000001" step="any" name="cap"></label></div>'+
        '<div class="pair"><label>'+tr('單位','Unit')+'<input maxlength="25" name="unit" placeholder="'+tr('次、點數…','Uses, credits…')+'"></label><label>'+tr('週期','Window')+'<select name="minutes">'+opt('',tr('未知','Unknown'),true)+[300,1440,10080,43200].map((m,i)=>opt(m,[tr('5 小時','5 hours'),tr('每日','Daily'),tr('每週','Weekly'),tr('30 日','30 days')][i],q?.minutes===m)).join('')+'</select></label></div>'+
        '<label>'+tr('下次重設（香港時間）','Next reset (HKT)')+'<input type="datetime-local" name="reset" value="'+(q?.reset&&Date.parse(q.reset)>Date.now()?withHK(q.reset):'')+'"></label></div></fieldset>':'')+
      '<fieldset><legend><label class="tick"><input type="checkbox" name="hasRoster" data-toggle="rFields"'+(row?' checked':'')+'>'+tr('回報項目人手','Project roster')+'</label></legend>'+
      '<div id="rFields"'+(row?'':' hidden')+'><label>'+tr('項目','Project')+'<input name="project" maxlength="140" list="rosterProjects" value="'+h(current?.project||this.mainProject)+'"></label>'+this.datalist('rosterProjects')+
      '<label>'+tr('名單所屬裝置（選填）','Roster device (optional)')+'<input name="rosterDevice" maxlength="58" value="'+h(current?.rosterDevice||'')+'"'+(row?.rosterDevice?' readonly':'')+'></label>'+
      '<label>'+tr('組長狀態','Lead status')+'<select name="lead">'+this.stateOptions(current?.lead)+'</select></label>'+
      '<label class="tick"><input type="checkbox" name="known" data-toggle="members"'+(current?.workers?' checked':'')+'>'+tr('已確認完整子代理名單','Roster is complete')+'</label>'+
      '<div id="members"'+(current?.workers?'':' hidden')+'><div id="workerRows">'+(current?.workers||[]).map(w=>this.workerLine(w)).join('')+'</div>'+btn('addWorker',tr('加入子代理','Add subagent'),'plus','link')+
      '<p class="hint">'+tr('ID 要固定及唯一。已確認而無助手即 0 位。','Use stable, unique IDs. A confirmed empty list means zero.')+'</p></div></div></fieldset>'+
      '<fieldset><legend><label class="tick"><input type="checkbox" name="hasSkills" data-toggle="sFields">'+tr('核對技能清單','Check skills')+'</label></legend><div id="sFields" hidden><label>'+tr('每行一個技能','One skill per line')+'<textarea name="skills" rows="5" maxlength="30000">'+h(k?.names.join('\n'))+'</textarea></label></div></fieldset>'+
      '<button class="primary" type="submit">'+tr('儲存已核實資料','Save verified data')+'</button></form>');
    this.disableHidden();
  }
  disableHidden(){
    const f=this.$('manualForm');if(!f)return;
    for(const input of f.querySelectorAll('input,select,textarea'))input.disabled=!!input.closest('[hidden]');
  }
  request(id){
    const tr=this.tr,t=TEAM[id],project=this.mainProject;
    const example=JSON.stringify({format:FORMAT,reports:[{team:id,at:now(),project,lead:'unknown',workers:null,skills:null,...(id==='dot'?{}:{quota:null})}]},null,2);
    const copy=tr('請就選定項目回報你有權查看的實際狀態，只交 JSON。換成當下 ISO 時間。lead 和每位助手 state 用 work / idle / review / unknown。workers 是完整陣列，只計本組直接擁有的助手，轉交其他組的工作不重複計算。每人提供不含私隱的穩定 id、label、role、state。未知填 null，確認沒有才填 []。skills 只填你能核實已啟用的技能名稱。未有權限的欄位保留 null。不要填帳號、對話、金鑰、內部識別碼或檔案路徑。','Report only project data you are permitted to see. Return JSON only with current ISO time. Use work / idle / review / unknown for lead and state. Count agents in their own team only, excluding tasks routed to other teams. Supply a complete workers array with stable pseudonymous id, label, role, state. Use null for unknowns and [] only for a confirmed empty list. List only verified enabled skill names. Omit secrets, account IDs, conversations, internal IDs and paths.')+
      (id==='dot'?'':tr(' 如能看到配額，quota 填 {"usedPct":已用百分比,"reset":"ISO時間"}，不知重設時間則略去 reset。',' If visible, supply quota as {"usedPct":number,"reset":"ISO time"}. Omit unknown resets.'))+'\n'+example;
    this.textModal(t.name,copy,tr('複製到相應工具。收到 JSON 後，在「回報與連接」貼上。','Copy to the tool. Paste its JSON in Reports & data.'));
  }
  textModal(title,value,hint){
    this.modal(title,'<p>'+h(hint)+'</p><textarea id="copyBox" readonly rows="10" aria-label="'+h(title)+'">'+h(value)+'</textarea><div class="actions">'+btn('copyBox',this.tr('複製文字','Copy text'),'copy','primary')+btn('close',this.tr('完成','Done'),'','quiet')+'</div>');
  }
  dataPanel(){
    const tr=this.tr;
    if(this.demoing){this.modal(tr('示範模式','Demo'),'<p>'+tr('示範不會連接真實帳戶或改動你的資料。','Demo mode is separate from your real data.')+'</p>'+btn('demo',tr('返回我的辦公室','Exit demo'),'back','primary'));return;}
    this.modal(tr('回報與連接','Reports & data'),'<div data-inbox="panel" aria-live="polite" hidden></div><p>'+tr('每部裝置各自儲存。登入唔會自動讀取其他電腦嘅工作。你可以匯入回報或直接登記手機見到嘅狀態。','Each browser keeps its own records. Import a report or record what you see on another device.')+'</p>'+
      '<div class="actions">'+btn('file',tr('匯入回報','Import report'),'upload','primary')+btn('quick',tr('記錄工作','Log work'),'plus','quiet')+btn('manual',tr('手動更新','Enter manually'),'edit','quiet','openai')+btn('link',tr('Grok 共用設定','Grok sharing'),'','quiet')+'</div>'+
      (this.watching?'<section class="panel"><p>'+tr('已連接本機回報。關閉此頁或登出即停止。','Reading the local file until close or sign-out.')+'</p>'+btn('unwatch',tr('停止讀取','Disconnect'),'close','quiet')+'</section>':
        window.showOpenFilePicker?'<section class="panel"><h3>'+tr('電腦上嘅 Codex','Local Codex')+'</h3><p>'+tr('啟動 Mac 或 Windows 讀取器後，揀佢產生的 JSON。此頁在前台時每 20 秒檢查檔案有冇更新。','Start the Mac or Windows reader, then select its JSON. This tab checks for file changes every 20 seconds while visible.')+'</p>'+btn('watch',tr('連接本機檔案','Watch local file'),'data','quiet')+'</section>':'')+
      '<details><summary>'+tr('向其他 AI 索取回報','Ask another AI for a report')+'</summary><div class="actions">'+TEAMS.map(t=>btn('request',t.short,'copy','quiet',t.id)).join('')+'</div></details>'+
      '<h3>'+tr('跨裝置回報','Move reports')+'</h3><p class="hint">'+tr('用同一個 Studio 帳戶喺另一部裝置貼上加密回報。只合併較新嘅裝置狀態、人手、額度、計劃同技能。唔包括交接卡或對話。','Paste an encrypted report in another browser signed in to the same Studio. Only newer device, roster, quota, plan and skill records merge. Tasks and conversations stay here.')+'</p><div class="actions">'+btn('shareReports',tr('產生加密回報','Prepare encrypted report'),'lock','quiet')+'</div><form data-form="paste"><label>'+tr('貼上加密回報或 JSON','Paste encrypted report or JSON')+'<textarea name="json" rows="3" maxlength="750000" required placeholder=\'{"format":"studio-teams/1","reports":[…]}\'></textarea></label><button type="submit" class="quiet">'+tr('預覽匯入','Preview import')+'</button></form>'+
      '<h3>'+tr('私人備份','Private backup')+'</h3><p class="hint">'+tr('用同一個 Studio 登入先可以還原。在其他裝置匯入時會先問你是否取代本機資料。','Restore with the same Studio access. You will be asked before local data is replaced.')+'</p><div class="actions">'+btn('backup',tr('匯出加密備份','Encrypted backup'),'download','quiet')+btn('restore',tr('還原備份','Restore'),'upload','quiet')+'</div>');
    this.paintInbox();
  }

  preview(rows,handle=null){
    const tr=this.tr;
    const changes=applyReports(this.state,rows,'file').changed;
    const items=rows.map(r=>'<div class="panel"><b>'+TEAM[r.team].name+'</b> <small>'+this.when(r.at)+' HKT</small><p>'+[
      r.project&&h(r.project),r.plan&&h(r.plan),r.quota&&tr('已用 ','Used ')+round(r.quota.usedPct)+'%',r.skills&&(r.skillScope?h(r.skillScope)+' ':'')+tr('技能 ','Skills ')+r.skills.length,
      r.activity&&h(this.activityLine(r)),!r.activity&&r.rosterDevice&&h(r.rosterDevice),r.lead&&(Date.now()-Date.parse(r.at)>FRESH?tr('舊回報','Old report'):this.statusText(r.lead,true)),r.workers&&tr('子代理 ','Subagents ')+r.workers.length,r.check&&h(r.check.benchmark)+' '+r.check.passed+'/'+r.check.total
    ].filter(Boolean).join(' · ')+'</p>'+(r.scope?'<p class="reportScope">'+h(r.scope)+'</p>':'')+'</div>').join('');
    this.pending={rows,handle};
    this.modal(tr('核對回報','Review report'),'<p>'+tr('只更新時間較新的欄位。請確認來源可靠。','Only newer fields will change. Verify the source.')+'</p>'+items+
      (rows===this.incoming?'<p class="hint">'+tr('以上係團隊自行提交嘅單次回報。確認只會更新呢部裝置嘅 Office 紀錄，唔會啟動任務或將數據寫入研究庫。','This snapshot is self-reported by the team. Confirming updates Office on this device only. Tasks and research records stay unchanged.')+'</p>':'')+
      (handle?'<p>'+tr('確認後只會由此檔案更新 Codex 用量、技能、裝置狀態同本機人手。','After confirmation this file can update Codex usage, skills, device activity and local rosters.')+'</p>':'')+
      '<div class="actions">'+(changes||handle?btn('apply',tr('確認匯入','Confirm import')+' · '+changes,'check','primary'):'<span>'+tr('沒有較新資料','No newer data')+'</span>')+btn('close',tr('取消','Cancel'),'','quiet')+'</div>');
  }
  async pickFile(file,backup=false,handle=null){
    if(!file||this.demoing)return;
    if(file.size>(backup?9000000:MAX_REPORT_BYTES))throw Error('size');
    const raw=await file.text(),tr=this.tr;if(this.closed||this.demoing)return;
    if(backup){
      const data=await this.vault.open(raw);
      if(this.closed||this.demoing)return;
      this.backup=data;
      this.modal(tr('取代本機資料？','Replace local data?'),'<p>'+tr('目前辦公室會被備份內容取代。建議先匯出現有資料。','This will replace the current office. Export a backup first.')+'</p><p>'+data.tasks.length+tr(' 張交接卡 · ',' handoffs · ')+data.rosters.length+tr(' 份人手回報',' rosters')+'</p><div class="actions">'+btn('applyBackup',tr('確認取代','Replace now'),'check','primary')+btn('close',tr('取消','Cancel'),'','quiet')+'</div>');return;
    }
    const rows=parseReport(raw);
    if(handle){this.localRows(rows);this.handleTime=file.lastModified;}
    this.preview(rows,handle);
  }
  localRows(rows){
    if(rows.some(r=>r.team!=='openai'||r.check||r.plan||(r.activity&&(r.activity.kind!=='reader'||r.activity.channel!=='Codex'))))throw Error('local-only');
    return rows;
  }
  following(d){
    return this.watching&&d.activity.kind==='reader'&&this.watchedRows?.some(r=>r.at===d.at&&r.project===d.project&&r.activity?.device===d.activity.device&&r.activity.channel===d.activity.channel);
  }
  unwatch(){
    this.watchedRows=null;this.watching=null;clearInterval(this.watchClock);this.watchClock=0;this.notice();
  }
  async readLive(){
    const handle=this.watching;
    if(!handle||this.closed||this.busy||this.demoing||this.dialog.open||document.hidden)return;
    this.busy=true;
    try{
      const file=await handle.getFile();
      if(file.lastModified<=this.handleTime)return;
      if(file.size>MAX_REPORT_BYTES)throw Error('size');
      const rows=this.localRows(parseReport(await file.text()));
      if(handle!==this.watching||this.closed||this.demoing)return;
      this.keepDraft();const changed=await this.ingest(rows,'device');this.handleTime=file.lastModified;this.watchedRows=rows;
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
  linking(){
    const tr=this.tr;
    this.modal(tr('Grok 用量設定','Grok usage settings'),'<p>'+tr('請跟帳戶顯示的計劃和模型設定。相同名稱、登入方式或訂閱優惠，未必代表所有模型共用同一額度。','Check the plan and model displayed on your accounts. A linked subscription alone does not prove that all models share one allowance.')+'</p>'+
      '<form data-form="link"><select name="link" aria-label="Grok">'+[['unknown',tr('仍未核實','Unverified')],['shared',tr('此模型跟 Grok 共用','This model shares Grok usage')],['separate',tr('分開額度','Separate quotas')]].map(([id,n])=>opt(id,n,this.data.link===id)).join('')+'</select><p class="hint">'+tr('共用時只讀兩組中較新的回報。原有兩份回報會保留，不會相加。','Sharing shows the most recent report in both rooms. Stored reports stay separate and are never added together.')+'</p><button type="submit" class="primary">'+tr('儲存設定','Save setting')+'</button></form>');
  }
  record(id){
    const tr=this.tr;
    this.modal(tr('登記實測','Log benchmark'),'<form data-form="score"><label>'+tr('組別','Team')+'<select name="team">'+this.teamOptions(id)+'</select></label>'+
      '<label>'+tr('測試名稱（同題用同名）','Benchmark (reuse the same name)')+'<input name="benchmark" required maxlength="100" list="benchmarks" placeholder="'+tr('例如 出處核對 v1','e.g. Citation checks v1')+'"></label><datalist id="benchmarks">'+[...new Set(this.data.checks.map(c=>c.benchmark))].map(s=>opt(s,s,false)).join('')+'</datalist>'+
      '<div class="pair"><label>'+tr('檢查總數','Total checks')+'<input name="total" required min="1" max="100000" type="number"></label><label>'+tr('通過項數','Passed')+'<input name="passed" required min="0" type="number"></label></div>'+
      '<label>'+tr('所需分鐘（選填）','Elapsed minutes (optional)')+'<input type="number" name="time" min=".001" step="any"></label>'+
      '<label>'+tr('首次驗收','First review')+'<select name="accepted" required>'+opt('',tr('請選擇','Select'),true)+opt('yes',tr('通過','Accepted'),false)+opt('no',tr('需要修訂','Needs changes'),false)+'</select></label>'+
      '<label>'+tr('驗收依據','Evidence')+'<textarea name="note" required maxlength="350" rows="2" placeholder="'+tr('測試輸出、資料來源或人工核對紀錄','Test output, source or review record')+'"></textarea></label>'+
      '<button type="submit" class="primary">'+tr('登記','Save')+'</button></form>');
  }
  rubric(){
    const tr=this.tr;
    const text=tr('每組用相同輸入、相同工具權限和時間上限，各跑 3 次。預先定好每個檢查點的通過條件，隱藏組別名稱再驗收。','Use identical inputs, access and time limits. Run each task three times. Define pass conditions in advance and review anonymously.');
    const tests=tr('A · 資料核對 v1\n同一份原始資料列出 5 個可驗證說法。每條核對原文是否支持、定位是否準確，共 10 項。\n\nB · 程式修正 v1\n同一份小型程式和 10 個已定測試，記錄通過數和首次驗收。另記有否引入回歸。\n\nC · 交接簡報 v1\n同一份訪談製作一頁摘要。逐項核對 5 個重點、2 個數字、2 個來源和 1 個未決問題。\n\nD · 視覺提案 v1\n用同一份素材交兩款版面。每款逐項檢查尺寸、必要文字、文字可讀性、版面越界和素材來源。','A · Source check v1\nFive claims. Check source support and exact location for each, ten checks.\n\nB · Bug fix v1\nSame small project, ten fixed tests. Count passes, first-try acceptance and regressions.\n\nC · Briefing v1\nSame interview, one page. Check five key points, two figures, two references and one unresolved issue.\n\nD · Visual study v1\nUse the same assets for two layouts. Check size, required text, legibility, overflow and provenance for each.');
    this.textModal(tr('同題測試','Matched tests'),text+'\n\n'+tests,tr('呢份係測試設計。成績由驗收紀錄產生。','These are test designs. Only logged results are scored.'));
  }
  about(){
    const tr=this.tr;
    this.modal(tr('點樣理解辦公室？','Reading the office'),'<p>'+tr('組長工作時會返埋位，確認休息先去休息室。未回報、回報過時或只有近期活動時，會企喺房門旁邊。其他電腦嘅工作需要獨立回報。','Leads work at their desks. Only confirmed idle leads visit the lounge. Unknown, stale or recent-only activity keeps them at their door. Other devices require separate reports.')+'</p><p>'+
      tr('房間數字係項目回報的子代理人數，不包括組長。空白表示未知，0 代表已確認無助手。相同組別、相同 ID 只計一次。30 分鐘後名單會移到上次回報。','Room counts exclude leads. A dash means unknown, zero means confirmed empty. Each ID counts once per team. Rosters age out after 30 minutes.')+'</p><p>'+
      tr('工作卡要收到執行方回覆先確認開工。建立卡、複製文字、角色移動都不會自動向外部 AI 發送指令。','Confirm start only after the tool replies. Creating a card, copying text or moving an avatar never sends a task automatically.')+'</p><p>'+
      tr('配額只跟來源和時間，過重設時間後要更新。技能清單表示可用功能，能力要用同題檢查結果衡量。','Quotas follow dated reports and expire at reset. Skills describe available tools. Compare ability with matched evaluations.')+'</p><p>'+
      tr('拖動轉向，按住 Shift 拖動平移。瀏覽器會保留加密記錄，清除網站資料前請做備份。','Drag to rotate, Shift-drag to pan. Back up the encrypted records before clearing site data.')+'</p>'+btn('data',tr('回報與連接','Reports & data'),'data','quiet'));
  }
  taskDialog(id){
    const tr=this.tr,j=this.data.tasks.find(x=>x.id===id);if(!j)return;
    const done=['approved','closed'].includes(j.stage);
    const handoff=[tr('項目 · ','Project · ')+j.project,j.brief,'',tr('請回覆接單狀態、實際新增子代理數目（未知請寫未知）、交付成果及驗收依據。','Report start status, actual additional agents (unknown if unavailable), deliverables and verification evidence.')].join('\n');
    const link=this.demoing?null:draftUrl(j.channel,handoff);
    const app=j.team==='openai'?tr('ChatGPT 桌面版','ChatGPT desktop'):'Cursor';
    this.modal(j.channel+' · '+this.pick(STAGES[j.stage]),'<h3>'+h(j.project)+'</h3><textarea id="copyBox" readonly rows="5" aria-label="'+tr('交接內容','Handoff')+'">'+h(handoff)+'</textarea>'+
      '<div class="actions">'+btn('copyBox',tr('複製指令','Copy brief'),'copy','quiet')+
      (link&&!done?btn('openDraft',tr('開啟','Open in ')+app+tr('草稿',''),'edit','quiet',j.id):'')+
      (['draft','redo'].includes(j.stage)?btn('start',tr('已收到開工回覆','Confirm started'),'check','primary',id):'')+'</div>'+
      (link&&!done?'<p class="hint">'+tr('裝置連結會將文字預填到已安裝的 App。請核對工作區、模式和模型後自行送出。','The device link prefills your installed app. Check the workspace, mode and model before sending.')+'</p>':'')+
      (!done&&j.stage!=='review'?'<p class="hint">'+tr('將指令貼到相應 AI。對方確認執行後，才會顯示工作中。','Paste into the selected tool. Mark started only after confirmation.')+'</p>':'')+
      (['review','approved','closed'].includes(j.stage)?'<div class="panel"><strong>'+tr('成果及依據','Result & evidence')+'</strong><p class="pre">'+h(j.result||'—')+'</p></div>':
      '<form data-form="submit-result" data-id="'+h(id)+'"><label>'+tr('登記實際成果及驗收依據','Record actual output and evidence')+'<textarea name="result" rows="3" maxlength="1800" required>'+h(j.result)+'</textarea></label><button type="submit" class="quiet">'+tr('交畀我批核','Submit for approval')+'</button></form>')+
      '<div class="actions">'+(j.stage==='review'?btn('approved',tr('批核成果','Approve'),'check','primary',id)+btn('redo',tr('要求修訂','Request revision'),'edit','quiet',id):'')+
      (done?btn('removeTask',tr('移除記錄','Delete card'),'trash','link',id):btn('closed',tr('取消工作卡','Cancel card'),'','link',id))+
      (j.stage==='approved'?btn('record',tr('登記實測','Log test'),'chart','quiet',j.team):'')+
      btn('pass',tr('交下一組','Pass to a team'),'right','quiet',j.id)+'</div>');
  }

  pass(id){
    const tr=this.tr;
    this.modal(tr('交下一組','Pass to another team'),'<p>'+tr('保留原卡，將項目、指令和已有成果帶到新草稿。請核對內容再建立新卡。','Keep the current card. Bring the project, instructions and result into a new draft for review.')+'</p><form data-form="pass" data-id="'+h(id)+'"><label>'+tr('接手組長','Next lead')+'<select name="nextTeam">'+this.teamOptions('openai')+'</select></label><button type="submit" class="primary">'+tr('準備草稿','Prepare draft')+'</button></form>');
  }
  async transition(id,stage,result){
    const data=structuredClone(this.data),j=data.tasks.find(x=>x.id===id);
    const allowed={draft:['work','review','closed'],work:['review','closed'],review:['approved','redo','closed'],redo:['work','review','closed']};
    if(!j||!allowed[j.stage]?.includes(stage))throw Error('transition');
    j.stage=stage;j.at=now();
    if(result!=null)j.result=result;
    task(j);await this.save(data);this.keepDraft();this.render();this.taskDialog(id);
  }
  async change(el){
    if(el.id==='projectFilter'){
      this.keepDraft();this.filter=el.value;this.called='';this.render(true);return;
    }
    if(el.id==='workState'){this.quickFields();return;}
    if(el.id==='manualTeam'){this.manual(el.value);return;}
    if(el.dataset.toggle){this.$(el.dataset.toggle).hidden=!el.checked;this.disableHidden();return;}
    if(el.id==='file'){
      const file=el.files?.[0];el.value='';
      if(file)await this.pickFile(file,this.fileMode==='backup');return;
    }
  }
  async submit(form){
    const tr=this.tr,fd=new FormData(form),get=n=>String(fd.get(n)??'').trim();
    const action=form.dataset.form;
    if(action==='paste'){
      const text=get('json');const rows=text.startsWith('RS1.')?await this.vault.receive(text):parseReport(text);
      if(!this.closed&&form.isConnected&&this.dialog.open)this.preview(rows);return;
    }
    if(action==='quick'){await this.saveQuick(get,form);return;}
    if(action==='brief'){
      if(this.data.tasks.length>=300){this.toast(tr('請先備份並移除舊交接卡。','Back up and remove old handoffs first.'));return;}
      const id=crypto.randomUUID();
      const entry=task({id,team:this.called,channel:get('channel'),project:get('project'),brief:get('brief'),at:now(),stage:'draft'});
      await this.save({...this.data,tasks:[entry,...this.data.tasks]});
      delete this.drafts[this.called];this.called='';this.tab='tasks';
      if(this.filter&&this.filter!==entry.project)this.filter=entry.project;
      this.render();this.taskDialog(id);return;
    }
    if(action==='submit-result'){
      if(!get('result'))throw Error('blank');
      return this.transition(form.dataset.id,'review',get('result'));
    }
    if(action==='pass'){
      const origin=this.data.tasks.find(x=>x.id===form.dataset.id),next=get('nextTeam');
      if(!origin||!has(TEAM,next))throw Error('handoff');
      this.keepDraft();
      const text=[tr('由 ','From ')+origin.channel+tr(' 交接',''),origin.brief,origin.result?tr('已有成果 · ','Previous output · ')+origin.result:'',tr('下一步','Next step')+' — '].filter(Boolean).join('\n\n');
      if(this.drafts[next]?.text?.trim())this.toast(tr('請先完成這位組長現有的草稿。','Finish the existing draft for this lead first.'));
      else{
        this.called='';this.drafts[next]={project:origin.project,text:limit(text,3495)};
        this.dialog.close();this.call(next);this.$('briefForm').elements.brief.focus({preventScroll:true});
        if(text.length>3495)this.toast(tr('內容過長，草稿只帶入首段，請核對。','Draft shortened. Check the original card.'));
      }
      return;
    }
    if(action==='score'){
      const check={benchmark:get('benchmark'),total:+get('total'),passed:+get('passed'),minutes:get('time')?+get('time'):null,accepted:get('accepted')==='yes',note:get('note')};
      if(!check.note)throw Error('note');
      await this.ingest([{team:get('team'),at:now(),check}]);this.tab='scores';
    }
    if(action==='link'){
      if(!['unknown','separate','shared'].includes(get('link')))throw Error('link');
      await this.save({...this.data,link:get('link')});
    }
    if(action==='manual'){
      const id=get('team'),r={team:id,at:now()};
      if(get('plan')&&get('plan')!==this.data.plans[id]?.name)r.plan=get('plan');
      if(fd.has('hasQuota')){
        const q={};
        if(get('pct')!=='')q.usedPct=+get('pct');
        if(get('used')!==''||get('cap')!==''){
          if(!get('used')||!get('cap'))throw Error('incomplete');
          q.used=+get('used');q.limit=+get('cap');q.unit=get('unit')||tr('單位','units');
        }
        if(get('minutes'))q.minutes=+get('minutes');
        if(get('reset'))q.reset=new Date(get('reset')+'+08:00').toISOString();
        r.quota=q;
      }
      if(fd.has('hasSkills'))r.skills=get('skills').split('\n').map(s=>s.trim()).filter(Boolean);
      if(fd.has('hasRoster')){
        r.project=get('project');r.lead=get('lead');
        if(get('rosterDevice'))r.rosterDevice=get('rosterDevice');
        if(fd.has('known')){
          r.workers=[...this.root.querySelectorAll('#workerRows .worker')].map(line=>{
            const field=name=>line.querySelector('[name="'+name+'"]');
            const id=field('wid').value.trim(),role=field('role').value.trim();
            return {id,label:field('role').dataset.label||id,role,state:field('duty').value};
          });
        }
      }
      if(Object.keys(r).length===2){this.toast(tr('未有新資料，請勾選已核實的欄位。','Check the fields you have verified.'));return;}
      await this.ingest([r]);
    }
    this.keepDraft();this.dialog.close();this.render();this.toast(tr('已儲存','Saved'));
  }
  async action(action,id,button){
    const tr=this.tr,$=this.$;
    if(['rotate','pause','home','plus','minus','wing'].includes(action)){this.stage?.control(action);this.controls();return;}
    switch(action){
      case 'full':if(document.fullscreenElement)await document.exitFullscreen();else await $('scene').requestFullscreen();return;
      case 'close':this.dialog.close();return;
      case 'leave':this.leave();return;
      case 'call':this.call(id);return;
      case 'station':this.stationPanel(id);return;
      case 'choose':this.dialog.close();this.call(id);$('briefForm')?.elements.brief.focus({preventScroll:true});return;
      case 'new':this.choose();return;
      case 'details':this.details(id);return;
      case 'manual':this.manual(id);return;
      case 'editRoster':{const r=this.data.rosters[+id];this.manual(r.team,r);return;}
      case 'request':this.request(id);return;
      case 'record':this.record(id);return;
      case 'rubric':this.rubric();return;
      case 'about':this.about();return;
      case 'browse':this.hooks.browse();return;
      case 'logout':await this.vault.flush();this.hooks.logout();return;
      case 'activity':this.activityPanel();return;
      case 'quick':this.quick(id);return;
      case 'shareReports':await this.shareReports();return;
      case 'data':this.dataPanel();return;
      case 'readInbox':await this.readInbox();return;
      case 'inbox':if(!this.closed&&!this.warning&&!this.demoing&&this.incoming)this.preview(this.incoming);return;
      case 'link':this.linking();return;
      case 'tab':this.tab=id;this.bottom();this.root.querySelector('#tabs [data-id="'+id+'"]')?.focus({preventScroll:true});return;
      case 'demo':{
        this.unwatch();this.dialog.close();this.mode=this.demoing?'mine':'demo';
        this.demo=this.demoing?sample(this.en):null;this.called='';this.filter='';this.drafts={};this.draftChannel={};this.tab='tasks';
        this.render(true);return;
      }
      case 'task':this.taskDialog(id);return;
      case 'pass':this.pass(id);return;
      case 'openDraft':{
        const j=this.data.tasks.find(x=>x.id===id);
        const url=j&&!this.demoing&&draftUrl(j.channel,$('copyBox').value);
        if(!url)throw Error('no-draft');
        const a=document.createElement('a');a.href=url;a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.click();
        this.toast(tr('請在 App 檢查草稿。未能開啟可改用複製指令。','Review the draft in the app. If it does not open, copy the brief.'));
        return;
      }
      case 'start':return this.transition(id,'work');
      case 'approved':case 'redo':case 'closed':return this.transition(id,action);
      case 'removeTask':case 'removeCheck':case 'forgetRoster':case 'forgetDevice':
        this.modal(tr('確認移除這項記錄？','Remove this entry?'),'<p>'+tr('只會改動此辦公室的資料。','This only affects this office.')+'</p><div class="actions">'+btn('delete',tr('確認移除','Remove'),'trash','primary',action+'|'+id)+btn('close',tr('取消','Cancel'),'','quiet')+'</div>');return;
      case 'delete':{
        const data=structuredClone(this.data),kind=id.split('|')[0],index=id.slice(kind.length+1);
        if(kind==='removeTask')data.tasks=data.tasks.filter(j=>j.id!==index);
        if(kind==='removeCheck')data.checks.splice(+index,1);
        if(kind==='forgetRoster')data.rosters.splice(+index,1);
        if(kind==='forgetDevice')data.activity.splice(+index,1);
        await this.save(data);this.dialog.close();this.keepDraft();this.render();return;
      }
      case 'addWorker':{
        if($('workerRows').children.length>=100)throw Error('max');
        $('workerRows').insertAdjacentHTML('beforeend',this.workerLine());
        $('workerRows').lastElementChild.querySelector('input').focus();return;
      }
      case 'minusWorker':button.closest('.worker').remove();return;
      case 'copyBox':{
        const el=$('copyBox');el.select();
        try{await navigator.clipboard.writeText(el.value);this.toast(tr('已複製，未送出。','Copied. Nothing was sent.'));}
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
        if(this.demoing||!this.pending)return;
        const {rows,handle}=this.pending;
        const n=await this.ingest(rows,handle?'device':'file');
        if(handle){
          this.unwatch();this.watching=handle;this.watchedRows=rows;this.watchClock=setInterval(()=>this.readLive(),20000);
        }
        this.keepDraft();this.dialog.close();this.render();this.toast(tr('已更新 ','Updated ')+n+tr(' 項',' fields'));return;
      }
      case 'backup':return this.download();
      case 'applyBackup':{
        if(this.demoing||!this.backup)return;
        this.unwatch();await this.save(this.backup);this.filter='';this.called='';this.drafts={};this.dialog.close();this.render(true);return;
      }
    }
  }
  destroy(){
    this.closed=true;this.unwatch();clearInterval(this.clock);clearTimeout(this.toastClock);
    this.stage?.destroy();this.dialog.close();this.root.replaceChildren();
    this.incoming=null;this.state=null;this.demo=null;this.pending=null;this.backup=null;this.drafts={};
  }
}

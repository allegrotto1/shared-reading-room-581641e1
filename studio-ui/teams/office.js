// Local animation only. These are seats on the model, not account observations.
import {TEAMS,TEAM,MACHINES} from './core.js?v=29grok1';
import {esc,btn,ibtn,portrait} from './ui.js?v=29refresh1';

export function makeCast(){
  const seats=(group,n,device)=>Array.from({length:n},(_,i)=>({
    id:(device||group)+'-'+i,state:'work',device
  }));
  return TEAMS.map(({id})=>{
    const stations=id==='openai'?Object.entries(MACHINES).map(([device,title])=>({device,title,state:'work'})):[];
    const members=[...seats(id,3),...stations.flatMap(({device})=>seats(id,8,device))];
    return {id,status:'work',known:true,stations,members};
  });
}

export async function mount(el,view,{signal,logout}){
  const root=el.attachShadow({mode:'open'});
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';
  sheet.href=new URL('office.css?v=30lounge1',import.meta.url);
  const ready=new Promise((resolve,reject)=>{sheet.onload=resolve;sheet.onerror=reject;});
  root.append(sheet);
  await ready;
  if(signal.aborted)return;
  const $=id=>root.getElementById(id);
  const tr=(zh,en)=>view.english?en:zh;
  const cast=makeCast();
  const shell=document.createElement('div');
  shell.innerHTML=`<header><h1></h1><span id="mode"></span></header>
  <div class="layout">
    <div class="scene" id="scene">
      <div id="metrics"><strong id="viewTitle" aria-live="polite"></strong><span id="caption"></span></div>
      <div id="viewport" class="viewport">
        <canvas aria-hidden="true"></canvas>
        <div id="labels"></div>
        <div id="fallback" hidden></div>
      </div>
      <div id="controls"></div>
    </div>
    <aside id="side"><h2></h2><div id="roster"></div></aside>
  </div>
  <footer id="foot"></footer>`;
  root.append(shell);
  const scene=$('scene'),viewport=$('viewport');
  const stations=cast.find(r=>r.id==='openai').stations;
  const teams=TEAMS.map(t=>`<button type="button" data-room="${t.id}" data-do="details" data-id="${t.id}" style="--tone:${t.tint}"><i></i>${esc(t.short)}</button>`);
  const machines=stations.map(s=>`<button type="button" class="bayTag" data-room="${s.device}" data-do="station" data-id="${s.device}">${s.title}</button>`);
  $('labels').innerHTML=teams.concat(machines).join('');
  let stage=null,selection='',flat=false;

  let activity={working:0,chatting:0,walking:0};
  function updateTitle(counts=activity){
    activity=counts;
    const {working,chatting,walking}=counts;
    const away=chatting+walking;
    const lounge=tr('休息室','Lounge');
    const selected=TEAM[selection]?.name||(MACHINES[selection]?'Codex · '+MACHINES[selection]:selection==='wing'?'Codex':'');
    const overview=away?tr(`${working} 人工作 · ${away} 人小休`,`${working} working · ${away} on break`):tr('全員工作中','Everyone at work');
    const inLounge=chatting>1?tr(` · ${chatting} 人吹水中`,` · ${chatting} chatting`):'';
    $('viewTitle').textContent=selection==='lounge'?lounge+inLounge:selected||overview;
  }

  function controls(){
    updateTitle();
    $('caption').textContent=tr('模擬動畫','Simulation');
    for(const b of root.querySelectorAll('#roster button')){
      b.setAttribute('aria-pressed',String(b.dataset.id===selection));
    }
    const target=$('controls'),focus=target.contains(root.activeElement)?root.activeElement.dataset.do:null;
    const pause=ibtn('pause',stage?.paused?tr('播放動畫','Play animation'):tr('暫停動畫','Pause animation'),stage?.paused?'play':'pause');
    const full=document.fullscreenEnabled?ibtn('full',document.fullscreenElement?tr('離開全螢幕','Exit full screen'):tr('全螢幕','Full screen'),'expand'):'';
    const wing=selection?btn('home',tr('全景','Overview'),'','wideView'):btn('wing','Codex','','wideView');
    const lounge=selection?'':btn('lounge',tr('休息室','Lounge'),'','wideView');
    const tools=stage?wing+lounge+pause+ibtn('rotate',tr('旋轉視角','Rotate'),'rotate')+
      ibtn('minus',tr('縮小','Zoom out'),'minus')+ibtn('plus',tr('放大','Zoom in'),'plus')+
      ibtn('home',tr('重設視角','Reset view'),'reset')+full:'';
    target.innerHTML=stage?`<small>${tr('拖動旋轉 · 撳房間拉近','Drag to rotate · Select a room to zoom in')}</small><div class="tools">${tools}</div>`:'';
    if(focus)(target.querySelector('[data-do="'+focus+'"]')||target.querySelector('.wideView'))?.focus({preventScroll:true});
  }

  function update(next){
    view=next;
    el.classList.toggle('light',!view.night);
    root.querySelector('h1').textContent=tr('AI 團隊辦公室','AI Team Office');
    $('mode').textContent=tr('5 組 · 3 個 Codex 工作區','5 teams · 3 Codex workspaces');
    root.querySelector('h2').textContent=tr('團隊分工','Team roles');
    const working=tr('工作中','Working');
    for(const b of $('labels').children){
      const id=b.dataset.id,name=TEAM[id]?.name||'Codex · '+MACHINES[id];
      b.setAttribute('aria-label',tr('拉近查看 ','Zoom in on ')+name);
    }
    $('roster').innerHTML=TEAMS.map(t=>{
      const content=portrait(t)+`<span class="teamtext"><strong>${esc(t.name)}</strong><small>${esc(t.job[Number(view.english)])}</small></span><span class="working">${working}</span>`;
      return flat?`<div class="team">${content}</div>`:`<button type="button" class="team" data-do="details" data-id="${t.id}">${content}</button>`;
    }).join('');
    $('foot').innerHTML=btn('logout',tr('登出','Sign out'),'exit','link');
    if(flat){
      $('fallback').innerHTML=`<div class="machineRow">${stations.map(s=>'<b>Codex · '+s.title+'</b>').join('')}</div>`+
        TEAMS.map(t=>`<div data-team="${t.id}">${portrait(t)}<b>${esc(t.short)}</b><small>${working}</small></div>`).join('')+
        `<div class="lounge">${tr('休息室','Lounge')}</div>`;
    }
    stage?.sync(cast,'',view.night);
    controls();
  }

  function focusRoom(id){
    if(!stage)return;
    if(selection===id){selection='';stage.control('home');}
    else{selection=id;stage.lookAtDesk(id);}
    controls();
    if(!document.fullscreenElement&&scene.getBoundingClientRect().top<0){
      scene.scrollIntoView({block:'center',behavior:'instant'});
    }
  }
  function fallback(){
    if(signal.aborted||flat)return;
    flat=true;selection='';
    stage?.destroy();stage=null;
    viewport.querySelector('canvas').hidden=true;
    $('labels').hidden=true;
    $('fallback').hidden=false;
    scene.dataset.ready='flat';
    update(view);
  }
  root.addEventListener('click',async event=>{
    const button=event.target.closest('[data-do]');
    if(!button)return;
    const {do:action,id}=button.dataset;
    if(action==='logout'){logout();return;}
    if(action==='lounge'){focusRoom('lounge');return;}
    if(action==='details'||action==='station'){focusRoom(id);return;}
    if(action==='full'){
      try{if(document.fullscreenElement)await document.exitFullscreen();else await scene.requestFullscreen();}
      catch{controls();}
      return;
    }
    if(action==='wing'||action==='home')selection=action==='wing'?'wing':'';
    stage?.control(action);
    controls();
  },{signal});
  document.addEventListener('fullscreenchange',controls,{signal});
  signal.addEventListener('abort',()=>{stage?.destroy();stage=null;root.replaceChildren();},{once:true});
  update(view);
  try{
    const {Floor}=await import('./stage.js?v=30lounge1');
    if(signal.aborted)return;
    stage=new Floor(viewport,(id,worker,device)=>focusRoom(device||id),updateTitle);
    stage.sync(cast,'',view.night);
    viewport.querySelector('canvas').addEventListener('webglcontextlost',fallback,{once:true,signal});
    scene.dataset.ready='3d';
    controls();
  }catch{fallback();}
  return {update};
}

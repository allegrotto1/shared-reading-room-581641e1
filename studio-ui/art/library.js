import {PIN,SOURCE,LEADS,MEDIA,STYLE_NAMES,loadPack,unpack,query,promptFor} from './model.js?v=28team4';
import {libraryStore} from './private.js?v=28team4';
const pageSize=32;
const blank=()=>({tab:'all',category:-1,media:-1,q:'',sort:'featured'});
const fmt=n=>n.toLocaleString('en-US');
const chars={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const h=x=>String(x??'').replace(/[&<>"']/g,m=>chars[m]);
const glyphs={
 back:'M20 12H4m7-7-7 7 7 7',next:'M4 12h16m-7-7 7 7-7 7',close:'m6 6 12 12M18 6 6 18',
 saved:'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 link:'M7 17 18 6H8m10 0v10',copy:'M9 9h11v12H9zM4 15V3h11',
 reset:'M4 4v6h6M4 10a8.4 8.4 0 1 1 1.4 7',play:'M6 3v18l14-9Z',pause:'M8 5v14M16 5v14',
 exit:'M10 4H4v16h6m6-12 4 4-4 4m4-4H9',
 art:'M3 4h18v16H3zM3 16l6-6 7 7 3-3 2 2M17 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
 pages:'M12 21 3 18V4l9 3 9-3v14l-9 3Zm0 0V7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 dial:'M2 12a10 4 0 1 0 20 0 10 4 0 1 0-20 0M12 2c-5 0-5 20 0 20s5-20 0-20Z'
};
function icon(key){
  return '<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[key]+'"/></svg>';
}
function a(url,text,cls=''){
  return '<a class="'+cls+'" target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer" href="'+h(url)+'">'+h(text)+icon('link')+'</a>';
}
function option(id,name){return '<option value="'+h(id)+'">'+h(name)+'</option>';}
function pressed(active){return ' aria-pressed="'+String(Boolean(active))+'"';}
function dot(c){return '<i class="dot" style="--ink:'+h(c.swatch)+'"></i>';}
function shortcut(action,name,mark,id=''){
  return '<button class="round" data-act="'+action+'" title="'+h(name)+'" aria-label="'+h(name)+'"'+(id?' id="'+id+'"':'')+'>'+icon(mark)+'</button>';
}
// Keep notes inert. Only a few text styles are recognised, no raw links, HTML or embeds.
function formatNote(text){
  const inline=s=>h(s).replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
    .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>');
  let code=false,out='',rows=[];
  const flush=()=>{
    if(!rows.length)return;
    out+='<div class="table"><table>'+rows.map((row,index)=>{
      const tag=index?'td':'th';
      return '<tr>'+row.map(x=>'<'+tag+'>'+inline(x.trim())+'</'+tag+'>').join('')+'</tr>';
    }).join('')+'</table></div>';rows=[];
  };
  for(const s of text.split(/\r?\n/)){
    if(!code&&/^\|.*\|\s*$/.test(s)){
      if(!/^\|[\s:|\-]+\|\s*$/.test(s))rows.push(s.trim().slice(1,-1).split('|'));
      continue;
    }
    flush();
    if(/^ *\x60{3}/.test(s)){out+=code?'</pre>':'<pre>';code=!code;continue;}
    if(code){out+=h(s)+'\n';continue;}
    if(!s.trim())continue;
    if(/^#\s/.test(s)){out+='<h3>'+inline(s.slice(2))+'</h3>';continue;}
    if(/^#{2,6}\s/.test(s)){out+='<h4>'+inline(s.replace(/^#+\s*/,''))+'</h4>';continue;}
    if(/^----*\s*$/.test(s)){out+='<hr>';continue;}
    out+='<p>'+inline(s.replace(/^\s*[-*] /,'• '))+'</p>';
  }
  flush();if(code)out+='</pre>';
  return out;
}
class Library {
  constructor(root,data,vault,view,hooks){
    this.root=root;this.data=data;this.vault=vault;this.hooks=hooks;this.signal=hooks.signal;
    this.$=id=>root.getElementById(id);this.tr=(zh,en)=>this.view.english?en:zh;this.view=view;
    this.filters=blank();this.page=0;this.saved=new Set();this.images=true;this.team='openai';
    this.pending=Promise.resolve();this.volatile=false;this.failed=new Set();this.notes=null;
  }
  async start(){
    try{
      const prefs=await this.vault.load();
      this.saved=new Set(prefs.ids.filter(id=>this.data.byId.has(id)));this.images=prefs.images;
    }catch{this.volatile=true;this.images=false;}
    if(this.signal.aborted)return;
    this.root.addEventListener('click',event=>this.click(event),{signal:this.signal});
    this.root.addEventListener('input',event=>{
      if(event.target.id==='artQuery'){this.filters.q=event.target.value;this.filter();}
    },{signal:this.signal});
    this.root.addEventListener('change',event=>{
      const el=event.target;
      if(el.id==='artMedia'){this.filters.media=Number(el.value);this.filter();}
      if(el.id==='artSort'){this.filters.sort=el.value;this.filter();}
      if(el.id==='artTeam')this.team=el.value;
      if(el.id==='jump')this.turn(Number(el.value)-1);
    },{signal:this.signal});
    this.root.addEventListener('error',event=>{
      if(!event.target.classList?.contains('preview'))return;
      const el=event.target;
      this.failed.add(el.src);
      const holder=el.closest('.picture');
      if(holder)holder.classList.add('missing');
      el.remove();
    },{capture:true,signal:this.signal});
    this.signal.addEventListener('abort',()=>{clearTimeout(this.timer);this.$('detail')?.close();},{once:true});
    this.shell();this.localize();
    const ref=this.hooks.initialRef;
    if(ref){
      const found=this.data.byId.get(ref)||this.data.entries.find(e=>e.ref&&e.ref.toLowerCase()===ref.toLowerCase());
      if(found)this.open(found.id);
      else {this.hooks.clearRef();this.message(this.tr('呢個編號唔喺目前嘅美術庫。','This reference is not in the current library.'));}
    }
    try{
      const mod=await import('./viewer.js?v=art2');
      if(this.signal.aborted)return;
      this.scene=mod.galleryView(this.$('pot'),this.data.categories,this.signal,i=>this.select(i),()=>this.poster());
      this.scene.select(this.filters.category);
      this.$('stage').dataset.mode='interactive';
      this.stageLabel();
    }catch{if(!this.signal.aborted)this.poster();}
  }
  poster(){this.scene=null;this.$('stage').dataset.mode='poster';this.stageLabel();}
  update(view){
    const translated=this.view.english!==view.english;
    this.view=view;
    if(translated&&this.$('intro'))this.localize();
  }
  shell(){
    const main=document.createElement('div');main.id='art';
    main.innerHTML='<section id="intro">'+
      '<div class="intro-copy"><div class="kicker"><span></span>STUDIO &nbsp;/&nbsp; ART LIBRARY</div>'+
        '<h1 id="artTitle"></h1><div id="totals"></div>'+
        '<div class="lesson"><b id="technique"></b><p id="hint"></p></div>'+
        '<div class="commands"><button id="back" data-act="back"></button><button id="logout" data-act="logout"></button></div></div>'+
      '<div id="stage"><img alt="" class="poster" src="'+h(new URL('./cover.webp?v=art1',import.meta.url).href)+'">'+
        '<canvas tabindex="0" id="pot"></canvas><div class="transport" id="transport"></div></div>'+
      '</section><section id="browser"><div class="switchbar"><div id="views" role="group"></div>'+
        '<button id="images" data-act="images"></button></div>'+
        '<div id="filters"><div class="search">'+icon('search')+'<input type="search" id="artQuery" maxlength="180" autocomplete="off" spellcheck="false"></div>'+
        '<select id="artMedia"></select><select id="artSort"></select><select id="catSelect"></select></div>'+
      '<div id="categories" role="group"></div><div id="results" tabindex="-1"><p id="summary" role="status"></p>'+
        '<button data-act="clear" id="clear"></button></div><p id="storage" role="status" hidden></p>'+
      '<div id="works"></div><div id="paging"></div></section>'+
      '<footer id="credits"></footer><div id="toast" role="status" hidden></div><dialog id="detail" aria-labelledby="artName"></dialog>';
    this.root.append(main);
    this.$('catSelect').addEventListener('change',e=>this.select(+e.target.value),{signal:this.signal});
    this.$('detail').addEventListener('close',()=>{
      this.$('detail').replaceChildren();this.active=null;
      if(!this.signal.aborted)this.hooks.clearRef();
      if(this.filters.tab==='saved')this.render();
      const target=this.lastId&&this.root.querySelector('[data-act="open"][data-id="'+this.lastId+'"]');
      (target||this.$('results')).focus({preventScroll:true});
    },{signal:this.signal});
  }
  localize(){
    const t=this.tr,$=this.$,{entries,categories,people}=this.data;
    $('artTitle').textContent=t('美術庫','Art Library');
    $('totals').innerHTML=[[fmt(entries.length),t('個參考','references')],[fmt(people),t('位創作者','creators')],[categories.length,t('類風格','categories')]]
      .map(([n,label])=>'<span><strong>'+n+'</strong>'+label+'</span>').join('');
    $('back').innerHTML=icon('back')+t('AI 辦公室','AI office');
    $('logout').innerHTML=icon('exit')+t('登出','Sign out');
    $('views').setAttribute('aria-label',t('館藏','Library'));
    $('categories').setAttribute('aria-label',t('風格分類','Style categories'));
    $('artQuery').placeholder=t('搜尋創作者、風格、關鍵字或編號','Search artist, style, tag or ID');
    $('artQuery').setAttribute('aria-label',$('artQuery').placeholder);
    $('artMedia').setAttribute('aria-label',t('媒體','Media'));
    $('artMedia').innerHTML=option(-1,t('全部媒體','All media'))+MEDIA.map((pair,i)=>option(i,t(...pair))).join('');
    $('artSort').setAttribute('aria-label',t('排列方式','Sort by'));
    $('artSort').innerHTML=option('featured',t('精選優先','Featured first'))+option('likes',t('最多讚好','Most likes'))+option('recent',t('最新發表','Most recent'));
    $('catSelect').setAttribute('aria-label',t('風格分類','Style categories'));
    $('catSelect').innerHTML=option(-1,t('全部風格','All styles'))+categories.map((c,i)=>option(i,t(c.zh,c.en)+' · '+fmt(c.n))).join('');
    $('categories').innerHTML='<button data-act="category" data-id="-1">'+t('全部風格','All styles')+'</button>'+
      categories.map((c,i)=>'<button data-act="category" data-id="'+i+'" title="'+h(t(c.zh,c.en)+' · '+fmt(c.n))+'">'+dot(c)+h(t(c.zh,c.en))+'</button>').join('');
    $('clear').innerHTML=icon('reset')+t('重設','Reset');
    $('credits').innerHTML='<p>'+t('收藏只會加密儲存喺呢個瀏覽器。開啟預覽會向 GitHub 或 X 載入圖片。作品版權屬原創作者。','Bookmarks are encrypted in this browser. Previews load from GitHub or X. Artwork belongs to its creators.')+
      '</p><div>'+a(SOURCE+'/tree/'+PIN,'awesome-ai-art · '+PIN.slice(0,7))+a(new URL('./CREDITS.txt',import.meta.url).href,t('來源及授權','Credits'))+'</div>';
    this.render();
  }
  stageLabel(){
    const {category}=this.filters,t=this.tr,$=this.$,c=this.data.categories[category];
    const poster=$('stage').dataset.mode==='poster';
    $('pot').setAttribute('aria-label',t('茶壺材質示範。拖曳或用方向鍵旋轉，下方亦可選風格。','Teapot material study. Drag or use the arrow keys to rotate. Choose styles below.'));
    $('technique').textContent=c?String(category+1).padStart(2,'0')+'  /  '+t(STYLE_NAMES[category],c.name):t('一個茶壺，十二種畫法','One teapot, twelve techniques');
    $('hint').textContent=poster?t('裝置使用靜態封面。可用下方分類探索作品。','Static cover. Browse each style using the filters below.'):c?t(c.how,c.about):t('拖曳茶壺旋轉，點選色帶試睇一款風格。','Drag to turn the teapot. Choose a stripe to see one style.');
    if(!this.scene)return;
    const stop=this.scene.paused;
    $('transport').innerHTML='<span>'+icon('dial')+t('拖曳旋轉','Drag to turn')+'</span>'+
      shortcut('motion',stop?t('播放','Play'):t('暫停','Pause'),stop?'play':'pause','motion')+
      shortcut('home',t('重設茶壺','Reset teapot'),'reset','resetPot');
  }
  controls(){
    const $=this.$,t=this.tr,f=this.filters;
    const tabs=[['all','grid',t('全部參考','All references'),this.data.entries.length],
      ['notes','pages',t('作品拆解','Breakdowns'),34],['saved','saved',t('我的收藏','Bookmarks'),this.saved.size]];
    $('views').innerHTML=tabs.map(([tab,mark,name,n])=>'<button data-act="tab" data-id="'+tab+'"'+pressed(f.tab===tab)+'>'+icon(mark)+name+'<small>'+fmt(n)+'</small></button>').join('');
    $('images').innerHTML=icon('art')+t('外部預覽','External images')+'<i class="switch"></i>';
    $('images').setAttribute('aria-pressed',String(this.images));
    $('images').title=t('預覽來自 GitHub 或 X，關閉後只顯示分類色卡。','Fetch images from GitHub or X. Turn off to show category cards.');
    $('storage').hidden=!this.volatile;
    $('storage').textContent=this.volatile?t('未能儲存變更，今次嘅收藏只留喺呢個分頁。請重新載入檢查最新收藏。','Changes are in this tab only. Reload to check your latest saved bookmarks.'):'';
  }
  filter(){this.page=0;this.render();}
  select(index){
    this.filters.category=index;
    this.scene?.select(index);
    this.filter();
  }
  render(){
    const f=this.filters,$=this.$,t=this.tr;
    this.controls();this.stageLabel();
    if($('artQuery').value!==f.q)$('artQuery').value=f.q;
    $('artMedia').value=f.media;$('artSort').value=f.sort;$('catSelect').value=f.category;
    for(const btn of $('categories').querySelectorAll('button'))btn.setAttribute('aria-pressed',String(+btn.dataset.id===f.category));
    this.results=query(this.data.entries,f,this.saved);
    this.pages=Math.ceil(this.results.length/pageSize);
    this.page=Math.max(0,Math.min(this.page,this.pages-1));
    this.startAt=this.page*pageSize;
    const n=this.results.length,end=Math.min(this.startAt+pageSize,n);
    const active=f.q.trim()||f.category>=0||f.media>=0||f.sort!=='featured'||f.tab!=='all';
    $('clear').hidden=!active;
    const cat=this.data.categories[f.category];
    const title=cat?t(cat.zh,cat.en):f.tab==='saved'?t('我的收藏','Bookmarks'):f.tab==='notes'?t('作品拆解','Breakdowns'):t('全部風格','All styles');
    $('summary').innerHTML='<strong>'+h(title)+'</strong><span>'+fmt(n)+t(' 個參考',n===1?' reference':' references')+'</span>'+
      (n>pageSize?'<span>'+fmt(this.startAt+1)+'–'+fmt(end)+'</span>':'');
    $('works').innerHTML=n?this.results.slice(this.startAt,end).map(e=>this.card(e)).join(''):
      '<div class="empty">'+icon(f.tab==='saved'?'saved':'search')+'<h2>'+
      (f.tab==='saved'&&!this.saved.size?t('仲未有收藏','No bookmarks yet'):t('搵唔到符合條件嘅作品','No results for these filters'))+'</h2><p>'+
      (f.tab==='saved'&&!this.saved.size?t('選擇作品右上角嘅書籤，將靈感儲存喺呢個瀏覽器。','Use the bookmark on a reference to save it in this browser.'):t('試吓用少啲關鍵字，或者揀其他風格。','Try fewer keywords or choose another category.'))+
      '</p><button class="primary" data-act="clear">'+t('睇全部參考','All references')+'</button></div>';
    $('paging').hidden=this.pages<2;
    $('paging').innerHTML=this.pages<2?'':'<button data-act="previous"'+(this.page===0?' disabled':'')+'>'+icon('back')+t('上一頁','Previous')+'</button>'+
      '<label><select aria-label="'+t('跳至頁數','Go to page')+'" id="jump">'+Array.from({length:this.pages},(_,i)=>option(i+1,i+1)).join('')+'</select> / '+this.pages+'</label>'+
      '<button data-act="next"'+(this.page===this.pages-1?' disabled':'')+'>'+t('下一頁','Next')+icon('next')+'</button>';
    if($('jump'))$('jump').value=this.page+1;
  }
  turn(n){
    if(!Number.isInteger(n)||n<0||n>=this.pages||n===this.page)return;
    this.page=n;this.render();
    this.$('results').focus({preventScroll:true});this.$('results').scrollIntoView({behavior:'instant',block:'start'});
  }
  title(item){
    if(item.study)return this.tr(item.study.title,item.study.en);
    const c=this.data.categories[item.cat];
    return item.artist||this.tr(c.zh,c.en);
  }
  picture(item,large=false){
    const t=this.tr,c=this.data.categories[item.cat];
    const image=this.images&&item.cover&&!this.failed.has(item.cover);
    const note=!item.cover?t('只備筆記','Notes only'):!this.images?t('預覽已關閉','Previews off'):t('預覽暫時無法顯示','Preview unavailable');
    return '<div class="picture'+(image?'':' missing')+'" style="--swatch:'+h(c.swatch)+';--text:'+h(c.ink)+';--detail:'+h(c.accent)+'">'+
      '<div class="placeholder"><b>'+h(t(c.zh,c.en))+'</b><span>'+note+'</span></div>'+
      (image?'<img class="preview" crossorigin="anonymous" referrerpolicy="no-referrer" decoding="async" loading="'+(large?'eager':'lazy')+'" src="'+h(item.cover)+'" alt="'+h(this.title(item))+'">':'')+
      (!large&&item.ref?'<span class="badge">'+icon('pages')+h(item.ref)+'</span>':'')+'</div>';
  }
  saveButton(item){
    const saved=this.saved.has(item.id),t=this.tr;
    const label=saved?t('取消收藏','Remove bookmark'):t('收藏','Bookmark');
    return '<button data-act="save" class="bookmark round" data-id="'+item.id+'" aria-label="'+h(label+' · '+this.title(item))+'" title="'+label+'"'+pressed(saved)+'>'+icon('saved')+'</button>';
  }
  card(item){
    const t=this.tr,c=this.data.categories[item.cat],name=this.title(item),type=t(...MEDIA[item.media]);
    const caption=item.study&&item.artist?item.artist:item.date;
    return '<article class="card"><button data-act="open" data-id="'+item.id+'" class="work" aria-label="'+h(name+' · '+t(c.zh,c.en))+'">'+
      this.picture(item)+'<div class="card-copy"><span class="meta">'+dot(c)+h(t(c.zh,c.en))+'<em>'+type+'</em></span>'+
      '<b>'+h(name)+'</b><span class="caption">'+h(caption)+(item.likes!=null?'<span>♡ '+fmt(item.likes)+'</span>':'')+'</span></div></button>'+this.saveButton(item)+'</article>';
  }
  save(id){
    if(!this.data.byId.has(id))return;
    if(this.saved.has(id))this.saved.delete(id);else this.saved.add(id);
    this.persist();this.controls();
    if(this.filters.tab==='saved'&&!this.active){this.render();return;}
    let refocus=null;
    for(const btn of this.root.querySelectorAll('[data-act="save"][data-id="'+id+'"]')){
      const focused=btn===this.root.activeElement;
      const parent=btn.parentNode;btn.outerHTML=this.saveButton(this.data.byId.get(id));
      if(focused)refocus=parent.querySelector('[data-act="save"]');
    }
    refocus?.focus({preventScroll:true});
  }
  persist(){
    if(this.volatile)return;
    const ids=[...this.saved],images=this.images;
    this.pending=this.pending.then(async()=>{
      if(this.volatile)return;
      await this.vault.store(ids,images);
    }).catch(()=>{this.volatile=true;if(!this.signal.aborted)this.controls();});
  }
  async leave(fn){
    if(this.leaving)return;
    this.leaving=true;await this.pending;
    if(!this.signal.aborted)fn();
  }
  message(txt){
    if(this.$('detail').open){this.$('detailStatus').textContent=txt;return;}
    const toast=this.$('toast');toast.textContent=txt;toast.hidden=false;
    clearTimeout(this.timer);this.timer=setTimeout(()=>{toast.hidden=true;},2800);
  }
  open(id){
    const e=this.data.byId.get(id);
    if(!e)return;
    const t=this.tr,$=this.$,cat=this.data.categories[e.cat],d=e.study;
    const position=this.results.indexOf(e),dialog=$('detail');
    this.active=e;this.lastId=id;
    const media=t(...MEDIA[e.media]),title=this.title(e);
    const meta=[d?e.artist:'',e.date,e.likes==null?'':fmt(e.likes)+t(' 個讚好',' likes')].filter(Boolean);
    const tags=d?t(d.tags,d.traits):e.keywords;
    const assets=d?.assets||[];
    const links=(e.origin?a(e.origin,t('原作','Original')):'')+
      (e.demo?a(e.demo,t('參考網站','Website')):'')+
      (e.cover?a(e.cover,t('開啟預覽圖','Open preview')):'')+
      '<button data-act="share" class="share">'+icon('copy')+t('複製 Studio 連結','Copy Studio link')+'</button>'+
      '<input id="linkText" readonly hidden aria-label="'+t('作品連結','Studio link')+'"><span role="status" id="linkMsg"></span>';
    dialog.innerHTML='<div class="detailBar"><span>'+dot(cat)+h(t(cat.zh,cat.en))+' · '+media+'</span>'+
      '<div>'+this.saveButton(e)+shortcut('close',t('關閉','Close'),'close','closeArt')+'</div></div>'+
      '<div class="reading"><div class="columns"><div class="visual">'+this.picture(e,true)+
        '<div class="source">'+links+'</div>'+
        (assets.length?'<details id="assets"><summary>'+t('參考檔案','Reference files')+' · '+assets.length+'</summary><div class="files">'+
          assets.map(f=>a(SOURCE+'/blob/'+PIN+'/assets/'+encodeURIComponent(f),f)).join('')+'</div></details>':'')+'</div>'+
      '<section class="description"><h2 id="artName">'+h(title)+'</h2><p class="date">'+h(meta.join('  ·  '))+'</p>'+
      (tags?.length?'<div class="tags">'+tags.slice(0,15).map(s=>'<span>'+h(s)+'</span>').join('')+'</div>':'')+
      (d?.usage&&!this.view.english?'<p class="usage">'+h(d.usage)+'</p>':'')+
      (d?'<button class="read" data-act="notes" id="readNote">'+icon('pages')+t('閱讀作品拆解','Read breakdown')+' <small>'+t('繁 / 簡','Chinese')+'</small></button>':'')+
      '<section id="briefBox"><label for="artBrief">'+t('美術提案草稿','Art direction brief')+'</label>'+
      '<textarea id="artBrief" maxlength="3400" spellcheck="false" rows="6">'+h(promptFor(e,this.data.categories,this.view.english))+'</textarea>'+
      '<div class="deliver"><select id="artTeam" aria-label="'+t('選擇組長','Choose a lead')+'">'+Object.entries(LEADS).map(([key,name])=>option(key,name)).join('')+'</select>'+
      '<button data-act="copy" class="copy">'+icon('copy')+t('複製','Copy')+'</button></div>'+
      '<button class="primary" id="toOffice" data-act="send">'+t('帶到 AI 辦公室','Open draft in AI office')+icon('next')+'</button>'+
      '<p class="help">'+t('只會填入草稿，確認前唔會派工。','Opens a draft for review. You decide when to assign it.')+'</p>'+
      '<p id="detailStatus" role="status"></p></section></section></div>'+
      (d?'<section id="notePanel" hidden tabindex="-1"><div class="noteTop"><b>'+t('作品拆解','Breakdown')+' · '+h(e.ref)+'</b>'+
        '<div class="noteActions"><button data-act="variant" id="variant"></button>'+
        a(SOURCE+'/blob/'+PIN+'/'+d.note,t('原文','Source'))+'<button data-act="toTop">'+t('返回詳情','Details')+'</button></div></div><div id="article" lang="zh-Hant"></div></section>':'')+
      '<div class="rights">'+t('作品及字體等素材由原創作者擁有，使用前請確認授權。','The original creators retain rights to their work. Check the licence before reuse.')+'</div></div>'+
      '<div class="detailFoot"><button data-act="prior"'+(position<1?' disabled':'')+'>'+icon('back')+t('上一個','Previous')+'</button>'+
      '<span>'+fmt(position+1)+' / '+fmt(this.results.length)+'</span>'+
      '<button data-act="after"'+(position>=this.results.length-1?' disabled':'')+'>'+t('下一個','Next')+icon('next')+'</button></div>';
    $('artTeam').value=this.team;
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('.reading').scrollTop=0;
    $('closeArt').focus({preventScroll:true});
  }
  async readNote(){
    const e=this.active;
    if(!e?.study)return;
    const panel=this.$('notePanel'),body=this.$('article');
    panel.hidden=false;body.textContent=this.tr('載入原文中…','Loading…');
    panel.focus({preventScroll:true});panel.scrollIntoView({block:'start',behavior:'instant'});
    try{
      this.notes??=loadPack('notes',this.signal);
      const md=(await this.notes)[e.ref]?.[this.original?1:0];
      if(this.signal.aborted||!panel.isConnected||this.active!==e)return;
      if(typeof md!=='string')throw Error('missing');
      body.lang=this.original?'zh-Hans':'zh-Hant';
      this.$('variant').textContent=this.original?this.tr('繁體轉寫','Traditional'):this.tr('簡體原文','Simplified');
      body.innerHTML=formatNote(md);
      panel.scrollIntoView({block:'start',behavior:'instant'});
    }catch{
      this.notes=null;
      if(!this.signal.aborted&&panel.isConnected)body.textContent=this.tr('暫時未能載入，可按上方連結閱讀原文。','Could not load. Open the source above.');
    }
  }
  async send(){
    const field=this.$('artBrief'),brief=field.value.trim(),button=this.$('toOffice');
    if(!brief){field.focus();return;}
    button.disabled=true;
    try{
      const box=await this.vault.prepare(this.team,brief);
      if(this.signal.aborted||!button.isConnected)return;
      await this.leave(()=>{sessionStorage.setItem(this.hooks.transferSlot,box);this.hooks.back();});
    }catch{
      this.leaving=false;button.disabled=false;
      this.message(this.tr('暫時未能帶入草稿，可先複製文字。','Could not open the draft. Copy the text instead.'));
    }
  }
  async click(event){
    const b=event.target.closest('button[data-act]');
    if(!b||b.disabled||this.signal.aborted)return;
    const t=this.tr,$=this.$,{act,id}=b.dataset;
    switch(act){
      case 'logout':return this.leave(this.hooks.logout);
      case 'back':return this.leave(this.hooks.back);
      case 'motion':this.scene?.toggle();this.stageLabel();$('motion')?.focus({preventScroll:true});break;
      case 'home':this.scene?.home();this.select(-1);$('resetPot')?.focus({preventScroll:true});break;
      case 'category':this.select(Number(id));break;
      case 'tab':this.filters.tab=id;this.filter();
        this.root.querySelector('[data-act="tab"][data-id="'+id+'"]')?.focus({preventScroll:true});break;
      case 'clear':this.filters=blank();this.select(-1);$('artQuery').focus({preventScroll:true});break;
      case 'images':this.images=!this.images;this.failed.clear();this.persist();this.render();break;
      case 'previous':this.turn(this.page-1);break;
      case 'next':this.turn(this.page+1);break;
      case 'open':this.open(id);break;
      case 'save':this.save(id);break;
      case 'close':$('detail').close();break;
      case 'prior':case 'after':{
        const pos=this.results.indexOf(this.active)+(act==='prior'?-1:1);
        if(this.results[pos])this.open(this.results[pos].id);
        break;
      }
      case 'notes':return this.readNote();
      case 'variant':this.original=!this.original;return this.readNote();
      case 'toTop':$('notePanel').hidden=true;this.root.querySelector('.reading').scrollTop=0;$('readNote').focus({preventScroll:true});break;
      case 'share':{
        const url=new URL(this.hooks.linkBase);
        url.searchParams.set('ref',this.active.ref||this.active.id);
        const field=$('linkText'),msg=$('linkMsg');
        try{
          await navigator.clipboard.writeText(url.href);
          msg.textContent=t('已複製，開啟時需要登入。','Link copied. Sign-in required.');
        }catch{
          field.hidden=false;field.value=url.href;field.select();
          msg.textContent=t('請複製連結，開啟時需要登入。','Copy the selected link. Sign-in required.');
        }
        break;
      }
      case 'copy':{
        const field=$('artBrief');
        try{await navigator.clipboard.writeText(field.value);this.message(t('已複製草稿。','Draft copied.'));}
        catch{field.select();this.message(t('已選取文字，請用裝置嘅複製功能。','Text selected. Use your device’s copy command.'));}
        break;
      }
      case 'send':return this.send();
    }
  }
}
export async function mount(slot,scoped,view,hooks){
  const root=slot.attachShadow({mode:'open'});
  const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('./art.css?v=art1',import.meta.url).href;
  const loaded=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject;});
  root.append(css);
  const [pack,vault]=await Promise.all([loadPack('catalogue',hooks.signal),libraryStore(scoped),loaded]);
  if(hooks.signal.aborted)return;
  const instance=new Library(root,unpack(pack),vault,view,hooks);
  await instance.start();
  return {update:v=>instance.update(v)};
}

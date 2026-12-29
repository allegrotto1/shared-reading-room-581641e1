// Metadata from the matching public awesome-ai-art release. See CREDITS.txt.
export const PIN='4cbb3629a5cf304f0509f03622d3b04ba07da445';
export const SOURCE='https://github.com/s045pd/awesome-ai-art';
export const RAW='https://raw.githubusercontent.com/s045pd/awesome-ai-art/'+PIN+'/assets/';
export const HOST='https://pbs.twimg.com/';
export const LEADS={openai:'ChatGPT + Codex',dot:'ChatGPT Dot',grok:'Grok',build:'Grok Bot · Cursor',muse:'Meta Muse'};
export const SPOTLIGHT=['003','017','S13','005','010','S10','S14','008','013','002','S08','007','015','018','012','S01'];
export const MEDIA=[['圖片','Image'],['影片','Video'],['動圖','GIF']];
export const STYLE_NAMES=['彈性點陣','字母拼圖','單色像素','鈷藍銅版畫','漫畫放射線','薄膜鍍鉻','三色孔版印刷','拉絲鋁材','波紋等高線','柔光黏土','線框掃描','玩具微縮景'];
export const SYNONYMS=[
 '介面 微動效 微交互 動畫 动画 動態 動效 動作 互動 motion interactions',
 '字體 字体 字型 編輯 插畫 封面 typography print poster',
 '復古 像素 懷舊 复古 游戏 遊戲 pixel retro 8bit',
 '網頁 網站 网站 网页 首頁 作品集 landing page web',
 '動態 動畫 动画 廣告 广告 視頻 motion animation ads',
 '三維 立體 着色器 著色器 渲染 3D shader glsl WebGL',
 '印刷 半色調 半調 網點 网点 抖動 波紋 套印 risograph halftone dither',
 '擬物 拟物 手感 材質 觸感 hardware skeuomorphism',
 '圖標 图标 圖示 創意 編程 品牌 icons logo branding creative coding',
 '應用 软件 產品 介面 介面設計 軟件 app dashboard saas ui',
 '遊戲 游戏 介面 美術 game hud sprite',
 '等軸 等距 體素 低多邊形 卡通 微縮 微缩 模型 迷你 立體 3D isometric miniature diorama voxel toon'
];
const assetName=name=>typeof name==='string'&&/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{1,160}$/.test(name)&&!name.includes('..');
export function mediaLink(file){return assetName(file)?RAW+file:'';}
export function external(value){
  try{const u=new URL(value);return !u.username&&!u.password&&u.protocol==='https:'?u.href:'';}catch{return '';}
}
export const isImage = name=>/\.(jpg|jpeg|webp|png)$/i.test(name);
export const fold=s=>String(s).normalize('NFKC').toLowerCase().replace(/[@#]/g,'').trim();
export function unpack(data){
  if(data?.v!==1||data.rows?.length!==5028||data.categories?.length!==12||Object.keys(data.details||{}).length!==34)throw Error('library');
  const categories=data.categories,people=new Set();
  const entries=data.rows.map((r,index)=>{
    const [id,who,date,likes,cat,media,thumb,ref,site,terms,demo]=r;
    if(!/^(?:local-\d{3}|\d{10,25})$/.test(id)||!Number.isInteger(cat)||!categories[cat]||!MEDIA[media])throw Error('entry');
    const study=ref?data.details[ref]:null,c=categories[cat];
    if(ref&&(!study||!study.assets.every(assetName)||!/^(notes\/)[a-z0-9_.-]+\.md$/i.test(study.note)))throw Error('details');
    const artist=who?'@'+who:'';
    if(who)people.add(who);
    const origin=site?external(site):who&&/^\d+$/.test(id)?'https://x.com/'+encodeURIComponent(who)+'/status/'+id:'';
    const cover=study?mediaLink(study.cover):thumb&&/^[a-zA-Z0-9_.\/-]+$/.test(thumb)&&!thumb.includes('..')?HOST+thumb+'?name=small':'';
    const keywords=terms.map(i=>data.dictionary[i]).filter(Boolean);
    const search=fold([id,artist,ref,c.zh,c.en,c.id,SYNONYMS[cat],...MEDIA[media],study?.title,study?.en,study?.usage,...(study?.tags||[]),...(study?.traits||[]),...keywords].join(' '));
    const rank=SPOTLIGHT.indexOf(ref);
    return {id,artist,date,likes,cat,media,cover,origin,ref,study,keywords,search,index,demo:external(demo),
      rank:rank>=0?rank:ref?SPOTLIGHT.length+index:Infinity};
  });
  const byId=new Map(entries.map(item=>[item.id,item]));
  if(byId.size!==entries.length)throw Error('duplicate');
  return {categories,entries,byId,people:people.size};
}
export function query(entries,filters,saved){
  const {category=-1,tab='all',media=-1,sort='featured',q=''}=filters;
  const words=fold(q).split(/\s+/).filter(Boolean);
  const matching=(item,word)=>/^(?:\d{3}|s\d\d)$/.test(word)?item.ref.toLowerCase()===word:item.search.includes(word);
  const results=entries.filter(item=>
    (category<0||category===item.cat)&&(media<0||media===item.media)&&
    (tab!=='saved'||saved.has(item.id))&&(tab!=='notes'||item.study)&&words.every(x=>matching(item,x)));
  const order=sort==='recent'?(a,b)=>b.date.localeCompare(a.date)||a.index-b.index:
    sort==='likes'?(a,b)=>(b.likes??-1)-(a.likes??-1)||a.index-b.index:
    (a,b)=>a.rank-b.rank||(b.likes??-1)-(a.likes??-1)||a.index-b.index;
  return results.sort(order);
}
export function promptFor(item,categories,english){
  const tr=(zh,en)=>english?en:zh;
  const cat=categories[item.cat],d=item.study;
  const name=d?tr(d.title,d.en):tr(cat.zh,cat.en);
  const ideas=d?(tr(d.tags,d.traits)||[]).slice(0,5):item.keywords.slice(0,7);
  const link=item.origin||(d?SOURCE+'/blob/'+PIN+'/'+d.note:'');
  return [
    tr('美術參考','Art direction')+' · '+name+(item.artist?' / '+item.artist:''),
    link,
    tr('方向','Direction')+' · '+(ideas.length?ideas.join(english?', ':'、'):tr(cat.zh,cat.en)),
    tr('請以構圖、色彩、材質同互動方式為參考，提出兩個原創方案。請保留來源，使用自有或獲授權素材，唔好照搬原作、角色或標誌。','Propose two original directions inspired by the layout, colour, materials and interactions. Credit sources and use original or licensed assets. Avoid reproducing the artwork, characters or marks.'),
    tr('交付內容包括配色、字體層次、畫面草圖同實作建議，列明要由我確認嘅地方。','Provide a palette, type hierarchy, layout sketch and implementation notes. List decisions for my review.')
  ].filter(Boolean).join('\n\n').slice(0,3400);
}
export async function loadPack(filename,signal){
  if(!['catalogue','notes'].includes(filename))throw Error('file');
  const res=await fetch(new URL(filename+'.bin?v=art1',import.meta.url),{credentials:'omit',referrerPolicy:'no-referrer',signal});
  if(!res.ok)throw Error('unavailable');
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(!bytes.length||bytes.length>5000000)throw Error('size');
  const content=bytes[0]===31&&bytes[1]===139?new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text():Promise.resolve(new TextDecoder().decode(bytes));
  return JSON.parse(await content);
}

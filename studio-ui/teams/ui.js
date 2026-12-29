// Compact icons and badges for the room leads.
const paths={
  refresh:'M20 5v5h-5M4 19v-5h5M19.7 9a8.1 8.1 0 0 0-13.5-2.6l-2 2M4.3 15a8.1 8.1 0 0 0 13.5 2.6l2-2',
  screen:'M3 4h18v13H3zM8 21h8M12 17v4M6 11h3l2-4 2 7 2-4h3',
  close:'M6 6l12 12M18 6L6 18',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  reset:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M9 12h6m-3-3v6',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  play:'M7 4l12 8-12 8Z',pause:'M8 5v14M16 5v14',
  rotate:'M4.5 6.5v5h5M4.6 11.3A8 8 0 1 1 6 17.5',
  back:'M20 12H4m6-6-6 6 6 6',right:'m9 5 7 7-7 7',
  down:'M12 4v16M6 14l6 6 6-6',exit:'M14 4H4v16h10M10 12h11m-4-4 4 4-4 4',
  upload:'M4 15v5h16v-5M7 9l5-5 5 5m-5-5v11',download:'M4 15v5h16v-5M7 10l5 5 5-5m-5 5V3',
  copy:'M9 9h11v12H9zM15 6V3H4v12h2',lock:'M6 10h12v10H6zM8 10V7a4 4 0 0 1 8 0v3m-4 4v2',
  check:'m5 12 4 4 10-10',trash:'M4 6h16M7 6l1 14h8l1-14M10 3h4M11 10v6m3-6v6',
  chart:'M5 19V9m7 10V4m7 15v-6',clipboard:'M9 5H5v16h14V5h-4M9 3h6v4H9zM9 12h6m-6 4h4',
  grid:'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  users:'M4 20v-2.5a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4V20m2-6a4 4 0 0 1 4 4v2M13 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 4a3.5 3.5 0 0 1 0 7',
  hand:'M8 13V6a1.5 1.5 0 1 1 3 0m0 5V4a1.5 1.5 0 1 1 3 0v7m0-5a1.5 1.5 0 1 1 3 0v6m0-4a1.5 1.5 0 1 1 3 0v6a7 7 0 0 1-12.5 4.2l-4-5a1.6 1.6 0 0 1 2.4-2.1L8 13Z',
  data:'M3 6c0-4 18-4 18 0s-18 4-18 0Zm0 0v12c0 4 18 4 18 0V6M3 12c0 4 18 4 18 0',
  edit:'m5 15-1 5 5-1L20 8l-4-4L5 15Zm9-9 4 4',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-.5V17m0-10v.6'
};
export const icon=(n,w=17)=>'<svg aria-hidden="true" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>';
export function portrait(t){
  const i=t.bot;
  const hats={
    0:'<path d="M21 10C13 9 13 5 13 3c6 0 8 3 8 7M21 10c0-7 4-8 9-8 0 4-4 7-9 8" fill="#55c978"/>',
    2:'<path d="M15 12 11 5m15 7 4-7" stroke="currentColor" stroke-width="2"/><circle cx="11" cy="5" r="3"/><circle cx="30" cy="5" r="3"/>',
    3:'<path d="m8 14 3-12 8 9m5 0 8-9 3 12"/>',
    4:'<path d="M6 22c0-21 30-21 30 0" fill="none" stroke="#ffc862" stroke-width="4"/>',
    5:'<path d="M30 5v10m-4-7 8 4m-8 0 8-4" stroke="#ff71ab" stroke-linecap="round" stroke-width="5"/><circle cx="30" cy="10" r="2.5" fill="#ffe181"/>'
  };
  return '<span class="portrait" style="--tone:'+t.tint+'"><svg width="42" height="42" aria-hidden="true" viewBox="0 0 42 42" fill="currentColor">'+
    (i===3||i===2?hats[i]:'')+'<rect x="11" y="28" width="20" height="15" rx="8"/><rect x="16" y="33" width="10" height="5" rx="2" fill="#fff"/><rect x="2" y="16" width="38" height="11" rx="4"/><rect x="6" y="8" width="30" height="24" rx="10" fill="#fbfaf8" stroke="currentColor"/><rect x="8" y="14" width="26" height="16" rx="7" fill="#19283c"/><path d="M15 20v4m12-4v4M19 25q2 2 4 0" stroke="currentColor" stroke-linecap="round" stroke-width="2.4" fill="none"/>'+
    (i===3||i===2?'':hats[i])+(i===4?'<path d="m34 23-3 6-6 1" stroke="#ffc862" stroke-width="2" fill="none"/>':'')+'</svg></span>';
}
export const esc=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export const opt=(v,label,selected)=>'<option value="'+esc(v)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
export const btn=(act,label,ic='',cls='',id='')=>'<button type="button" class="'+cls+'" data-do="'+act+'" data-id="'+esc(id)+'">'+(ic?icon(ic):'')+esc(label)+'</button>';
export const ibtn=(act,label,ic,id='')=>'<button type="button" class="icon" title="'+esc(label)+'" aria-label="'+esc(label)+'" data-do="'+act+'" data-id="'+esc(id)+'">'+icon(ic)+'</button>';

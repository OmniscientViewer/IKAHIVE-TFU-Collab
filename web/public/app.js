"use strict";
const data=window.ARCHIVE_PREVIEW;
const {pageWindow,pageItems}=window.ArchivePagination;
const archive=window.ArchiveFilter;
const contentIcons=window.ArchiveContentIcons;
const player=window.CollabPlayer;
const meta=window.ArchiveMeta;
const $=s=>document.querySelector(s);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const memberData={IVE:[["안유진","yujin","유진"],["가을","gaeul"],["레이","rei"],["장원영","wonyoung","원영"],["리즈","liz"],["이서","leeseo"]],KiiiKiii:[["이솔","leesol"],["지유","jiyu"],["수이","sui"],["하음","haum"],["키야","kiya"]],USPEER:[["소이","soee"],["시안","sian"],["서유","seoyu"],["다온","daon"],["채나","chaena"],["로아","roa"]]};
const tabs=[["contents","Contents","#7db7f0"],["shorts","Shorts","#e994af"],["live","Live","#f1a18d"],["fan","Fan Contents","#b4a2ec"],["awards","Chart & Awards","#e9c678"]];
const icons={contents:'<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>',shorts:'<rect x="7" y="3" width="10" height="18" rx="2.3"/><path d="m10 8.5 5 3.5-5 3.5z" fill="currentColor" stroke="none"/>',live:'<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.1 7.1a6.9 6.9 0 0 0 0 9.8m9.8-9.8a6.9 6.9 0 0 1 0 9.8M4.4 4.4a10.6 10.6 0 0 0 0 15.2m15.2-15.2a10.6 10.6 0 0 1 0 15.2"/>',fan:'<path d="M12 20s-8-4.5-8-10a4.4 4.4 0 0 1 8-2.4 4.4 4.4 0 0 1 8 2.4c0 5.5-8 10-8 10z"/>',awards:'<path d="M8 4.5h8v4a4 4 0 0 1-8 0zm0 2H4.5v1a3.5 3.5 0 0 0 3.5 3.5m8-4.5h3.5v1a3.5 3.5 0 0 1-3.5 3.5M12 12.5v5m-4 2h8m-6-2h4"/>'};
const state={site:"ika",group:"ALL",expanded:null,member:"ALL",tab:"contents",category:"All",search:"",sort:"latest",page:1,year:"All",channel:"All",platform:"All",format:"All",awardYear:"All",awardType:"All",awardPage:1};
// Remember only the selected archive on this device. Content remains a public snapshot.
try{const saved=localStorage.getItem("collab.archive");if(saved==="tfu"){state.site="tfu";state.group="USPEER"}}catch{}
function saveBrand(){try{localStorage.setItem("collab.archive",state.site)}catch{}}

function resetFilters(){Object.assign(state,{category:"All",year:"All",channel:"All",platform:"All",format:"All",page:1,awardYear:"All",awardType:"All",awardPage:1});}
function resetFacets(){Object.assign(state,{year:"All",channel:"All",page:1});}
function button(text,cls,pressed,click){const b=el("button",cls,text);b.type="button";if(pressed!==null)b.setAttribute("aria-pressed",String(pressed));b.addEventListener("click",click);return b;}
// 대표 사진은 확보된 원본 해상도를 넘지 않는 범위에서만 변형을 제공한다.
const HERO_ASSETS={ive:{w:1000,h:750,small:640},kiii:{w:840,h:440,small:640},"uspeer-group":{w:1000,h:1000,small:640}};
const HERO_SIZES={"uspeer-group":"(max-width:520px) 92vw, (max-width:820px) 72vw, (max-width:1280px) 68vw, 840px"};
function img(name,alt,cls="",priority=false){
  const i=el("img",cls);i.alt=alt;i.decoding="async";i.loading=priority?"eager":"lazy";if(priority)i.fetchPriority="high";
  const hero=HERO_ASSETS[name];
  i.src="assets/"+name+".webp";
  if(hero){
    i.width=hero.w;i.height=hero.h;
    i.srcset="assets/"+name+"-"+hero.small+".webp "+hero.small+"w, assets/"+name+".webp "+hero.w+"w";
    i.sizes=HERO_SIZES[name]||"(max-width:520px) 48vw, (max-width:820px) 42vw, (max-width:1280px) 36vw, 437px";
  }
  return i;
}
// 공용 이미지 확대 모달은 남겨 두고, 사랑타령 배너는 정적 브랜드 이미지로만 표시한다.
const photoDialog=$("#photo-dialog");
$("#photo-close").addEventListener("click",()=>photoDialog.close());
photoDialog.addEventListener("click",e=>{if(e.target===photoDialog)photoDialog.close()});
photoDialog.addEventListener("close",()=>{document.body.classList.remove("photo-open")});
function pickGroup(group){state.group=state.group===group?"ALL":group;state.member="ALL";if(state.expanded!==state.group)state.expanded=null;resetFilters();render();}
function groupToggle(name){
  const open=state.expanded===name;
  const b=button("","group-toggle",null,()=>{
    state.expanded=open?null:name;
    state.member="ALL";
    render();
    const next=document.querySelector('.group-toggle[data-group="'+name+'"]');
    if(next)next.focus({preventScroll:true});
  });
  b.dataset.group=name;
  b.setAttribute("aria-expanded",String(open));
  b.setAttribute("aria-controls","members");
  b.setAttribute("aria-label",name+" 멤버 "+(open?"접기":"펼치기"));
  b.title=name+" 멤버 "+(open?"접기":"펼치기");
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
  return b;
}
function groupCard(name,asset){
  const card=el("div","hero-group"+(state.group===name?" selected":""));
  card.dataset.group=name;
  card.append(img(asset,name+" 단체 사진","",true),el("span","group-name",name));
  const pick=button("","hero-select",state.group===name,()=>pickGroup(name));
  pick.setAttribute("aria-label",name+" 콘텐츠 보기");
  pick.title=name+" 콘텐츠 보기";
  card.append(pick,groupToggle(name));
  return card;
}
function hero(){
  const h=$("#hero");h.replaceChildren();
  h.classList.toggle("tfu-hero",state.site==="tfu");
  const intro=el("div","hero-intro");
  intro.append(el("h2","hero-title",state.site==="ika"?"IVE · KiiiKiii":"USPEER"),el("p","hero-sub",state.site==="ika"?"아이브와 키키의 영상 아카이브":"유스피어의 영상 아카이브"));
  if(state.site==="ika"){
    const group=el("div","group-select");
    for(const name of ["IVE","KiiiKiii"])group.append(button(name,"",state.group===name,()=>pickGroup(name)));
    intro.append(group);
  }
  const visual=el("div","hero-visual");
  if(state.site==="ika"){
    for(const [name,asset] of [["IVE","ive"],["KiiiKiii","kiii"]])visual.append(groupCard(name,asset));
  }else{
    const card=el("div","hero-group logo-card");
    card.dataset.group="USPEER";
    const logo=img("sarang-banner-720","USPEER 사랑타령 로고","hero-logo",true);
    logo.width=720;logo.height=240;
    card.append(logo);
    visual.append(card);
  }
  h.append(intro,visual);
}
function members(){
  const m=$("#members"),section=$("#members-section");
  // USPEER는 항상 한 줄, IVE·KiiiKiii는 그룹을 펼치면 그 그룹만, 통합 보기에서는
  // 전체 멤버를 가로 스크롤로 보여 준다. (ALL 칩은 모든 상태에서 첫 자리)
  const combined=state.site==="ika"&&!state.expanded;
  const group=state.site==="tfu"?"USPEER":state.expanded;
  section.hidden=false;
  m.dataset.mode=combined?"scroll":"grid";
  m.setAttribute("aria-label",state.site==="tfu"?"USPEER 멤버":combined?"멤버 필터 · 가로로 넘겨 더 보기":"멤버 필터");
  m.replaceChildren();
  const list=combined?[...memberData.IVE,...memberData.KiiiKiii]:memberData[group];
  const focusMember=name=>{
    const next=document.querySelector('#members [data-member="'+name+'"]');
    if(next)next.focus({preventScroll:true});
  };
  const pickAll=()=>{
    if(state.member==="ALL"){focusMember("ALL");return}
    state.member="ALL";resetFilters();render();focusMember("ALL");
  };
  const all=button("","member",state.member==="ALL",pickAll);
  all.dataset.member="ALL";
  all.setAttribute("aria-label","전체 멤버");
  all.title="전체 멤버";
  all.append(el("span","avatar all","ALL"),el("span","member-name","전체"));
  m.append(all);
  const pickMember=name=>{
    if(state.member===name)state.member="ALL";
    else{state.member=name;if(group)state.group=group}
    resetFilters();render();focusMember(name);
  };
  for(const [name,asset,short] of list){
    if(state.site==="tfu"){
      const b=button("","member member-photo",state.member===name,()=>pickMember(name));
      b.dataset.member=name;b.dataset.selected=String(state.member===name);
      b.setAttribute("aria-label",name+" 콘텐츠 필터");
      b.title=name+" 콘텐츠 필터";
      const av=el("span","avatar");av.append(img(asset,name));b.append(av,el("span","member-name",short||name));
      m.append(b);
    }else{
      const b=button("","member",state.member===name,()=>pickMember(name));
      b.dataset.member=name;
      b.setAttribute("aria-label",name);
      b.title=name;
      const av=el("span","avatar");av.append(img(asset,name));b.append(av,el("span","member-name",short||name));m.append(b);
    }
  }
  $("#selected-member").textContent=state.member==="ALL"?"전체":state.member;
  m.style.setProperty("--member-cols",String(list.length+1));
  const syncOverflow=()=>{m.dataset.overflow=String(m.scrollWidth-m.clientWidth-m.scrollLeft>4)};
  if(!m.dataset.bound){m.dataset.bound="1";m.addEventListener("scroll",syncOverflow,{passive:true});window.addEventListener("resize",syncOverflow)}
  requestAnimationFrame(syncOverflow);
}
function nav(){const n=$("#primary-nav");n.replaceChildren();n.setAttribute("role","tablist");for(const [id,label,color] of tabs){const b=button("","tab",null,()=>{state.tab=id;resetFilters();renderNavAndGrid()});b.setAttribute("role","tab");b.setAttribute("aria-selected",String(state.tab===id));b.style.setProperty("--tab-color",color);b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[id]+'</svg>';b.append(el("span","tab-label",label));n.append(b)}}
function baseRows(){return archive.scope(data[state.site],state)}
function markedChip(tab,label,text,pressed,click){
  const mark=contentIcons.forFilter(tab,label);
  const b=button("","chip icon-chip",pressed,click);
  const glyph=el("span","chip-glyph");glyph.innerHTML=mark.svg;glyph.setAttribute("aria-hidden","true");
  if(mark.tone)b.style.setProperty("--category-tone",mark.tone);
  b.append(glyph,el("span","chip-label",text));return b;
}
function contentBadge(mark){
  const b=el("span","content-mark "+(mark.style==="fan"?"is-fan-mark":"is-thumb-mark"));
  b.style.setProperty("--mark-color",mark.tone);b.setAttribute("role","img");
  b.setAttribute("aria-label",mark.label);b.title=mark.label;b.innerHTML=mark.svg;return b;
}
function filterSelect(parent,label,value,values,change){
  const sel=el("select","facet-select");sel.setAttribute("aria-label",label);
  for(const entry of values){const [key,name]=Array.isArray(entry)?entry:[entry,entry];const opt=el("option","",name);opt.value=key;sel.append(opt)}
  sel.value=value;sel.addEventListener("change",e=>change(e.target.value));parent.append(sel);
}
function filters(rows){
  const f=$("#filters"),facets=$("#facets");f.replaceChildren();facets.replaceChildren();
  if(state.tab==="awards")return;
  if(state.tab==="live"){
    const platforms=["All",...["YouTube","Berriz"].filter(p=>rows.some(v=>v.platform===p))];
    if(!platforms.includes(state.platform))state.platform="All";
    for(const p of platforms)f.append(markedChip("live",p,p==="All"?"All":p+" Live",state.platform===p,()=>{state.platform=p;state.category="All";resetFacets();renderGrid()}));
  }
  const values=archive.categories(rows,state);
  if(state.category!=="All"&&!values.includes(state.category)){state.category="All";resetFacets()}
  if(state.tab==="live"&&values.length){const line=el("div","sub-filters");for(const c of values)line.append(markedChip(state.tab,c,c,state.category===c,()=>{state.category=c;resetFacets();renderGrid()}));facets.append(line)}
  else for(const c of values)f.append(markedChip(state.tab,c,c,state.category===c,()=>{state.category=c;resetFacets();renderGrid()}));
  const selects=el("div","facet-selects");
  if(state.tab==="fan"&&state.site==="tfu")filterSelect(selects,"영상 형식",state.format,[["All","전체 형식"],["Videos","Videos"],["Shorts","Shorts"]],v=>{state.format=v;resetFacets();renderGrid()});
  const relevant=archive.selectCategory(rows,state);
  const years=[...new Set(relevant.map(v=>v.date.slice(0,4)))].sort().reverse();
  const channels=[...new Set(relevant.map(v=>v.channel))].sort((a,b)=>a.localeCompare(b,"ko"));
  if(state.year!=="All"&&!years.includes(state.year))state.year="All";
  if(state.channel!=="All"&&!channels.includes(state.channel))state.channel="All";
  if(years.length)filterSelect(selects,"연도",state.year,[["All","전체 연도"],...years],v=>{state.year=v;state.page=1;renderGrid()});
  if(channels.length)filterSelect(selects,"채널",state.channel,[["All","전체 채널"],...channels],v=>{state.channel=v;state.page=1;renderGrid()});
  if(selects.childNodes.length)facets.append(selects);
}
function duration(s){if(!Number.isFinite(s)||s<=0)return "";let h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=Math.floor(s%60);return h?h+":"+String(m).padStart(2,"0")+":"+String(ss).padStart(2,"0"):m+":"+String(ss).padStart(2,"0")}
function safeUrl(value){try{const u=new URL(value);return u.protocol==="https:"?u.href:null}catch{return null}}
function videoUrl(v){return safeUrl(v.url)||"https://www.youtube.com/"+(v.shorts?"shorts/":"watch?v=")+encodeURIComponent(v.id)}
const THUMB_QUALITIES=["maxresdefault","sddefault","hqdefault","mqdefault"];
const THUMB_MIN_WIDTH={maxresdefault:1200,sddefault:600,hqdefault:440,mqdefault:300};
const THUMB_TTL_OK=7*864e5,THUMB_TTL_MISS=864e5,THUMB_MAX_ENTRIES=6000;
const thumbAudit=window.THUMB_AVAILABILITY||{};
const thumbStore=(()=>{try{const raw=JSON.parse(localStorage.getItem("collab.thumb.v2")||"{}");return raw&&typeof raw==="object"?raw:{}}catch{return{}}})();
const thumbSession=new Map();
let thumbFlush=0;
function thumbSave(){
  if(thumbFlush)return;
  thumbFlush=setTimeout(()=>{
    thumbFlush=0;
    const cutoff=Date.now()-30*864e5;
    const ids=Object.keys(thumbStore);
    if(ids.length>THUMB_MAX_ENTRIES)for(const id of ids)if(!(thumbStore[id]&&thumbStore[id].t>cutoff))delete thumbStore[id];
    try{localStorage.setItem("collab.thumb.v2",JSON.stringify(thumbStore))}catch{}
  },800)
}
function thumbRecord(id,rank){thumbStore[id]={r:rank,t:Date.now()};thumbSession.set(id,rank);thumbSave()}
function thumbStart(id,startRank){
  if(thumbSession.has(id))return thumbSession.get(id);
  const entry=thumbStore[id];
  if(entry&&Number.isFinite(entry.r)){
    const ttl=entry.r>=THUMB_QUALITIES.length?THUMB_TTL_MISS:THUMB_TTL_OK;
    if(Date.now()-(entry.t||0)<ttl)return entry.r;
  }
  return thumbAudit[id]??startRank
}
function thumbSrc(id,rank){return "https://i.ytimg.com/vi/"+encodeURIComponent(id)+"/"+THUMB_QUALITIES[rank]+".jpg"}
function hydrateThumb(im,id,startRank=0){
  const start=thumbStart(id,startRank);
  if(start>=THUMB_QUALITIES.length){im.remove();return im}
  const apply=rank=>{im.dataset.rank=String(rank);im.src=thumbSrc(id,rank)};
  const step=rank=>{
    if(rank>=THUMB_QUALITIES.length){if(navigator.onLine!==false)thumbRecord(id,4);im.remove();return}
    apply(rank)
  };
  im.addEventListener("load",()=>{
    const rank=Number(im.dataset.rank)||0;
    if(im.naturalWidth<THUMB_MIN_WIDTH[THUMB_QUALITIES[rank]]){step(rank+1);return}
    thumbRecord(id,rank)
  });
  im.addEventListener("error",()=>step((Number(im.dataset.rank)||0)+1));
  apply(start);
  return im
}

function card(v){
  const notice=v.tab==="notice";const marks=contentIcons.forVideo(v,state.site);
  // Videos open the in-site player. The href stays so middle/cmd-click and no-JS still reach YouTube.
  const a=el("a","video-card"+(notice?" is-notice":""));
  a.href=videoUrl(v);
  if(notice){a.target="_blank";a.rel="noopener noreferrer"}
  a.setAttribute("aria-label",marks.map(m=>m.label).join(" · ")+" — "+v.title+(notice?" — 공지 원문 열기":" — 사이트에서 재생"));
  const thumb=el("div","thumb");const f=el("div","thumb-fallback");f.append(el("span","",notice?"공지 원문":"썸네일 연결 대기"));thumb.append(f);
  const im=el("img","image");im.alt="";im.width=1280;im.height=720;im.loading="lazy";im.decoding="async";const customThumb=safeUrl(v.thumbnail);if(customThumb&&!/i\.ytimg\.com\/vi\//.test(customThumb)){im.src=customThumb;im.addEventListener("error",()=>hydrateThumb(im,v.id))}else hydrateThumb(im,v.id);thumb.append(im);
  const badges=el("div","content-marks");for(const mark of marks)badges.append(contentBadge(mark));
  const fresh=player.newBadge(v);if(fresh)badges.append(fresh);
  thumb.append(badges);
  if(duration(v.duration))thumb.append(el("span","duration",duration(v.duration)));
  const info=el("div","card-info");const title=el("h2","card-title",meta.splitTitleHashtags(v.title).title);title.title=v.title;const metaRow=el("div","card-meta");
  metaRow.append(el("span","brand-mark"+(v.group==="KiiiKiii"?" kiii":"")),el("span","channel",v.channel),el("span","sep","·"),el("span","date",v.date.replaceAll("-",".")));
  info.append(title,metaRow);
  if(v.tab==="fan"||v.tab==="live")info.append(el("p","card-bucket",v.tab==="live"?v.platform+" Live · "+v.bucket:v.bucket+(v.shorts?" · Shorts":"")));
  a.append(thumb,info);
  if(!notice){
    a.addEventListener("click",e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;
      e.preventDefault();
      player.open(v);
    });
    player.attachPreview(thumb,v,(video,at)=>player.open(video,at));
  }
  return a
}
function renderStats(grid){
  grid.className="video-grid";
  const stats=data.stats[state.site].filter(v=>archive.groupMatch(v.group,state.group)&&archive.matches(v,state.search));
  const allAwards=data.awards[state.site].filter(v=>archive.groupMatch(v.group,state.group)&&(state.member==="ALL"||String(v.member||"").split(",").map(x=>x.trim()).includes(state.member))&&archive.matches(v,state.search));
  const years=[...new Set(allAwards.map(v=>v.date.slice(0,4)))].sort().reverse();
  if(state.awardYear!=="All"&&!years.includes(state.awardYear))state.awardYear="All";
  const awards=allAwards.filter(v=>(state.awardYear==="All"||v.date.startsWith(state.awardYear))&&(state.awardType==="All"||v.type===state.awardType)).sort((a,b)=>b.date.localeCompare(a.date));
  $("#result-count").textContent=stats.length+"개 MV · "+awards.length+"개 수상";
  const g=el("div","stats-grid"),panel=el("section","stats-panel");
  panel.append(el("h2","","Music Video"),el("p","sub","저장된 MV 조회수 · 실시간 수치 아님"));
  const max=Math.max(1,...stats.map(s=>s.views));
  for(const v of stats){const a=el("a","stat-row");a.href=videoUrl(v);a.target="_blank";a.rel="noopener noreferrer";const im=el("img");im.alt="";im.width=320;im.height=180;im.loading="lazy";im.decoding="async";hydrateThumb(im,v.id);const d=el("div");d.append(el("h3","stat-title",v.title),el("p","stat-value",v.views.toLocaleString("ko-KR")+" views"),el("small","",v.group+" · "+String(v.observed||v.released||"").slice(0,10)));const bar=el("div","stat-bar");const fill=el("i");fill.style.width=(v.views/max*100)+"%";bar.append(fill);d.append(bar);a.append(im,d);panel.append(a)}
  if(!stats.length)panel.append(el("p","sub","해당 조회수 기록이 없습니다."));
  const award=el("section","stats-panel");const heading=el("h2","","Awards");award.append(heading,el("p","sub","수상 기록 "+awards.length.toLocaleString("ko-KR")+"건"));
  const opts=el("div","facet-selects award-facets");
  filterSelect(opts,"수상 연도",state.awardYear,[["All","전체 연도"],...years],v=>{state.awardYear=v;state.awardPage=1;renderGrid()});
  filterSelect(opts,"수상 유형",state.awardType,[["All","전체 수상"],["ceremony","시상식"],["music-show","음악방송"]],v=>{state.awardType=v;state.awardPage=1;renderGrid()});award.append(opts);
  const range=pageWindow(awards.length,state.awardPage,12);state.awardPage=range.page;
  for(const v of awards.slice(range.start,range.end)){const r=el("div","award-row");const tag=el("span","award-type",v.type==="ceremony"?"시상식":"음악방송");const detail=el("div","award-detail");detail.append(el("h3","stat-title",v.title),el("p","award-meta",[v.ceremony,v.group,v.member,v.date].filter(Boolean).join(" · ")));const extra=[v.grade,v.wins?String(v.wins)+"승":null,v.work].filter(Boolean).join(" · ");if(extra)detail.append(el("p","award-meta",extra));const src=safeUrl(v.url)||safeUrl(v.source);if(src){const a=el("a","award-link","기록 보기 ↗");a.href=src;a.target="_blank";a.rel="noopener noreferrer";detail.append(a)}r.append(tag,detail);award.append(r)}
  if(!awards.length)award.append(el("p","sub","해당 수상 기록이 없습니다."));
  if(range.pages>1){const pager=el("nav","award-pager");pager.setAttribute("aria-label","수상 페이지");pager.append(pagerButtons(range,p=>{state.awardPage=p;renderGrid();$("#content-grid .stats-panel:last-child h2")?.scrollIntoView({block:"start"})}));award.append(pager)}
  g.append(panel,award);grid.append(g);$("#pagination").hidden=true
}
function goToPage(page){
  state.page=page;
  renderGrid();
  const title=$("#section-title");
  title.focus({preventScroll:true});
  title.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
function pagerButtons(range,go){
  const strip=el("div","page-buttons");
  function make(text,label,page,disabled=false,current=false){
    const b=button(text,"page-button"+(current?" is-current":""),null,()=>go(page));
    b.setAttribute("aria-label",label);b.disabled=disabled;
    if(current)b.setAttribute("aria-current","page");
    return b;
  }
  strip.append(make("‹","이전 페이지",range.page-1,range.page===1));
  for(const item of pageItems(range.page,range.pages)){
    if(typeof item==="number")strip.append(make(String(item),item+"페이지",item,false,item===range.page));
    else{const dots=el("span","page-ellipsis","…");dots.setAttribute("aria-hidden","true");strip.append(dots)}
  }
  strip.append(make("›","다음 페이지",range.page+1,range.page===range.pages));
  return strip;
}
function renderPager(count,range){
  const pager=$("#pagination");pager.replaceChildren();pager.hidden=count===0;if(!count)return;
  const summary=el("span","page-summary",range.page+" / "+range.pages+" 페이지 · "+count.toLocaleString("ko-KR")+"개");summary.setAttribute("aria-live","polite");
  pager.append(pagerButtons(range,goToPage),summary);
  if(range.pages>7){const form=el("form","page-jump");const input=el("input");input.type="number";input.min="1";input.max=String(range.pages);input.required=true;input.placeholder="페이지";input.setAttribute("aria-label","이동할 페이지");const b=el("button","chip","이동");b.type="submit";form.addEventListener("submit",e=>{e.preventDefault();goToPage(Number(input.value))});form.append(input,b);pager.append(form)}
}
// 재생 화면 키워드(그룹·멤버·채널·시리즈)는 목록의 기존 필터를 그대로 사용한다.
const memberGroup=Object.entries(memberData).reduce((map,[group,list])=>{for(const [name] of list)map[name]=group;return map},{});
player.setNavigator((kind,value)=>{
  if(kind==="group"){
    if(state.site!=="ika"||!["IVE","KiiiKiii"].includes(value))return false;
    state.group=value;state.expanded=value;state.member="ALL";resetFilters();
  }else if(kind==="member"){
    const group=memberGroup[value];
    if(!group)return false;
    if(group!==state.site||(state.site==="ika"&&state.expanded!==group))return false;
    state.member=value;resetFilters();
  }else if(kind==="channel"){
    state.channel=value;resetFilters();state.channel=value;
  }else{
    state.search=value;resetFilters();state.search=value;
    $("#search").value=value;$("#clear-search").hidden=false;
  }
  state.page=1;render();
  return true;
});
function renderGrid(){
  const grid=$("#content-grid");player.stopAll();grid.replaceChildren();player.refreshBadges();
  grid.className="video-grid"+(state.tab==="shorts"?" shorts-grid":"");
  $("#section-title").textContent=tabs.find(t=>t[0]===state.tab)[1];
  $("#sort").disabled=state.tab==="awards";
  const rows=baseRows();filters(rows);
  if(state.tab==="awards"){renderStats(grid);return}
  const list=archive.filter(data[state.site],state);
  $("#result-count").textContent=list.length.toLocaleString("ko-KR")+"개";
  const range=pageWindow(list.length,state.page,archive.pageSizeFor(state.tab));state.page=range.page;
  if(!list.length){
    const box=el("div","empty");box.append(el("strong","","선택한 조건에 맞는 콘텐츠가 없습니다."),el("p","","다른 멤버나 분류를 선택하거나 검색어를 지워 보세요."));grid.append(box);
  }else list.slice(range.start,range.end).forEach(v=>grid.append(card(v)));
  renderPager(list.length,range);
}
function renderNavAndGrid(){nav();renderGrid()}
function render(){document.body.dataset.site=state.site;$("#brand-subtitle").textContent=state.site==="ika"?"IVE · KiiiKiii":"USPEER";$("#footer-brand").textContent=state.site==="ika"?"IKAHIVE":"TIME FOR US";document.querySelectorAll("[data-site]").forEach(b=>{if(b.tagName==="BUTTON")b.setAttribute("aria-pressed",String(b.dataset.site===state.site))});hero();members();nav();renderGrid();}
document.querySelectorAll(".brand-switch button").forEach(b=>b.addEventListener("click",()=>{Object.assign(state,{site:b.dataset.site,group:b.dataset.site==="tfu"?"USPEER":"ALL",expanded:null,member:"ALL",tab:"contents",category:"All",search:"",sort:"latest",page:1});resetFilters();saveBrand();$("#search").value="";$("#sort").value="latest";$("#clear-search").hidden=true;render()}));
$("#search").addEventListener("input",e=>{state.search=e.target.value;state.page=1;state.awardPage=1;$("#clear-search").hidden=!e.target.value;renderGrid()});$("#clear-search").addEventListener("click",()=>{$("#search").value="";state.search="";state.page=1;state.awardPage=1;$("#clear-search").hidden=true;renderGrid();$("#search").focus()});$("#sort").addEventListener("change",e=>{state.sort=e.target.value;state.page=1;renderGrid()});window.CollabThumbs={invalidate(ids){let touched=false;for(const id of ids||[]){if(id in thumbStore){delete thumbStore[id];touched=true}thumbSession.delete(id)}if(touched)thumbSave()}};
window.addEventListener("collab:data",event=>{const y=window.scrollY;if(event.detail&&event.detail.thumbs)window.CollabThumbs.invalidate(event.detail.thumbs);render();player.refreshBadges();window.scrollTo(0,y)});render();

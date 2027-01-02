"use strict";
let data=window.ARCHIVE_PREVIEW||null;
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
const storedBrand=(()=>{try{return localStorage.getItem("collab.archive")}catch{return null}})();
// 앱은 URL로 사이트를 고정하고(다른 아카이브는 다른 페이지), 웹은 이 기기에서 마지막으로
// 본 아카이브를 기억한다. 둘 다 같은 스냅샷을 읽는다.
const boot=window.CollabEmbed?window.CollabEmbed.resolve(location.search,storedBrand):{site:"ika",group:"ALL",embed:false,locked:false};
const state={site:boot.site,group:boot.group,member:"ALL",tab:"contents",category:"All",search:"",sort:"latest",page:1,year:"All",channel:"All",platform:"All",format:"All",awardYear:"All",awardType:"All",awardPage:1};
try{const first=window.CollabFirstState;if(first&&first.site===state.site){for(const key of ["group","member","tab","category","sort","page","year","channel","platform","format","awardYear","awardType","awardPage"])if(key in first)state[key]=first[key]}}catch{}
function saveBrand(){if(boot.locked)return;try{localStorage.setItem("collab.archive",state.site)}catch{}}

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
function pickGroup(group){state.group=state.group===group?"ALL":group;state.member="ALL";resetFilters();render();}
function groupCard(name,asset){
  // 배너 전체가 그룹 선택 영역이다. 선택된 배너를 다시 누르면 전체 보기로 돌아온다.
  const card=el("button","hero-group"+(state.group===name?" selected":""));
  card.type="button";
  card.dataset.group=name;
  card.setAttribute("aria-pressed",String(state.group===name));
  card.setAttribute("aria-label",name+" 그룹");
  card.title=state.group===name?name+" 선택 해제 · 전체 보기":name+" 그룹 보기";
  card.append(img(asset,name+" 단체 사진","",true),el("span","group-name",name));
  card.addEventListener("click",()=>pickGroup(name));
  return card;
}
function hero(){
  const h=$("#hero");h.replaceChildren();
  h.classList.toggle("tfu-hero",state.site==="tfu");
  const intro=el("div","hero-intro");
  intro.append(el("h2","hero-title",state.site==="ika"?"IVE · KiiiKiii":"USPEER"),el("p","hero-sub",state.site==="ika"?"아이브와 키키의 영상 아카이브":"유스피어의 영상 아카이브"));
  if(state.site==="ika"){
    const group=el("div","group-select");
    group.setAttribute("role","group");
    group.setAttribute("aria-label","그룹 선택");
    for(const name of ["ALL","IVE","KiiiKiii"])group.append(button(name,"",state.group===name,()=>pickGroup(name)));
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
  section.hidden=false;
  m.replaceChildren();
  const focusMember=name=>{
    const next=document.querySelector('#members [data-member="'+name+'"]');
    if(next)next.focus({preventScroll:true});
  };
  const pickMember=name=>{
    // 같은 멤버를 다시 누르면 멤버 필터를 해제한다. 그룹 상태는 건드리지 않는다.
    state.member=state.member===name?"ALL":name;
    resetFilters();render();focusMember(name);
  };
  const memberButton=(name,asset,short,photo)=>{
    const b=button("","member"+(photo?" member-photo":""),state.member===name,()=>pickMember(name));
    b.dataset.member=name;
    if(photo){b.dataset.selected=String(state.member===name);b.setAttribute("aria-label",name+" 콘텐츠 필터");b.title=name+" 콘텐츠 필터";}
    else{b.setAttribute("aria-label",name);b.title=name;}
    const av=el("span","avatar"+(name==="ALL"?" logo":""));av.append(img(asset,name==="ALL"?"USPEER 로고":name));b.append(av,el("span","member-name",short||name));
    return b;
  };
  if(state.site==="tfu"){
    // USPEER는 단일 그룹 아카이브다. 전체 보기와 멤버 6명을 한 줄에 둔다.
    m.dataset.mode="grid";
    m.removeAttribute("data-overflow");
    m.setAttribute("aria-label","USPEER 멤버");
    const list=memberData.USPEER;
    const all=memberButton("ALL","uspeer-logo","ALL",true);
    all.classList.add("member-all");
    all.setAttribute("aria-label","USPEER 전체 콘텐츠");all.title="USPEER 전체 콘텐츠";
    m.append(all);
    for(const [name,asset,short] of list)m.append(memberButton(name,asset,short,true));
    m.style.setProperty("--member-cols",String(list.length+1));
  }else{
    // IVE는 좌측, KiiiKiii는 우측 절반이다. 그룹을 하나 고르면 반대쪽은 자리를
    // 지킨 채 사라지므로(모바일은 접힘) 멤버가 좌우로 움직이지 않는다.
    m.dataset.mode="split";
    m.removeAttribute("data-overflow");
    m.setAttribute("aria-label","멤버 필터");
    for(const [name,list] of [["IVE",memberData.IVE],["KiiiKiii",memberData.KiiiKiii]]){
      const block=el("div","member-group");
      block.dataset.group=name;
      const muted=state.group!=="ALL"&&state.group!==name;
      block.classList.toggle("is-muted",muted);
      if(muted){block.setAttribute("aria-hidden","true");block.inert=true}
      block.style.setProperty("--member-cols",String(list.length));
      for(const [member,asset,short] of list)block.append(memberButton(member,asset,short,false));
      m.append(block);
    }
  }
  $("#selected-member").textContent=state.member==="ALL"?"전체":state.member;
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
    im.classList.add("is-loaded");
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
  const im=el("img","image");im.alt="";im.width=1280;im.height=720;im.loading="lazy";im.decoding="async";
  const markLoaded=()=>im.classList.add("is-loaded");
  const customThumb=safeUrl(v.thumbnail);
  if(customThumb&&!/i\.ytimg\.com\/vi\//.test(customThumb)){
    im.addEventListener("load",markLoaded,{once:true});
    im.addEventListener("error",()=>hydrateThumb(im,v.id));
    im.src=customThumb;
    if(im.complete&&im.naturalWidth)markLoaded();
  }else hydrateThumb(im,v.id);
  thumb.append(im);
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
    state.group=value;state.member="ALL";resetFilters();
  }else if(kind==="member"){
    const group=memberGroup[value];
    if(!group)return false;
    const visible=state.site==="tfu"?group==="USPEER":(group!=="USPEER"&&(state.group==="ALL"||state.group===group));
    if(!visible)return false;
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
function firstPaintRows(rows){
  const fields=["id","title","date","group","members","tab","bucket","channel","duration","shorts","category","platform","thumbnail","desc","views","observed","released","source_kind"];
  return rows.map(v=>{const out={};for(const key of fields)if(v[key]!==undefined)out[key]=v[key];return out});
}
let firstPaintPending=null,firstPaintTimer=0;
function flushFirstPaint(){
  if(!firstPaintPending)return;
  try{localStorage.setItem("collab.firstpage.v2",JSON.stringify(firstPaintPending))}catch{}
  firstPaintPending=null;
}
function saveFirstPaint(rows){
  if(state.search||state.page!==1||!rows.length)return;
  const grid=$("#content-grid");if(!grid)return;
  const payload={state:{site:state.site,group:state.group,member:state.member,tab:state.tab,category:state.category,sort:state.sort,page:state.page,year:state.year,channel:state.channel,platform:state.platform,format:state.format,awardYear:state.awardYear,awardType:state.awardType,awardPage:state.awardPage},membersHidden:$("#members-section").hidden,html:{hero:$("#hero").innerHTML,members:$("#members").innerHTML,nav:$("#primary-nav").innerHTML,filters:$("#filters").innerHTML,facets:$("#facets").innerHTML,grid:grid.innerHTML,pager:$("#pagination").innerHTML},text:{count:$("#result-count").textContent,title:$("#section-title").textContent,subtitle:$("#brand-subtitle").textContent,footerBrand:$("#footer-brand").textContent,footerStatus:$("#footer-status").textContent},rows:firstPaintRows(rows)};
  let all={};try{all=JSON.parse(localStorage.getItem("collab.firstpage.v2")||"{}")}catch{}
  all[state.site]=payload;
  firstPaintPending=all;
  clearTimeout(firstPaintTimer);
  firstPaintTimer=setTimeout(()=>{
    if(window.requestIdleCallback)requestIdleCallback(flushFirstPaint,{timeout:1000});
    else flushFirstPaint();
  },250);
}
window.addEventListener("pagehide",flushFirstPaint);
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushFirstPaint()});
function gridSignature(){
  if(!data)return "";
  const list=archive.filter(data[state.site],state);
  const range=pageWindow(list.length,state.page,archive.pageSizeFor(state.tab));
  return state.site+"|"+state.tab+"|"+range.page+"|"+list.length+"|"+list.slice(range.start,range.end).map(v=>v.id).join(",");
}
let drawnSignature="";
function renderGrid(){
  if(!data)return;
  // The visible tab is the only data the drawer insists on. A search or a
  // site-wide filter reads every tab, so those ask for the whole archive.
  if(window.CollabArchive){
    const siteWide=Boolean(state.search)||state.year!=="All"||state.channel!=="All"||state.group!=="ALL"||state.member!=="ALL"||state.category!=="All";
    if(siteWide)window.CollabArchive.ensureSite(state.site).catch(()=>{});
    else window.CollabArchive.ensure(state.site,state.tab).catch(()=>{});
  }
  const grid=$("#content-grid");player.stopAll();grid.replaceChildren();player.refreshBadges();
  grid.removeAttribute("aria-busy");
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
  }else{const pageRows=list.slice(range.start,range.end);pageRows.forEach(v=>grid.append(card(v)));renderPager(list.length,range);saveFirstPaint(pageRows);drawnSignature=gridSignature();return}
  renderPager(list.length,range);
  drawnSignature=gridSignature();
}
function renderNavAndGrid(){nav();renderGrid()}
// The footer must not claim a fixed date: the snapshot moves with every source
// update, and the sync pass stamps each successful version check on the archive.
function footerStatus(){
  const meta=(window.ARCHIVE_PREVIEW&&window.ARCHIVE_PREVIEW.meta)||{};
  const snapshot=String(meta.snapshot||"").replace(/-/g,".");
  const base=snapshot?`저장소 스냅샷 ${snapshot}`:"저장소 스냅샷";
  const stamp=new Date((meta[state.site]||{}).syncedAt||NaN);
  if(Number.isNaN(stamp.getTime()))return `${base} · 자동 갱신 대기`;
  const clock=`${String(stamp.getHours()).padStart(2,"0")}:${String(stamp.getMinutes()).padStart(2,"0")}`;
  return `${base} · 자동 갱신 ${clock} 확인`;
}
function render(){if(!data)return;document.body.dataset.site=state.site;if(boot.locked){document.documentElement.dataset.embed="1";document.querySelectorAll(".brand-switch [data-site]").forEach(b=>{b.hidden=b.dataset.site!==state.site});const sep=document.querySelector(".brand-sep");if(sep)sep.hidden=true}$("#brand-subtitle").textContent=state.site==="ika"?"IVE · KiiiKiii":"USPEER";$("#footer-brand").textContent=state.site==="ika"?"IKAHIVE":"TIME FOR US";$("#footer-status").textContent=footerStatus();document.querySelectorAll("[data-site]").forEach(b=>{if(b.tagName==="BUTTON")b.setAttribute("aria-pressed",String(b.dataset.site===state.site))});hero();members();nav();renderGrid();}
document.querySelectorAll(".brand-switch button").forEach(b=>b.addEventListener("click",()=>{
  if(boot.locked)return;Object.assign(state,{site:b.dataset.site,group:b.dataset.site==="tfu"?"USPEER":"ALL",member:"ALL",tab:"contents",category:"All",search:"",sort:"latest",page:1});resetFilters();saveBrand();$("#search").value="";$("#sort").value="latest";$("#clear-search").hidden=true;render()}));
let searchTimer=0;$("#search").addEventListener("input",e=>{state.search=e.target.value;state.page=1;state.awardPage=1;$("#clear-search").hidden=!e.target.value;if(window.CollabArchive)window.CollabArchive.ensureSite(state.site).catch(()=>{});clearTimeout(searchTimer);searchTimer=setTimeout(renderGrid,120)});$("#clear-search").addEventListener("click",()=>{$("#search").value="";state.search="";state.page=1;state.awardPage=1;$("#clear-search").hidden=true;renderGrid();$("#search").focus()});$("#sort").addEventListener("change",e=>{state.sort=e.target.value;state.page=1;renderGrid()});window.CollabThumbs={invalidate(ids){let touched=false;for(const id of ids||[]){if(id in thumbStore){delete thumbStore[id];touched=true}thumbSession.delete(id)}if(touched)thumbSave()}};
// A chunk that lands off-screen must not rebuild the grid: the visible page is
// compared with what is on screen and repainted only when it really moved.
document.addEventListener("collab:rows",()=>{if(!data)return;const next=gridSignature();if(next===drawnSignature)return;const y=window.scrollY;renderGrid();window.scrollTo(0,y)});
window.addEventListener("collab:sync",()=>{$("#footer-status").textContent=footerStatus()});window.addEventListener("collab:data",event=>{const y=window.scrollY;if(event.detail&&event.detail.thumbs)window.CollabThumbs.invalidate(event.detail.thumbs);render();player.refreshBadges();window.scrollTo(0,y)});
const firstRender=()=>{data=window.ARCHIVE_PREVIEW||data;render();player.refreshBadges()};
if(window.CollabArchive){
  // Only one chunk has to arrive before the first rows are drawn; the rest of
  // the archive catches up while the browser is idle.
  window.CollabArchive.hint(state.site,state.tab);
  window.CollabArchive.ready().then(firstRender);
}else if(data)firstRender();
else window.addEventListener("collab:archive",firstRender,{once:true});


// Website asset cache, without an installation prompt.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(error => console.warn("Website cache unavailable", error));

"use strict";
/* YouTube preview and watch playback ported from IKAHIVE-Web / TIME-FOR-US-Web.
   One iframe at a time, created only on user intent, torn down on exit. */
(function(){
const YT_ORIGIN="https://www.youtube-nocookie.com";
const HOVER_DELAY=500;
const NEW_WINDOW=7200000;
const STATE_PLAYING=1,STATE_PAUSED=2,STATE_ENDED=0;

function post(iframe,func,args){
  if(!iframe||!iframe.contentWindow)return;
  iframe.contentWindow.postMessage(JSON.stringify({event:"command",func,args:args||[]}),YT_ORIGIN);
}
function listen(iframe,id){
  if(!iframe||!iframe.contentWindow)return;
  iframe.contentWindow.postMessage(JSON.stringify({event:"listening",id:id,channel:"widget"}),YT_ORIGIN);
}
function readMessage(data){
  if(!data)return null;
  let parsed;
  try{parsed=typeof data==="string"?JSON.parse(data):data}catch{return null}
  if(!parsed||typeof parsed!=="object")return null;
  const out={event:parsed.event};
  if(parsed.event==="onStateChange"||parsed.event==="onError")out.state=typeof parsed.info==="number"?parsed.info:undefined;
  if(parsed.event==="infoDelivery"&&parsed.info&&typeof parsed.info==="object"){
    out.time=typeof parsed.info.currentTime==="number"?parsed.info.currentTime:undefined;
    out.duration=typeof parsed.info.duration==="number"?parsed.info.duration:undefined;
    out.state=typeof parsed.info.playerState==="number"?parsed.info.playerState:undefined;
  }
  return out;
}
/* A single dispatcher keeps listener count flat no matter how many cards exist. */
const frames=new Map();
window.addEventListener("message",event=>{
  const handler=frames.get(event.source);
  if(handler)handler(event);
});

const hoverCapable=()=>window.matchMedia&&matchMedia("(hover:hover) and (pointer:fine)").matches;
function originParam(){return encodeURIComponent(location.origin||"")}
function clock(seconds){
  const total=Math.max(0,Math.floor(seconds||0));
  const h=Math.floor(total/3600),m=Math.floor(total%3600/60),s=total%60;
  return h?h+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0"):m+":"+String(s).padStart(2,"0");
}

/* ---------- NEW badge: published_at only, one shared expiry timer ---------- */
const badges=new Set();
let badgeTimer=0;
function publishedMs(video){
  const raw=video&&typeof video.published_at==="string"?video.published_at.trim():"";
  if(!raw)return NaN;
  return Date.parse(raw);
}
function isNewUpload(video,now){
  const at=publishedMs(video);
  if(!Number.isFinite(at))return false;
  const age=(now||Date.now())-at;
  return Number.isFinite(age)&&age>=0&&age<NEW_WINDOW;
}
function scheduleBadges(){
  if(badgeTimer){clearTimeout(badgeTimer);badgeTimer=0}
  const now=Date.now();
  let next=Infinity;
  for(const entry of [...badges]){
    const remaining=entry.expires-now;
    if(remaining<=0){
      badges.delete(entry);
      if(entry.node.isConnected)entry.node.remove();
      continue;
    }
    if(remaining<next)next=remaining;
  }
  if(Number.isFinite(next))badgeTimer=setTimeout(scheduleBadges,Math.min(next+50,2147483000));
}
function newBadge(video){
  if(!isNewUpload(video))return null;
  const node=document.createElement("span");
  node.className="thumb-new";
  node.textContent="NEW";
  node.setAttribute("aria-label","신규 업로드");
  node.title="업로드 2시간 이내";
  badges.add({node:node,expires:publishedMs(video)+NEW_WINDOW});
  scheduleBadges();
  return node;
}
function refreshBadges(){
  const now=Date.now();
  for(const entry of [...badges]){
    if(!entry.node.isConnected){badges.delete(entry);continue}
    if(entry.expires-now<=0){badges.delete(entry);entry.node.remove()}
  }
  scheduleBadges();
}

/* ---------- hover preview ---------- */
let activePreview=null;
let sessionMuted=true;

function previewSrc(id){
  return YT_ORIGIN+"/embed/"+encodeURIComponent(id)+"?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&modestbranding=1&rel=0&loop=0&playsinline=1&iv_load_policy=3&cc_load_policy=0&enablejsapi=1&origin="+originParam();
}

function buildPreviewControls(thumb){
  const wrap=document.createElement("div");
  wrap.className="preview-ui";
  const ctls=document.createElement("div");
  ctls.className="preview-ctls";
  const mute=document.createElement("button");
  mute.type="button";mute.className="preview-ctl";mute.dataset.ctl="mute";
  mute.setAttribute("aria-label","미리보기 소리 켜기");mute.title="미리보기 소리";
  mute.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6.2h2.1L8 4.1v7.8L5.1 9.8H3V6.2Z" fill="currentColor"/><path class="wave" d="M10.1 6.1a2.4 2.4 0 0 1 0 3.8M11.7 4.8a4.2 4.2 0 0 1 0 6.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/><path class="slash" d="m10 6.2 3.2 3.6M13.2 6.2 10 9.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const cc=document.createElement("button");
  cc.type="button";cc.className="preview-ctl is-cc";cc.dataset.ctl="cc";
  cc.textContent="CC";cc.setAttribute("aria-label","미리보기 자막 켜기");cc.setAttribute("aria-pressed","false");cc.title="미리보기 자막";
  const expand=document.createElement("button");
  expand.type="button";expand.className="preview-ctl";expand.dataset.ctl="expand";
  expand.setAttribute("aria-label","크게 보기");expand.title="크게 보기";
  expand.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 6.1V3.2H6M10 3.2h2.8V6M12.8 10v2.8H10M6 12.8H3.2V10" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  ctls.append(mute,cc,expand);
  const bar=document.createElement("div");
  bar.className="preview-progress";bar.setAttribute("role","slider");bar.setAttribute("aria-label","미리보기 재생 위치");
  bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax","100");bar.setAttribute("aria-valuenow","0");bar.tabIndex=0;
  const fill=document.createElement("span");bar.append(fill);
  wrap.append(ctls,bar);
  thumb.append(wrap);
  return {wrap:wrap,mute:mute,cc:cc,expand:expand,bar:bar,fill:fill};
}

function attachPreview(thumb,video,openWatch){
  if(!video||!video.id||video.tab==="notice")return;
  if(!hoverCapable())return;
  // Controls are created on the first hover so an idle list stays as light as before.
  let ui=null,uiBound=false;
  let iframe=null,timer=0,ticker=0,muted=true,captions=false,time=null,duration=Number(video.duration)||0,startedAt=0,ended=false;
  const frameId="collab-preview-"+video.id;

  function stop(){
    if(timer){clearTimeout(timer);timer=0}
    if(ticker){clearInterval(ticker);ticker=0}
    if(iframe){
      frames.delete(iframe.contentWindow);
      iframe.remove();
      iframe=null;
    }
    thumb.classList.remove("is-previewing");
    if(ui){
      ui.wrap.classList.remove("is-live");
      ui.bar.setAttribute("aria-valuenow","0");
      ui.fill.style.width="0%";
      ui.cc.classList.remove("is-on");ui.cc.setAttribute("aria-pressed","false");
      ui.mute.classList.remove("is-on");
    }
    captions=false;time=null;duration=Number(video.duration)||0;ended=false;
    if(activePreview&&activePreview.id===video.id)activePreview=null;
  }
  function paint(){
    if(!ui)return;
    const wall=startedAt?(Date.now()-startedAt)/1000:0;
    const elapsed=Math.max(0,time==null?wall:time);
    const total=duration||Number(video.duration)||0;
    const ratio=total>0?Math.min(100,elapsed/total*100):0;
    ui.fill.style.width=ratio+"%";
    ui.bar.setAttribute("aria-valuenow",String(Math.round(ratio)));
    ui.bar.setAttribute("aria-valuetext",clock(elapsed)+" / "+clock(total));
    if(activePreview&&activePreview.id===video.id)activePreview.time=elapsed;
  }
  function seek(seconds){
    const total=duration||Number(video.duration)||0;
    const next=Math.max(0,total>0?Math.min(seconds,Math.max(0,total-0.25)):seconds);
    time=next;ended=false;
    post(iframe,"seekTo",[next,true]);
    post(iframe,"playVideo");
    paint();
  }
  function seekFromPointer(event){
    const rect=ui.bar.getBoundingClientRect();
    const ratio=rect.width>0?Math.min(1,Math.max(0,(event.clientX-rect.left)/rect.width)):0;
    const total=duration||Number(video.duration)||0;
    if(total>0)seek(ratio*total);
  }
  function applyMute(next){
    muted=next;sessionMuted=next;
    if(!ui)return;
    ui.mute.classList.toggle("is-on",!next);
    ui.mute.setAttribute("aria-label",next?"미리보기 소리 켜기":"미리보기 소리 끄기");
    if(!next)post(iframe,"setVolume",[100]);
    post(iframe,next?"mute":"unMute");
    setTimeout(()=>{
      if(!iframe)return;
      if(!next)post(iframe,"setVolume",[100]);
      post(iframe,next?"mute":"unMute");
    },160);
  }
  function applyCaptions(next){
    captions=next;
    if(!ui)return;
    ui.cc.classList.toggle("is-on",next);
    ui.cc.setAttribute("aria-pressed",String(next));
    ui.cc.setAttribute("aria-label",next?"미리보기 자막 끄기":"미리보기 자막 켜기");
    const apply=on=>{
      if(on){post(iframe,"loadModule",["captions"]);post(iframe,"setOption",["captions","reload",true]);post(iframe,"setOption",["captions","track",{languageCode:"ko"}])}
      else{post(iframe,"setOption",["captions","track",{}]);post(iframe,"unloadModule",["captions"])}
    };
    apply(next);
    setTimeout(()=>{if(iframe)apply(captions)},180);
  }
  function start(){
    if(iframe)return;
    if(!ui){ui=buildPreviewControls(thumb);bindControls()}
    if(activePreview&&activePreview.stop)activePreview.stop();
    iframe=document.createElement("iframe");
    iframe.className="thumb-preview-frame";
    iframe.src=previewSrc(video.id);
    iframe.title="";
    iframe.tabIndex=-1;
    iframe.setAttribute("allow","autoplay; encrypted-media; picture-in-picture");
    iframe.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
    iframe.addEventListener("load",()=>{
      listen(iframe,frameId);
      post(iframe,"addEventListener",["onStateChange"]);
      if(muted)post(iframe,"mute");else{post(iframe,"setVolume",[100]);post(iframe,"unMute")}
      if(captions)applyCaptions(true);
    });
    frames.set(iframe.contentWindow,event=>{
      if(event.origin!==YT_ORIGIN&&event.origin!=="https://www.youtube.com")return;
      const info=readMessage(event.data);
      if(!info)return;
      if(info.duration>0)duration=info.duration;
      if(info.time!=null)time=info.time;
      if(info.state===STATE_ENDED&&!ended){ended=true;post(iframe,"pauseVideo")}
      paint();
    });
    thumb.insertBefore(iframe,thumb.firstChild);
    thumb.classList.add("is-previewing");
    ui.wrap.classList.add("is-live");
    muted=sessionMuted;captions=false;time=null;startedAt=Date.now();ended=false;
    ui.mute.classList.toggle("is-on",!muted);
    ui.mute.setAttribute("aria-label",muted?"미리보기 소리 켜기":"미리보기 소리 끄기");
    ui.cc.classList.remove("is-on");ui.cc.setAttribute("aria-pressed","false");
    activePreview={id:video.id,time:0,stop:stop};
    ticker=setInterval(paint,100);
  }

  thumb.addEventListener("mouseenter",()=>{
    if(timer)clearTimeout(timer);
    timer=setTimeout(start,HOVER_DELAY);
  });
  thumb.addEventListener("mouseleave",()=>{stop()});
  thumb.addEventListener("pointerdown",event=>{if(event.pointerType!=="mouse")stop()},{passive:true});

  const stopCtl=event=>{event.preventDefault();event.stopPropagation()};
  function bindControls(){
    if(uiBound)return;
    uiBound=true;
    ui.mute.addEventListener("pointerdown",stopCtl);
    ui.mute.addEventListener("click",event=>{stopCtl(event);applyMute(!muted)});
    ui.cc.addEventListener("pointerdown",stopCtl);
    ui.cc.addEventListener("click",event=>{stopCtl(event);applyCaptions(!captions)});
    ui.expand.addEventListener("pointerdown",stopCtl);
    ui.expand.addEventListener("click",event=>{stopCtl(event);const at=activePreview&&activePreview.id===video.id?activePreview.time:0;stop();openWatch(video,at)});
    ui.bar.addEventListener("pointerdown",event=>{
      stopCtl(event);
      if(event.pointerType==="mouse"&&event.button!==0)return;
      ui.bar.setPointerCapture(event.pointerId);
      seekFromPointer(event);
    });
    ui.bar.addEventListener("pointermove",event=>{
      if(!ui.bar.hasPointerCapture(event.pointerId))return;
      stopCtl(event);
      seekFromPointer(event);
    });
    const release=event=>{
      stopCtl(event);
      if(ui.bar.hasPointerCapture(event.pointerId))ui.bar.releasePointerCapture(event.pointerId);
    };
    ui.bar.addEventListener("pointerup",release);
    ui.bar.addEventListener("pointercancel",release);
    ui.bar.addEventListener("click",event=>{stopCtl(event);seekFromPointer(event)});
    ui.bar.addEventListener("keydown",event=>{
      if(!iframe)return;
      const step=event.shiftKey?30:5;
      if(event.key==="ArrowRight"){stopCtl(event);seek((time||0)+step)}
      else if(event.key==="ArrowLeft"){stopCtl(event);seek(Math.max(0,(time||0)-step))}
    });
  }
  thumb.__collabPreview={stop:stop};
}

function stopAll(){
  if(activePreview&&activePreview.stop)activePreview.stop();
  activePreview=null;
}

/* ---------- watch screen ---------- */
let dialog=null,host=null,pushed=false,current=null,watchFrame=null,watchTimer=0,watchHandler=null;

function watchSrc(id,startAt){
  const params=new URLSearchParams({autoplay:"1",playsinline:"1",rel:"0",modestbranding:"1",enablejsapi:"1",iv_load_policy:"3",cc_load_policy:"0",loop:"0"});
  if(location.origin)params.set("origin",location.origin);
  if(startAt>0)params.set("start",String(Math.floor(startAt)));
  return YT_ORIGIN+"/embed/"+encodeURIComponent(id)+"?"+params.toString();
}
function watchUrl(video){
  const direct=typeof video.url==="string"&&/^https:\/\//.test(video.url)?video.url:null;
  if(direct)return direct;
  return "https://www.youtube.com/"+(video.shorts?"shorts/":"watch?v=")+encodeURIComponent(video.id);
}

function setWatchError(message,code){
  const box=dialog.querySelector("#watch-error");
  const text=dialog.querySelector("#watch-error-text");
  text.textContent=message;
  const open=dialog.querySelector("#watch-error-open");
  open.hidden=!code||code===100;
  box.hidden=false;
}
function clearWatchError(){
  dialog.querySelector("#watch-error").hidden=true;
}
function markWatchReady(){
  if(watchTimer){clearTimeout(watchTimer);watchTimer=0}
  dialog.classList.remove("is-loading");
}
function destroyWatchFrame(){
  if(watchHandler&&watchFrame){
    frames.delete(watchFrame.contentWindow);
    watchHandler=null;
  }
  if(watchFrame){watchFrame.remove();watchFrame=null}
  if(watchTimer){clearTimeout(watchTimer);watchTimer=0}
}
function mountWatchFrame(video,startAt){
  destroyWatchFrame();
  clearWatchError();
  dialog.classList.add("is-loading");
  const frame=document.createElement("iframe");
  frame.className="watch-frame";
  frame.src=watchSrc(video.id,startAt||0);
  frame.title=video.title||"영상 재생";
  frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen";
  frame.allowFullscreen=true;
  frame.setAttribute("referrerpolicy","strict-origin-when-cross-origin");
  frame.addEventListener("load",()=>{
    listen(frame,"collab-watch");
    post(frame,"addEventListener",["onStateChange"]);
    post(frame,"addEventListener",["onError"]);
    post(frame,"addEventListener",["onReady"]);
  });
  watchHandler=event=>{
    if(event.origin!==YT_ORIGIN&&event.origin!=="https://www.youtube.com")return;
    const info=readMessage(event.data);
    if(!info)return;
    if(info.event==="onError"){markWatchReady();setWatchError(info.state===100?"영상을 찾을 수 없습니다. 삭제되었거나 비공개 상태입니다.":"이 영상은 외부 사이트에서 재생할 수 없습니다.",info.state);return}
    if(info.state===STATE_PLAYING||info.time!=null||info.event==="onReady")markWatchReady();
  };
  host.append(frame);
  watchFrame=frame;
  frames.set(frame.contentWindow,event=>watchHandler&&watchHandler(event));
  watchTimer=setTimeout(()=>{
    if(!dialog.classList.contains("is-loading"))return;
    markWatchReady();
    setWatchError("영상 준비가 지연되고 있습니다. 잠시 후 다시 시도하거나 원문에서 시청하세요.",5);
  },12000);
}

const meta=window.ArchiveMeta;
let navigator=null;

function setNavigator(fn){navigator=fn}
function navigate(tag){
  if(!navigator)return;
  if(navigator(tag.kind,tag.value)!==false)requestClose();
}

/* Original watch panel: title, date/time, keyword chips (group · members ·
   channel · series), then the stored description with its own hashtags.
   Collapsed view keeps four hashtag chips and four body lines behind one toggle. */
function fillWatch(video){
  const shorts=Boolean(video.shorts);
  dialog.classList.toggle("is-shorts",shorts);
  const split=meta.splitTitleHashtags(video.title||"");
  dialog.querySelector("#watch-title").textContent=split.title||video.title||"";
  const when=meta.stamp(video);
  dialog.querySelector("#watch-date").textContent=when.date;
  const timeNode=dialog.querySelector("#watch-time");
  timeNode.textContent=when.time;
  timeNode.hidden=!when.time;
  const tags=dialog.querySelector("#watch-tags");
  tags.replaceChildren();
  for(const tag of meta.playerTags(video)){
    const chip=document.createElement("button");
    chip.type="button";
    chip.className="watch-tag";
    chip.dataset.kind=tag.kind;
    chip.textContent=tag.label;
    if(tag.kind==="member")chip.style.setProperty("--tag-accent",meta.signatureColor(tag.value));
    chip.addEventListener("click",event=>{event.preventDefault();navigate(tag)});
    tags.append(chip);
  }
  tags.hidden=!tags.childNodes.length;
  const text=meta.description(video);
  const hashtags=[...new Set([...meta.originalHashtags(video),...split.tags])];
  const tagOnly=meta.descriptionTagOnly(text,hashtags);
  const desc=dialog.querySelector("#watch-desc");
  desc.textContent=tagOnly.body;
  desc.hidden=!tagOnly.body;
  dialog.querySelector("#watch-note").hidden=!tagOnly.note;
  const hash=dialog.querySelector("#watch-hash");
  hash.replaceChildren();
  for(const tag of hashtags){
    const chip=document.createElement("span");
    chip.textContent=tag;
    chip.title=tag;
    hash.append(chip);
  }
  hash.hidden=!hashtags.length;
  dialog.querySelector("#watch-details").hidden=!tagOnly.body&&!hashtags.length&&!tagOnly.note;
  resetDetails(hashtags.length);
  const length=dialog.querySelector("#watch-length");
  length.textContent=clock(video.duration||0);
  length.hidden=!(video.duration>0);
  const src=dialog.querySelector("#watch-source");
  src.href=watchUrl(video);
  src.setAttribute("aria-label","YouTube 원문 열기");
  src.title="YouTube 원문 열기";
}

function resetDetails(hashCount){
  const box=dialog.querySelector("#watch-details");
  const more=dialog.querySelector("#watch-more");
  box.classList.add("is-clamped");
  more.hidden=true;
  more.setAttribute("aria-expanded","false");
  more.textContent="…더보기";
  requestAnimationFrame(()=>{
    const desc=dialog.querySelector("#watch-desc");
    const clipped=!desc.hidden&&desc.scrollHeight>desc.clientHeight+1;
    more.hidden=!(clipped||(hashCount||0)>meta.HASHTAG_PREVIEW_LIMIT);
  });
}

function toggleDetails(){
  const box=dialog.querySelector("#watch-details");
  const more=dialog.querySelector("#watch-more");
  const open=box.classList.contains("is-clamped");
  box.classList.toggle("is-clamped",!open);
  more.setAttribute("aria-expanded",String(open));
  more.textContent=open?"접기":"…더보기";
}

function doClose(){
  if(!dialog||!dialog.open)return;
  destroyWatchFrame();
  current=null;
  if(dialog.open)dialog.close();
  document.body.classList.remove("watch-open");
}
function requestClose(){
  if(pushed){pushed=false;history.back()}
  else doClose();
}

function open(video,startAt){
  if(!dialog||!video||video.tab==="notice"||!video.id)return false;
  const handoff=activePreview&&activePreview.id===video.id?activePreview.time:0;
  stopAll();
  current=video;
  fillWatch(video);
  mountWatchFrame(video,(startAt||0)>0?startAt:handoff);
  if(!dialog.open){
    document.body.classList.add("watch-open");
    dialog.showModal();
    pushed=true;
    try{history.pushState({collabWatch:video.id},"","#watch")}catch{pushed=false}
  }
  const closeBtn=dialog.querySelector("#watch-close");
  if(closeBtn)closeBtn.focus({preventScroll:true});
  return true;
}

function init(){
  dialog=document.getElementById("watch-dialog");
  if(!dialog)return;
  host=dialog.querySelector("#watch-host");
  dialog.querySelector("#watch-close").addEventListener("click",requestClose);
  dialog.querySelector("#watch-more").addEventListener("click",toggleDetails);
  dialog.querySelector("#watch-retry").addEventListener("click",()=>{
    if(current)mountWatchFrame(current,0);
  });
  dialog.addEventListener("cancel",event=>{event.preventDefault();requestClose()});
  dialog.addEventListener("click",event=>{if(event.target===dialog)requestClose()});
  dialog.addEventListener("close",()=>{
    destroyWatchFrame();
    document.body.classList.remove("watch-open");
  });
  window.addEventListener("popstate",()=>{if(dialog.open){pushed=false;doClose()}});
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden)stopAll();
    else refreshBadges();
  });
  window.addEventListener("online",refreshBadges);
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);
else init();

window.CollabPlayer={
  attachPreview:attachPreview,
  stopAll:stopAll,
  open:open,
  close:requestClose,
  setNavigator:setNavigator,
  newBadge:newBadge,
  refreshBadges:refreshBadges,
  isNewUpload:isNewUpload,
  canPreview:hoverCapable,
  watchUrl:watchUrl
};
})();

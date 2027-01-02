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

/* ---------- watch screen (IKAHIVE Android 1.0.4 structure) ---------- */
let dialog=null,host=null,pushed=false,current=null,watchFrame=null,watchTimer=0,watchHandler=null;
let watchTime=0,watchDuration=0,watchPlaying=false,watchPausedBySuspend=false;
let watchSeekIntent=null,watchSeekTimer=0,watchLastDispatch=0,watchLastValue=null;
let savedScroll=0,watchBound=false;

/* IKAHIVE's application-owned seek: repeated inputs accumulate from the latest
   intended target, the first dispatches immediately, the rest coalesce. */
const SEEK_COALESCE_MS=150,SEEK_SETTLE_MS=1200,SEEK_MARGIN=0.4;
const ORIENT_KEY="collab_watch_orientation_v1";
const SIZE_KEY="collab_watch_size_v1";
const SIZE_MIN=50,SIZE_MAX=100;
let watchSize=SIZE_MAX,resizeGesture=null,resizeTapAt=0;
function sizeMode(){return current&&current.shorts?"shorts":"normal"}
function readWatchSizes(){try{const value=JSON.parse(localStorage.getItem(SIZE_KEY)||"{}");return value&&typeof value==="object"&&!Array.isArray(value)?value:{}}catch{return{}}}
function clampWatchSize(value){const number=Number(value);return Number.isFinite(number)?Math.max(SIZE_MIN,Math.min(SIZE_MAX,Math.round(number))):SIZE_MAX}
function setWatchSize(value,save=false){
  watchSize=clampWatchSize(value);
  dialog.style.setProperty("--watch-scale",String(watchSize/100));
  const grip=dialog.querySelector("#watch-resize");
  grip.setAttribute("aria-valuenow",String(watchSize));
  grip.setAttribute("aria-valuetext",watchSize+"%");
  if(save){try{const all=readWatchSizes();all[sizeMode()]=watchSize;localStorage.setItem(SIZE_KEY,JSON.stringify(all))}catch{}}
}
function applySavedWatchSize(){setWatchSize(readWatchSizes()[sizeMode()]??SIZE_MAX)}
function bindWatchResize(){
  const grip=dialog.querySelector("#watch-resize");
  if(!grip)return;
  grip.addEventListener("pointerdown",event=>{
    if(resizeGesture||!event.isPrimary||event.button!==0)return;
    const baseHeight=host.getBoundingClientRect().height/(watchSize/100);
    if(!(baseHeight>0))return;
    event.preventDefault();grip.setPointerCapture(event.pointerId);
    resizeGesture={id:event.pointerId,y:event.clientY,start:watchSize,baseHeight,moved:false};
    grip.classList.add("is-dragging");
  });
  grip.addEventListener("pointermove",event=>{
    if(!resizeGesture||event.pointerId!==resizeGesture.id)return;
    const dy=event.clientY-resizeGesture.y;
    if(Math.abs(dy)>4)resizeGesture.moved=true;
    if(resizeGesture.moved)setWatchSize(resizeGesture.start+dy/resizeGesture.baseHeight*100);
  });
  const finish=(event,cancel=false)=>{
    if(!resizeGesture||resizeGesture.id!==event.pointerId)return;
    const moved=resizeGesture.moved;
    resizeGesture=null;grip.classList.remove("is-dragging");
    if(grip.hasPointerCapture(event.pointerId))grip.releasePointerCapture(event.pointerId);
    if(moved){resizeTapAt=0;setWatchSize(watchSize,true);return}
    if(cancel){resizeTapAt=0;return}
    const now=Date.now();
    if(resizeTapAt&&now-resizeTapAt<350){resizeTapAt=0;setWatchSize(SIZE_MAX,true)}
    else resizeTapAt=now;
  };
  grip.addEventListener("pointerup",event=>finish(event));
  grip.addEventListener("pointercancel",event=>finish(event,true));
  grip.addEventListener("lostpointercapture",event=>finish(event,true));
  grip.addEventListener("keydown",event=>{
    let next;
    if(event.key==="ArrowUp"||event.key==="ArrowRight")next=watchSize+5;
    else if(event.key==="ArrowDown"||event.key==="ArrowLeft")next=watchSize-5;
    else if(event.key==="Home")next=SIZE_MIN;
    else if(event.key==="End"||event.key==="Enter"||event.key===" ")next=SIZE_MAX;
    else return;
    event.preventDefault();setWatchSize(next,true);
  });
  dialog.addEventListener("close",()=>{resizeGesture=null;resizeTapAt=0;grip.classList.remove("is-dragging")});
}

function orientationStore(){try{return JSON.parse(localStorage.getItem(ORIENT_KEY)||"{}")}catch{return{}}}
function orientationFor(id){return orientationStore()[id]||null}

/* A portrait video (Shorts) asks the native shell to lock portrait; everything
   else starts landscape and leaves fullscreen when the device returns upright. */
function watchMode(){
  // A Shorts video always opens fullscreen in its native portrait shape. A
  // deliberate turn can still rotate it; the next open starts portrait again.
  if(current&&current.shorts)return "auto-portrait";
  const pref=current?orientationFor(current.id):null;
  if(pref==="portrait"||pref==="landscape")return pref;
  return "auto-landscape";
}
function notifyWatchMode(){try{if(window.CollabWatch)window.CollabWatch.postMessage(watchMode())}catch{}}
function rememberOrientation(mode){
  if(!current)return false;
  try{
    const all=orientationStore();
    if(mode==="portrait"||mode==="landscape")all[current.id]=mode;else delete all[current.id];
    localStorage.setItem(ORIENT_KEY,JSON.stringify(all));
  }catch{}
  notifyWatchMode();
  return true;
}

/* Official controls and fullscreen for both shapes; Shorts loops in portrait. */
function watchSrc(video,startAt){
  const shorts=Boolean(video.shorts);
  // Keep YouTube's own fullscreen control for both shapes. The native shell
  // decides whether that fullscreen starts in landscape or portrait.
  const params=new URLSearchParams({autoplay:"1",playsinline:"1",controls:"1",fs:"1",enablejsapi:"1"});
  if(location.origin)params.set("origin",location.origin);
  if(startAt>0)params.set("start",String(Math.floor(startAt)));
  if(shorts){params.set("loop","1");params.set("playlist",video.id)}
  return YT_ORIGIN+"/embed/"+encodeURIComponent(video.id)+"?"+params.toString();
}
function watchUrl(video){
  const direct=typeof video.url==="string"&&/^https:\/\//.test(video.url)?video.url:null;
  if(direct)return direct;
  return "https://www.youtube.com/"+(video.shorts?"shorts/":"watch?v=")+encodeURIComponent(video.id);
}
function posterUrl(video){
  if(!video||!video.id)return "";
  const custom=typeof video.thumbnail==="string"&&/^https:\/\//.test(video.thumbnail)?video.thumbnail:null;
  return custom||"https://i.ytimg.com/vi/"+encodeURIComponent(video.id)+"/hqdefault.jpg";
}

function seekWatchTo(seconds){
  if(!watchFrame)return false;
  const total=watchDuration>0?watchDuration:0;
  const upper=total>0?Math.max(0,total-SEEK_MARGIN):Infinity;
  const next=Math.min(upper,Math.max(0,Number(seconds)||0));
  watchTime=next;
  post(watchFrame,"seekTo",[next,true]);
  return true;
}
function seekWatchBy(delta){
  delta=Number(delta);
  if(!watchFrame||!Number.isFinite(delta)||!delta)return null;
  const now=Date.now(),base=watchTime;
  if(watchSeekIntent&&(now-watchSeekIntent.at>SEEK_SETTLE_MS||Math.abs(base-watchSeekIntent.base)>2.5)){watchSeekIntent=null;watchLastValue=null}
  const from=watchSeekIntent?watchSeekIntent.target:base;
  const total=watchDuration>0?watchDuration:0;
  const upper=total>0?Math.max(0,total-SEEK_MARGIN):Infinity;
  const target=Math.min(upper,Math.max(0,from+delta));
  watchSeekIntent={target,base,at:now};
  const dispatch=()=>{
    watchSeekTimer=0;
    if(!watchSeekIntent)return;
    const value=watchSeekIntent.target;
    watchSeekIntent.at=Date.now();watchLastDispatch=watchSeekIntent.at;
    if(watchLastValue!==null&&Math.abs(value-watchLastValue)<0.05)return;
    watchLastValue=value;watchTime=value;
    post(watchFrame,"seekTo",[value,true]);
  };
  if(now-watchLastDispatch>SEEK_COALESCE_MS)dispatch();
  else{clearTimeout(watchSeekTimer);watchSeekTimer=setTimeout(dispatch,SEEK_COALESCE_MS-(now-watchLastDispatch))}
  return target;
}
function bindWatchControls(){
  if(watchBound||!dialog)return;
  watchBound=true;
  for(const btn of dialog.querySelectorAll("[data-watch-seek]")){
    btn.addEventListener("click",()=>{seekWatchBy(Number(btn.dataset.watchSeek))});
  }
  const more=dialog.querySelector("#watch-more");
  if(more)more.addEventListener("click",toggleDetails);
  bindWatchResize();
}

function setWatchError(message,code,options){
  const box=dialog.querySelector("#watch-error");
  const text=dialog.querySelector("#watch-error-text");
  text.textContent=message;
  const opts=options||{};
  const open=dialog.querySelector("#watch-error-open");
  const retry=dialog.querySelector("#watch-retry");
  open.hidden=opts.open===false;
  if(retry)retry.hidden=opts.retry===false;
  box.hidden=false;
}
function clearWatchError(){
  dialog.querySelector("#watch-error").hidden=true;
}
function markWatchReady(){
  if(watchTimer){clearTimeout(watchTimer);watchTimer=0}
  if(!dialog)return;
  dialog.classList.remove("is-loading");
  dialog.classList.add("is-ready");
  dialog.setAttribute("aria-busy","false");
}
function destroyWatchFrame(){
  if(watchHandler&&watchFrame){
    frames.delete(watchFrame.contentWindow);
    watchHandler=null;
  }
  if(watchFrame){watchFrame.remove();watchFrame=null}
  if(watchTimer){clearTimeout(watchTimer);watchTimer=0}
  if(dialog){
    dialog.classList.remove("is-loading","is-ready");
    dialog.setAttribute("aria-busy","false");
  }
  watchPlaying=false;
  watchPausedBySuspend=false;
}
function mountWatchFrame(video,startAt){
  destroyWatchFrame();
  clearWatchError();
  dialog.classList.remove("is-ready");
  dialog.classList.add("is-loading");
  dialog.setAttribute("aria-busy","true");
  watchTime=Math.max(0,startAt||0);
  watchDuration=Number(video.duration)||0;
  watchPlaying=false;
  watchPausedBySuspend=false;
  const frame=document.createElement("iframe");
  frame.className="watch-frame";
  frame.src=watchSrc(video,startAt||0);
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
    if(info.duration>0)watchDuration=info.duration;
    if(info.time!=null)watchTime=info.time;
    if(info.event==="onError"){
      markWatchReady();
      watchPlaying=false;
      const code=info.state;
      if(code===2)setWatchError("영상 주소가 올바르지 않습니다.",code,{retry:false,open:false});
      else if(code===5)setWatchError("이 기기에서 영상을 재생할 수 없습니다. 다시 시도해 주세요.",code,{retry:true,open:true});
      else if(code===100)setWatchError("영상을 찾을 수 없습니다. 삭제되었거나 비공개 상태입니다.",code,{retry:false,open:true});
      else if(code===101||code===150)setWatchError("영상 제공자가 외부 사이트 재생을 막았습니다. YouTube에서 시청해 주세요.",code,{retry:false,open:true});
      else setWatchError("이 영상을 재생할 수 없습니다. 잠시 후 다시 시도해 주세요.",code,{retry:true,open:true});
      return
    }
    if(info.state===STATE_PLAYING){watchPlaying=true;watchPausedBySuspend=false}
    else if(info.state===STATE_PAUSED||info.state===STATE_ENDED){watchPlaying=false}
    if(info.state===STATE_PLAYING||info.time!=null||info.event==="onReady")markWatchReady();
    if(info.state===STATE_ENDED)watchTime=watchDuration||watchTime;
  };
  host.append(frame);
  watchFrame=frame;
  frames.set(frame.contentWindow,event=>watchHandler&&watchHandler(event));
  watchTimer=setTimeout(()=>{
    if(!dialog.classList.contains("is-loading"))return;
    markWatchReady();
    setWatchError("네트워크 응답이 지연되고 있습니다. 연결을 확인한 뒤 다시 시도해 주세요.","timeout",{retry:true,open:true});
  },12000);
}

const meta=window.ArchiveMeta;
let navigator=null;

function setNavigator(fn){navigator=fn}
function navigate(tag){
  if(!navigator)return;
  if(navigator(tag.kind,tag.value)!==false)requestClose();
}

/* Compact watch info: channel once; original description and tags are available on demand. */
function fillWatch(video){
  const shorts=Boolean(video.shorts);
  dialog.classList.toggle("is-shorts",shorts);
  applySavedWatchSize();
  dialog.querySelector("#watch-info").scrollTop=0;
  const poster=dialog.querySelector("#watch-poster");
  if(poster){
    const src=posterUrl(video);
    poster.hidden=!src;
    poster.onerror=()=>{poster.hidden=true};
    if(src&&poster.getAttribute("src")!==src)poster.src=src;
  }
  const split=meta.splitTitleHashtags(video.title||"");
  dialog.querySelector("#watch-title").textContent=split.title||video.title||"";

  const when=meta.stamp(video);
  const channel=video.channel||video.group||"";
  const chNode=dialog.querySelector("#watch-channel");
  const dateNode=dialog.querySelector("#watch-date");
  const metaDot=dialog.querySelector("#watch-meta-dot");
  const lenDot=dialog.querySelector("#watch-length-dot");
  const lenNode=dialog.querySelector("#watch-length");
  chNode.textContent=channel;
  dateNode.textContent=when.date||"";
  const length=video.duration>0?clock(video.duration):"";
  lenNode.textContent=length;
  if(metaDot)metaDot.hidden=!(channel&&dateNode.textContent);
  if(lenDot)lenDot.hidden=!(length&&(channel||dateNode.textContent));
  chNode.hidden=!channel;
  dateNode.hidden=!dateNode.textContent;
  lenNode.hidden=!length;

  const tags=dialog.querySelector("#watch-tags");
  tags.replaceChildren();
  chNode.disabled=true;chNode.onclick=null;
  const seen=new Set();
  const add=(label,kind,color)=>{
    const key=String(label||"").trim().toLowerCase();
    if(!key||seen.has(key))return;
    seen.add(key);
    if(key===channel.trim().toLowerCase()){
      chNode.disabled=false;
      chNode.onclick=()=>navigate({kind,value:label});
      return;
    }
    const chip=document.createElement("button");
    chip.type="button";
    chip.className="watch-keyword";
    chip.dataset.kind=kind;
    chip.style.setProperty("--tag-accent",color||"#9aa3c7");
    const text=document.createElement("span");
    text.className="watch-keyword-label";
    text.textContent=label;
    chip.append(text);
    chip.addEventListener("click",event=>{event.preventDefault();navigate({kind,value:label})});
    tags.append(chip);
  };
  for(const tag of meta.playerTags(video)){
    add(tag.label,tag.kind,tag.kind==="member"?meta.signatureColor(tag.value):null);
  }
  for(const tag of split.tags)add(tag,"other",null);
  tags.hidden=!tags.childNodes.length;

  const text=meta.description(video);
  const hashtags=[...new Set([...meta.originalHashtags(video),...split.tags])];
  const tagOnly=meta.descriptionTagOnly(text,hashtags);
  const hash=dialog.querySelector("#watch-hash");
  hash.replaceChildren();
  hashtags.forEach(tag=>{
    const chip=document.createElement("span");
    chip.className="watch-source-hashtag";
    chip.textContent=tag;
    chip.title=tag;
    hash.append(chip);
  });
  hash.hidden=!hashtags.length;

  const body=tagOnly.body||"";
  const full=dialog.querySelector("#watch-desc-full");
  const note=dialog.querySelector("#watch-note");
  full.textContent=body;
  full.hidden=!body;
  note.hidden=!tagOnly.note;

  const card=dialog.querySelector("#watch-details");
  const more=dialog.querySelector("#watch-more");
  card.classList.remove("is-expanded");
  dialog.querySelector("#watch-description-content").hidden=true;
  more.setAttribute("aria-expanded","false");
  card.hidden=!body&&!hashtags.length&&!tagOnly.note&&!tags.childNodes.length;

  const src=dialog.querySelector("#watch-error-open");
  if(src)src.href=watchUrl(video);
}

function toggleDetails(){
  const card=dialog.querySelector("#watch-details");
  const more=dialog.querySelector("#watch-more");
  const content=dialog.querySelector("#watch-description-content");
  const open=!card.classList.contains("is-expanded");
  card.classList.toggle("is-expanded",open);
  more.setAttribute("aria-expanded",String(open));
  content.hidden=!open;
}

function doClose(){
  if(!dialog||!dialog.open)return;
  destroyWatchFrame();
  current=null;
  if(dialog.open)dialog.close();
  document.body.classList.remove("watch-open");
  // Return the reader to the exact list position they left, like the original app.
  const y=savedScroll;
  requestAnimationFrame(()=>{if(!dialog.open)window.scrollTo(0,y)});
}
function requestClose(){
  if(pushed){pushed=false;history.back()}
  else doClose();
}

function open(video,startAt){
  if(!dialog||!video||video.tab==="notice"||!video.id)return false;
  if(dialog.open&&current&&current.id===video.id)return true;
  const handoff=activePreview&&activePreview.id===video.id?activePreview.time:0;
  stopAll();
  current=video;
  if(!dialog.open)savedScroll=window.scrollY||0;
  fillWatch(video);
  // Enter the sheet before creating the iframe so the tap response is immediate.
  if(!dialog.open){
    document.body.classList.add("watch-open");
    dialog.showModal();
    dialog.focus({preventScroll:true});
    pushed=true;
    try{history.pushState({collabWatch:video.id},"","#watch")}catch{pushed=false}
  }
  mountWatchFrame(video,(startAt||0)>0?startAt:handoff);
  bindWatchControls();
  notifyWatchMode();
  return true;
}

function suspend(){
  if(watchFrame){
    try{post(watchFrame,"pauseVideo")}catch{}
    if(watchPlaying)watchPausedBySuspend=true;
    watchPlaying=false;
  }
  stopAll();
}
function resume(){
  if(watchFrame&&watchPausedBySuspend){
    try{post(watchFrame,"playVideo")}catch{}
    watchPlaying=true;
  }
  watchPausedBySuspend=false;
}
function capturePlayback(){
  if(!current||!watchFrame)return false;
  try{localStorage.setItem("collab_watch_position_v1",JSON.stringify({id:current.id,time:Math.floor(watchTime||0),at:Date.now()}))}catch{}
  return true;
}

function init(){
  dialog=document.getElementById("watch-dialog");
  if(!dialog)return;
  host=dialog.querySelector("#watch-host");
  dialog.querySelector("#watch-close").addEventListener("click",requestClose);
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
    if(document.hidden)suspend();
    else{resume();refreshBadges()}
  });
  window.addEventListener("online",refreshBadges);
  bindWatchControls();
}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);
else init();
if(window.__collabFirstOpen){const first=window.__collabFirstOpen;delete window.__collabFirstOpen;setTimeout(()=>open(first),0)}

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
  watchUrl:watchUrl,
  seekBy:seekWatchBy,
  seekTo:seekWatchTo,
  watchMode:watchMode,
  rememberOrientation:rememberOrientation,
  capturePlayback:capturePlayback,
  suspend:suspend,
  resume:resume
};
})();

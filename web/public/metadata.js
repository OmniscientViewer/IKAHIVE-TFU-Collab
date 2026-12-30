"use strict";
/* Display-only metadata helpers ported from IKAHIVE-Web (app/description.ts,
   app/gallery.tsx). Stored titles and descriptions are never rewritten; these
   functions only decide what the player screen shows. */
(function(){
const HASHTAG_PREVIEW_LIMIT=4;
const DESCRIPTION_PREVIEW_LINES=4;

const PROMO_WORDS=/(구독|좋아요|알림\s*설정|멤버십|슈퍼챗|쇼핑|구매|예매|예약|티켓|팬카페|팬클럽|공식\s*(SNS|채널|계정)|official|subscribe|follow\s+us|like\s+and|comment|shop|store|merch|ticket)/i;
const SNS_WORDS=/(instagram|twitter|x\.com|facebook|tiktok|weibo|threads|naver|daum|cafe\.|youtu\.be|youtube\.com|linktr\.ee|forms\.gle)/i;
const URL_ONLY=/^(?:[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]*)(?:https?:\/\/\S+|www\.\S+|@[\w.-]+)(?:[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]*)$/u;
const MENTION_ONLY=/^(?:[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]*)(?:@[\w.-]+)(?:[\s\p{Emoji_Presentation}\p{Extended_Pictographic}]*)$/u;

function normalizeLine(line){
  return line.replace(/\s+/g," ").replace(/[·•|｜:：\-–—]+$/g,"").trim().toLowerCase();
}
function isPromoLine(line){
  const text=line.trim();
  if(!text)return false;
  if(MENTION_ONLY.test(text))return false;
  if(URL_ONLY.test(text))return true;
  const hasLink=/https?:\/\/|www\.|@[\w.-]{2,}/.test(text);
  if(hasLink&&SNS_WORDS.test(text))return true;
  if(hasLink&&PROMO_WORDS.test(text))return true;
  if(PROMO_WORDS.test(text)&&text.length<=60)return true;
  return false;
}
function simplifiedDescription(text){
  const source=(text||"").replace(/\r\n?/g,"\n");
  if(!source.trim())return "";
  const kept=[],seen=new Set();
  for(const raw of source.split("\n")){
    const line=raw.replace(/[ \t]+$/g,"");
    if(!line.trim()){
      if(kept.length>0&&kept[kept.length-1]!=="")kept.push("");
      continue;
    }
    if(isPromoLine(line))continue;
    const key=normalizeLine(line);
    if(!key||seen.has(key))continue;
    seen.add(key);
    kept.push(line.trim());
  }
  while(kept.length>0&&kept[kept.length-1]==="")kept.pop();
  return kept.join("\n").trim();
}

function isDisplayHashtag(token){
  const body=token.startsWith("#")?token.slice(1):token;
  if(!body||/^\d+$/.test(body))return false;
  return /[\p{L}\p{N}_]/u.test(body);
}
/* Card and player titles drop hashtags the channel glued on; the tags are shown
   as chips instead so a long hashtag run never swallows the title. */
function splitTitleHashtags(raw){
  const source=(raw||"").trim();
  if(!source)return {title:"",tags:[]};
  const tags=[];
  let text=source;
  while(true){
    const match=text.match(/^#([^\s#]+)(?:\s+|$)/);
    if(!match||!isDisplayHashtag(match[1]))break;
    tags.push("#"+match[1]);
    text=text.slice(match[0].length).trim();
  }
  const trailing=[];
  while(true){
    const match=text.match(/(?:^|[\s\p{P}\p{S}])#([^\s#]+)$/u);
    if(!match||!isDisplayHashtag(match[1]))break;
    trailing.push("#"+match[1]);
    const at=text.lastIndexOf("#"+match[1]);
    text=text.slice(0,at).trim();
  }
  tags.push(...trailing.reverse());
  return {title:text.replace(/[\s·|｜\-–—]+$/,"").trim()||source,tags};
}

function cleanTag(token){
  const body=token.replace(/^#/,"").replace(/[.,!?)\]}"'”’]+$/g,"").trim();
  if(!body||/^\d+$/.test(body))return null;
  return /[\p{L}\p{N}_]/u.test(body)?body:null;
}
function escapeRegExp(text){return text.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}
function stripHashtags(text,hashtags){
  let out=text;
  for(const tag of [...hashtags].sort((a,b)=>b.length-a.length)){
    out=out.replace(new RegExp(escapeRegExp(tag)+"(?![\\p{L}\\p{N}_])","gu"),"");
  }
  return out;
}
/* The chips already print the hashtags, so a hashtag-only description keeps just
   the remaining handle and says why it is short. Prose stays verbatim. */
function descriptionTagOnly(text,hashtags){
  const source=(text||"").trim();
  if(!source)return {body:source,note:false};
  const everyTag=source.match(/#[\p{L}\p{N}_-]+/gu)||[];
  if(!everyTag.length)return {body:source,note:false};
  const proseLeft=[...everyTag].sort((a,b)=>b.length-a.length)
    .reduce((rest,tag)=>stripHashtags(rest,[tag]),source)
    .replace(/@[\w.-]+/g," ")
    .replace(/https?:\/\/\S+|www\.\S+/g," ")
    .trim();
  const leftover=stripHashtags(source,hashtags)
    .split("\n")
    .map(line=>line.replace(/[ \t]{2,}/g," ").trim())
    .filter((line,index,lines)=>line||(index>0&&index<lines.length-1))
    .join("\n")
    .trim();
  return {body:leftover,note:!/[\p{L}\p{N}]/u.test(proseLeft)};
}

/* Only hashtags that exist in the stored title/description are shown. */
function originalHashtags(video){
  const tags=[],seen=new Set();
  const push=tag=>{
    const body=cleanTag(tag);
    if(!body)return;
    const key=body.toLowerCase();
    if(seen.has(key))return;
    seen.add(key);
    tags.push("#"+body);
  };
  for(const tag of video&&Array.isArray(video.keywords)?video.keywords:[])push(String(tag));
  const source=(video&&video.title?video.title:"")+"\n"+(video&&video.desc?video.desc:"");
  for(const match of source.matchAll(/(?<![\p{L}\p{N}_/.:%-])#([^\s#]+)/gu))push(match[1]);
  return tags;
}

const SERIES=[
  {test:/1\s*,\s*2\s*,\s*3\s*IVE/i,label:"1,2,3 IVE"},
  {test:/(?<![A-Za-z])IVE\s*ON(?![A-Za-z])/i,label:"IVE ON"},
  {test:/(?<![A-Za-z])IVE\s*OFF(?![A-Za-z])/i,label:"IVE OFF"},
  {test:/(?<![A-Za-z])IVE\s*LOG(?![A-Za-z])/i,label:"IVE LOG"},
  {test:/알아이브/,label:"알아이브"},
  {test:/앜아이브/,label:"앜아이브"},
  {test:/IVE-minute/i,label:"IVE-minute"},
  {test:/Inside IVE/i,label:"Inside IVE"},
  {test:/DIVE INTO IVE/i,label:"DIVE INTO IVE"},
  {test:/IVE'S WEEK/i,label:"IVE'S WEEK"},
  {test:/키키팡팡/,label:"키키팡팡"},
  {test:/KiiiPoiiint/i,label:"KiiiPoiiint"},
  {test:/Kiiiword/i,label:"Kiiiword"},
  {test:/(?:^|\[)\s*티키타카/,label:"티키타카"},
  {test:/WhyKiiiKiii/i,label:"WhyKiiiKiii"},
  {test:/리무진\s*서비스|leemujin\s*service/i,label:"리무진서비스"},
  {test:/롤라팔루자|lollapalooza/i,label:"롤라팔루자"},
  {test:/(?:^|[^A-Za-z])MAMA(?:[^A-Za-z]|$)/i,label:"MAMA"},
  {test:/(?:^|[^A-Za-z])MMA(?:[^A-Za-z]|$)/i,label:"MMA"}
];

/* Member signature colours, taken from the original archives. */
const SIGNATURE_COLORS={
  IVE:"#38BDF8",KiiiKiii:"#F472B6",USPEER:"#38BDF8",
  "가을":"#3B82F6","안유진":"#10B981","장원영":"#EF4444","레이":"#C084FC","리즈":"#F97316","이서":"#FACC15",
  "이솔":"#10B981","지유":"#EF4444","수이":"#FACC15","하음":"#F97316","키야":"#A855F7",
  "시안":"#3B82F6","소이":"#10B981","서유":"#EF4444","다온":"#C084FC","채나":"#F97316","로아":"#FACC15"
};
function signatureColor(name){return SIGNATURE_COLORS[name]||"#A1A1AA"}

const ERA_LABELS={
  "안유진(IZ*ONE)":"안유진(IZ*ONE)",
  "장원영(IZ*ONE)":"장원영(IZ*ONE)",
  "가을(데뷔 전)":"가을 · Pre-Debut",
  "레이(데뷔 전)":"레이 · Pre-Debut",
  "리즈(데뷔 전)":"리즈 · Pre-Debut",
  "이서(데뷔 전)":"이서 · Pre-Debut"
};
function eraLabel(tag){
  if(ERA_LABELS[tag])return ERA_LABELS[tag];
  if(tag==="프리데뷔"||tag==="데뷔 전"||tag==="데뷔전"||/^pre-?debut$/i.test(tag))return "Pre-Debut";
  return tag;
}

function normalizeKey(label){return String(label).replace(/^#/,"").replace(/[\s_]+/g,"").toLowerCase()}
/* Group → members → channel → series → era. A channel that repeats the group
   name is dropped, which removes the "IVE IVE" duplication. */
function playerTags(video){
  const tags=[],seen=new Set();
  const push=(label,kind,value)=>{
    const key=normalizeKey(label);
    if(!key||seen.has(key)||/^\d{4}$/.test(label))return;
    seen.add(key);
    tags.push({label:String(label),kind:kind,value:value===undefined?label:value});
  };
  if(video.group==="IVE"||video.group==="KiiiKiii")push(video.group,"group",video.group);
  for(const name of video.members||[])push(name,"member",name);
  if(video.channel)push(video.channel,"channel",video.channel);
  const title=video.title||"";
  for(const series of SERIES)if(series.test.test(title))push(series.label,"series",series.label);
  for(const tag of video.era||[])push(eraLabel(tag),"series",tag);
  return tags;
}

function stamp(video){
  const raw=video&&typeof video.published_at==="string"?video.published_at.trim():"";
  const at=raw?Date.parse(raw):NaN;
  const pad=n=>String(n).padStart(2,"0");
  if(Number.isFinite(at)){
    const d=new Date(at);
    return {date:d.getFullYear()+"."+pad(d.getMonth()+1)+"."+pad(d.getDate()),time:pad(d.getHours())+":"+pad(d.getMinutes())};
  }
  return {date:video&&video.date?String(video.date).replaceAll("-","."):"",time:""};
}

function description(video){
  if(video&&video.desc)return video.desc;
  return simplifiedDescription(video&&video.description);
}

window.ArchiveMeta={
  HASHTAG_PREVIEW_LIMIT:HASHTAG_PREVIEW_LIMIT,
  DESCRIPTION_PREVIEW_LINES:DESCRIPTION_PREVIEW_LINES,
  simplifiedDescription:simplifiedDescription,
  splitTitleHashtags:splitTitleHashtags,
  originalHashtags:originalHashtags,
  playerTags:playerTags,
  signatureColor:signatureColor,
  eraLabel:eraLabel,
  stamp:stamp,
  description:description,
  descriptionTagOnly:descriptionTagOnly
};
})();

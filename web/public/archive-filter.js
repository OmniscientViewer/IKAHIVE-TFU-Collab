"use strict";
(function(root){
  const groupMatch=(value,group)=>group==="ALL"||String(value||"").split(",").map(s=>s.trim()).includes(group);
  const normalized=s=>String(s||"").normalize("NFKC").toLowerCase();
  const matches=(v,q)=>{const terms=normalized(q).trim().split(/\s+/).filter(Boolean);if(!terms.length)return true;const aliases={"IVE":"아이브","KiiiKiii":"키키","USPEER":"유스피어"};const g=String(v.group||"").split(",").map(s=>s.trim());const hay=normalized([v.title,v.channel,v.group,...g.map(x=>aliases[x]),v.date,v.category,v.bucket,v.detail,v.platform,v.noticeText,v.ceremony,v.work,v.member,v.grade,v.source,...(v.members||[]),...(v.keywords||[])].join(" "));return terms.every(t=>hay.includes(t));};
  const scope=(rows,s)=>rows.filter(v=>groupMatch(v.group,s.group)&&(s.member==="ALL"||(v.members||[]).includes(s.member))&&(v.tab===s.tab||(s.tab==="contents"&&v.tab==="notice"&&s.member==="ALL")));
  const CATEGORY_ORDER={contents:["Stage","Original Contents","Variety","MV","Cover","Notice"],fan:["Fancam","Fan Edit","Fan Creative","Info / Analysis","Stage Compilation","Performance","Media","Variety","Other"],live:["Comeback / Event","Behind / Stage","Talk / Daily","Solo","Unit / Group","Voice Only"]};
  const categories=(rows,s)=>{if(s.tab==="shorts"||s.tab==="awards"||(s.tab==="live"&&s.platform==="All"))return [];const available=new Set(rows.filter(v=>s.tab!=="live"||v.platform===s.platform).map(v=>v.bucket));return ["All",...(CATEGORY_ORDER[s.tab]||[]).filter(b=>available.has(b))];};
  const selectCategory=(rows,s)=>rows.filter(v=>(s.tab!=="live"||s.platform==="All"||v.platform===s.platform)&&(s.category==="All"?(v.tab!=="notice"):v.bucket===s.category)&&(s.format==="All"||(s.format==="Shorts"?v.shorts:!v.shorts)));
  const filter=(rows,s)=>selectCategory(scope(rows,s),s).filter(v=>(s.year==="All"||v.date.startsWith(s.year))&&(s.channel==="All"||v.channel===s.channel)&&matches(v,s.search)).sort((a,b)=>{if(s.sort==="title")return a.title.localeCompare(b.title,"ko")||a.id.localeCompare(b.id);const time=x=>Date.parse(x.published_at||x.date)||Date.parse(x.date)||0;return (s.sort==="oldest"?time(a)-time(b):time(b)-time(a))||a.id.localeCompare(b.id)});
  const pageSizeFor=tab=>tab==="shorts"?24:30;
  const api=Object.freeze({groupMatch,matches,scope,categories,selectCategory,filter,pageSizeFor});if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.ArchiveFilter=api;
})(globalThis);

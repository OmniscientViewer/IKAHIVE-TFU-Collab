"use strict";
(function(root){
  const assets=typeof module!=="undefined"&&module.exports?require("./content-icon-assets.js"):root.ContentIconAssets;
  const colors=Object.freeze({
    mv:"#be185d",stage:"#1d4ed8",cover:"#a21caf",original:"#047857",variety:"#0f766e",review:"#64748b",
    notice:"#b45309",youtube:"#dc2626",berriz:"#be123c",shorts:"#7e22ce",
    "shorts-stage":"#1d4ed8","shorts-variety":"#0f766e","shorts-behind":"#047857"
  });
  const contents=Object.freeze({"MV":"mv","Stage":"stage","Cover":"cover","Original Contents":"original","Variety":"variety","Review":"review","Notice":"notice"});
  const fanGroups=Object.freeze({
    "Performance":"performance","Fancam":"performance","Stage Compilation":"performance",
    "Fan Edit":"fan-edit","Fan Creative":"fan-edit","Media":"media","Info / Analysis":"media","Variety":"variety","Other":"other"
  });
  const fanTones=Object.freeze({performance:"#63CBFF","fan-edit":"#F59BC9",media:"#62DDB0",variety:"#F5CE71",other:"#B6A0FF"});
  const shortKinds=Object.freeze({"Stage":"shorts-stage","Variety":"shorts-variety","Behind / Teaser":"shorts-behind"});
  function thumb(kind,label,mark=kind){
    return {kind,label,tone:colors[kind]||colors.review,svg:assets.thumb[mark]||assets.thumb.review,style:"solid"};
  }
  function fanMark(bucket){
    const key=fanGroups[bucket]||"other";
    return {kind:"fan-"+key,label:bucket||"Other",tone:fanTones[key],svg:assets.fan[key],style:"fan"};
  }
  function forVideo(v,site){
    if(v.tab==="fan"){
      const marks=[fanMark(v.bucket)];if(v.shorts)marks.push(thumb("shorts","Shorts","shorts"));return marks;
    }
    if(v.tab==="notice")return [thumb("notice","Notice")];
    if(v.tab==="live")return [thumb(v.platform==="Berriz"?"berriz":"youtube",v.platform==="Berriz"?"Berriz Live":"YouTube Live","live")];
    if(v.tab==="shorts"){
      const sub=site==="ika"?assets.shorts[v.id]:undefined;
      const kind=shortKinds[sub]||"shorts";
      const label=sub?"Shorts · "+sub:"Shorts";
      return [thumb(kind,label,"shorts")];
    }
    const kind=contents[v.bucket]||"review";return [thumb(kind,v.bucket||"Review")];
  }
  // Filters use the existing outline BucketMark and FanGroupMark artwork.
  function forFilter(tab,label){
    if(label==="All")return {kind:"all",label,tone:"",svg:assets.bucket.all};
    if(tab==="fan")return fanMark(label);
    if(tab==="live"){
      if(label==="YouTube"||label==="Berriz"){const kind=label==="Berriz"?"berriz":"youtube";return thumb(kind,label+" Live","live")}
      const key={"Comeback / Event":"mv","Behind / Stage":"stage","Talk / Daily":"original","Solo":"original","Unit / Group":"stage","Voice Only":"cover"}[label]||"review";
      return {kind:key,label,tone:colors[key],svg:assets.bucket[key]};
    }
    const key=contents[label]||"review";
    return {kind:key,label,tone:colors[key],svg:assets.bucket[key]||assets.thumb[key]||assets.thumb.review};
  }
  const api=Object.freeze({forVideo,forFilter});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.ArchiveContentIcons=api;
})(globalThis);

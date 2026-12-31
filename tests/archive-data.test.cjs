const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const filter=require('../app/src/main/assets/archive/archive-filter.js');
const {pageWindow}=require('../app/src/main/assets/archive/pagination.js');
const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../app/src/main/assets/archive/data.js'),'utf8'),sandbox);
const data=JSON.parse(JSON.stringify(sandbox.window.ARCHIVE_PREVIEW));
const state=(tab='contents',extra={})=>({group:'ALL',member:'ALL',tab,category:'All',year:'All',channel:'All',platform:'All',format:'All',search:'',sort:'latest',...extra});
test('complete main snapshots, independent IDs, and source counts reconciled',()=>{
  for(const [key,expected] of Object.entries({ika:19116,tfu:2119})){
    assert.equal(data[key].length,expected);
    assert.equal(new Set(data[key].map(v=>v.id)).size,expected);
    // bucket stays a string even while a freshly collected row awaits classification
    const counts={};for(const v of data[key]){counts[v.tab]=(counts[v.tab]||0)+1;assert.ok(v.id&&v.title&&v.date&&v.channel);assert.equal(typeof v.bucket,'string');assert.ok(v.duration===null||Number.isFinite(v.duration));}
    assert.deepEqual(counts,data.meta[key].counts);
    // the source either counts the personal additions in catalogTotal or lists them apart
    const declared=data.meta[key].catalogTotal, personal=data.meta[key].personalAdded||0;
    assert.ok(declared===expected||declared+personal===expected,`${key} catalogTotal ${declared} + ${personal} != ${expected}`);
  }
  assert.deepEqual(data.meta.ika.counts,{contents:5783,shorts:4012,fan:9032,live:269,notice:20});
  assert.deepEqual(data.meta.tfu.counts,{shorts:586,fan:1108,live:82,contents:343});
});
test('TFU official vs external fan classification is mutually exclusive',()=>{
  assert.equal(data.tfu.filter(v=>v.source_kind==='fan_external').length,1050);
  assert.ok(data.tfu.filter(v=>v.tab==='fan').every(v=>v.source_kind!=='official'));
  assert.ok(data.tfu.filter(v=>v.tab==='shorts').every(v=>v.source_kind!=='fan_external'&&v.shorts));
  assert.equal(filter.filter(data.tfu,state('fan',{format:'Shorts'})).length,573);
  assert.equal(filter.filter(data.tfu,state('fan',{format:'Videos'})).length,535);
  assert.ok(data.tfu.filter(v=>v.tab==='live').every(v=>(!v.platform||v.platform==='YouTube')&&v.source_kind!=='fan_external'));
});
test('all content is reachable, notices isolated, dual-group content included',()=>{
  for(const k of ['ika','tfu']){
    let sum=0;for(const tab of ['contents','shorts','live','fan'])sum+=filter.filter(data[k],state(tab)).length;
    if(k==='ika')sum+=filter.filter(data[k],state('contents',{category:'Notice'})).length;
    assert.equal(sum,data[k].length);
  }
  assert.equal(filter.filter(data.ika,state('contents',{category:'Notice'})).length,20);
  const dual=data.ika.find(v=>v.group.includes(',')&&v.tab==='contents');
  assert.ok(dual);
  for(const group of ['IVE','KiiiKiii'])assert.ok(filter.filter(data.ika,state('contents',{group})).some(v=>v.id===dual.id));
});
test('every classified row is reachable across non-overlapping pages',()=>{
  for(const k of ['ika','tfu'])for(const tab of ['contents','shorts','live','fan']){
    const list=filter.filter(data[k],state(tab));
    const size=filter.pageSizeFor(tab);
    assert.equal(size,tab==='shorts'?24:30);
    const ids=[];const total=pageWindow(list.length,1,size).pages;
    for(let i=1;i<=total;i++){const r=pageWindow(list.length,i,size);ids.push(...list.slice(r.start,r.end).map(v=>v.id));}
    assert.equal(ids.length,list.length);
    assert.equal(new Set(ids).size,list.length);
  }
});
test('member, year, channel, platform, category and keywords work together',()=>{
  const sample=data.ika.find(v=>v.tab==='live'&&v.members.length&&v.platform==='Berriz');
  const s=state('live',{group:sample.group.split(',')[0].trim(),member:sample.members[0],year:sample.date.slice(0,4),channel:sample.channel,platform:sample.platform,category:sample.bucket,search:sample.title});
  assert.ok(filter.filter(data.ika,s).some(v=>v.id===sample.id));
  assert.ok(filter.filter(data.ika,state('live',{platform:'YouTube'})).every(v=>v.platform==='YouTube'));
  assert.equal(filter.filter(data.tfu,state('live',{platform:'Berriz'})).length,0);
  const r=filter.filter(data.tfu,state('fan',{search:'유스피어'}));assert.equal(r.length,1108);
});
test('actual awards and music-video view snapshots included without audio ranks',()=>{
  assert.equal(data.awards.ika.length,189);assert.equal(data.awards.tfu.length,2);
  assert.equal(data.stats.ika.length,19);assert.equal(data.stats.tfu.length,3);
  assert.equal(data.awards.ika.filter(v=>v.type==='music-show').length,88);
  assert.equal(data.awards.ika.filter(v=>v.type==='ceremony').length,101);
  assert.ok([...data.stats.ika,...data.stats.tfu].every(v=>v.id&&Number.isFinite(v.views)&&v.views>=0));
});

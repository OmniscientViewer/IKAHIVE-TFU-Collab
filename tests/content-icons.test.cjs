const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const icons=require('../app/src/main/assets/archive/content-icons.js');
const assets=require('../app/src/main/assets/archive/content-icon-assets.js');
const archive=require('../app/src/main/assets/archive/archive-filter.js');
const context={window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../app/src/main/assets/archive/data.js'),'utf8'),context);
const data=context.window.ARCHIVE_PREVIEW;
test('every record has real SVG marks and accessible label, all source counts preserved',()=>{
  let total=0;
  for(const site of ['ika','tfu'])for(const row of data[site]){
    const marks=icons.forVideo(row,site);
    assert.ok(marks.length>0);
    for(const mark of marks){
      assert.ok(mark.label);
      assert.match(mark.svg,/^<svg\b[\s\S]*<\/svg>$/);
      assert.match(mark.tone,/^#[0-9a-f]{6}$/i);
      assert.doesNotMatch(mark.svg,/className|strokeWidth|\{\.\.\.common\}|<script|on\w+=/);
    }
    if(row.tab==='fan'&&row.shorts)assert.equal(marks.length,2);
    else assert.equal(marks.length,1);
    total++;
  }
  assert.equal(total,data.ika.length+data.tfu.length);
});
test('existing IKAHIVE Shorts colors follow their original stored classification',()=>{
  const counts={};
  for(const row of data.ika.filter(v=>v.tab==='shorts')){
    const mark=icons.forVideo(row,'ika')[0];
    counts[mark.kind]=(counts[mark.kind]||0)+1;
    assert.equal(mark.svg,assets.thumb.shorts);
  }
  assert.deepEqual(Object.keys(counts).sort(),['shorts','shorts-behind','shorts-stage','shorts-variety']);
  assert.ok(counts.shorts>0);
  assert.equal(icons.forVideo({tab:'shorts',id:'unknown'},'tfu')[0].label,'Shorts');
});
test('production MV, Stage, Cover and Live retain distinct colors and icons',()=>{
  const mv=icons.forVideo({tab:'contents',bucket:'MV'},'ika')[0];
  const stage=icons.forVideo({tab:'contents',bucket:'Stage'},'tfu')[0];
  const cover=icons.forVideo({tab:'contents',bucket:'Cover'},'tfu')[0];
  assert.equal(mv.tone,'#be185d');assert.equal(stage.tone,'#1d4ed8');assert.equal(cover.tone,'#a21caf');
  assert.notEqual(mv.svg,stage.svg);assert.notEqual(stage.svg,cover.svg);
  const youtube=icons.forVideo({tab:'live',platform:'YouTube'},'ika')[0],berriz=icons.forVideo({tab:'live',platform:'Berriz'},'ika')[0];
  assert.notEqual(youtube.tone,berriz.tone);assert.equal(youtube.svg,berriz.svg);
});
test('fan Shorts retain fan icon, lightning only marks format',()=>{
  const v=data.tfu.find(v=>v.tab==='fan'&&v.shorts&&v.bucket==='Performance');
  const marks=icons.forVideo(v,'tfu');
  assert.equal(marks[0].kind,'fan-performance');
  assert.equal(marks[1].kind,'shorts');
  assert.equal(marks[0].svg,assets.fan.performance);
  assert.equal(marks[1].svg,assets.thumb.shorts);
});
test('category and platform filters reuse matching source glyphs',()=>{
  for(const site of ['ika','tfu'])for(const tab of ['contents','fan','live']){
    const state={tab,group:'ALL',member:'ALL',platform:tab==='live'?'YouTube':'All'};
    const rows=archive.scope(data[site],state);
    for(const label of archive.categories(rows,state))assert.match(icons.forFilter(tab,label).svg,/^<svg/);
  }
  assert.equal(icons.forFilter('contents','Stage').svg,assets.bucket.stage);
  assert.equal(icons.forFilter('fan','Fan Edit').svg,assets.fan['fan-edit']);
  assert.equal(icons.forFilter('live','Berriz').svg,assets.thumb.live);
});

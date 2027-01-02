"use strict";
// Actual pager shell + archive sheet + a third-level disposable player fixture.
// The test never loads YouTube media and does not require the catalog.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.join(__dirname,'../web/public');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dialog=read('index.html').match(/<dialog id="watch-dialog"[\s\S]*?<\/dialog>/)[0];
const fixture='<!doctype html><html data-collab-qa="1"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><script defer src="/metadata.js"></script><script defer src="/player.js"></script></head><body><main style="height:2400px"><button id="list-entry" style="margin-top:1100px">Archive item</button></main>'+dialog+'</body></html>';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try {
  const context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='collab.test'){
    const name=url.pathname.slice(1);
    if(name==='index.html')return route.fulfill({contentType:'text/html',body:fixture});
    if(!name||name==='pager.html')return route.fulfill({contentType:'text/html',body:read('pager.html')});
    if(['style.css','metadata.js','player.js','pager.js'].includes(name))return route.fulfill({contentType:name.endsWith('.css')?'text/css':'application/javascript',body:read(name)});
   }
   if(url.hostname==='www.youtube-nocookie.com')return route.fulfill({contentType:'text/html',body:'<body style="background:#171b2a;color:white;display:grid;place-items:center"><button id="player-control">PLAYER FIXTURE</button></body>'});
   return route.abort();
  });
  await page.goto('https://collab.test/pager.html');
  const frame=page.frames().find(f=>f.url().includes('site=ika'));
  await frame.waitForFunction(()=>Boolean(window.CollabPlayer));
  const v={id:'fixture-1',title:'재생 화면 검수',channel:'USPEER OFFICIAL',group:'USPEER',duration:3405,date:'2026-12-30',desc:Array.from({length:40},(_,i)=>i+'번째 원본 설명입니다. 충분한 스크롤 공간을 검증하는 문장입니다.').join('\n'),keywords:['#USPEER','#유스피어'],members:[]};
  const open=async video=>{await frame.evaluate(video=>window.CollabPlayer.open(video),video);await frame.waitForSelector('#watch-host iframe');};
  const close=async()=>{await frame.locator('#watch-close').click();await frame.waitForFunction(()=>!document.querySelector('#watch-dialog').open);await page.locator('#collab-indicator').waitFor({state:'visible'});};
  const size=value=>frame.locator('#watch-size').selectOption(value);
  const measure=()=>frame.evaluate(()=>{const h=document.querySelector('#watch-host').getBoundingClientRect(),header=document.querySelector('.watch-head').getBoundingClientRect(),info=document.querySelector('#watch-info');return {w:h.width,h:h.height,top:header.top,infoH:info.clientHeight,viewport:innerHeight,mode:document.querySelector('#watch-size').value,scroll:info.scrollTop}});
  const ratio=(m,expected)=>assert.ok(Math.abs(m.w/m.h-expected)<.025,JSON.stringify(m));
  const pinned=async()=>{const m=await measure();assert.equal(m.top,0,JSON.stringify(m));assert.ok(m.infoH>=100,JSON.stringify(m));assert.equal(await page.evaluate(()=>scrollY),0);assert.equal(await frame.locator('.watch-head').evaluate(el=>el.getBoundingClientRect().bottom),48);assert.equal(await page.locator('#collab-indicator').isVisible(),false);};
  await frame.evaluate(()=>{scrollTo(0,1000);localStorage.setItem('collab_watch_size_v1','{"shorts":100,"normal":100}')});
  await open(v);await pinned();
  await frame.evaluate(()=>{window.savedFrame=document.querySelector('#watch-host iframe')});
  const basic=await measure();ratio(basic,16/9);assert.equal(basic.mode,'default');
  assert.equal(await frame.locator('#watch-resize').count(),0);
  assert.equal(await frame.locator('#watch-description-content').isVisible(),false);
  await frame.locator('#watch-more').click();assert.equal(await frame.locator('#watch-description-content').isVisible(),true);
  await frame.evaluate(()=>document.querySelector('#watch-info').scrollTop=500);
  assert.ok((await measure()).scroll>0);await pinned();
  await size('small');const small=await measure();ratio(small,16/9);assert.ok(small.w<basic.w);
  await size('large');const large=await measure();ratio(large,16/9);assert.ok(large.w>basic.w);
  assert.ok(await frame.evaluate(()=>window.savedFrame===document.querySelector('#watch-host iframe')));
  await close();await frame.waitForFunction(()=>Math.abs(scrollY-1000)<2);
  await open({...v,id:'fixture-2'});assert.equal((await measure()).mode,'large');await close();
  await open({...v,id:'fixture-short',shorts:true});const shortBasic=await measure();ratio(shortBasic,9/16);assert.equal(shortBasic.mode,'default');assert.ok(shortBasic.h/shortBasic.viewport>=.55&&shortBasic.h/shortBasic.viewport<=.60,JSON.stringify(shortBasic));
  assert.equal(await frame.locator('.seek-bar').isVisible(),false);
  await size('small');const shortSmall=await measure();ratio(shortSmall,9/16);assert.ok(shortSmall.h<shortBasic.h);
  await size('large');const shortLarge=await measure();ratio(shortLarge,9/16);assert.ok(shortLarge.h>shortBasic.h);
  const media=frame.childFrames().find(f=>f.url().includes('youtube-nocookie.com'));await media.locator('#player-control').focus();await pinned();
  await frame.evaluate(()=>{document.querySelector('.watch-detail').scrollTop=200;document.querySelector('#watch-dialog').scrollTop=200});
  await pinned();
  await page.setViewportSize({width:320,height:568});await pinned();ratio(await measure(),9/16);
  await page.setViewportSize({width:852,height:393});await pinned();ratio(await measure(),9/16);
  await close();await open({...v,id:'fixture-landscape'});ratio(await measure(),16/9);assert.equal((await measure()).mode,'large');await pinned();
  await close();await page.evaluate(()=>window.CollabPager.go(1));await page.waitForFunction(()=>[...document.querySelectorAll('.pager-page iframe')].some(f=>f.contentWindow?.location?.search.includes('site=tfu')&&f.contentWindow?.CollabPlayer));const second=page.frames().find(f=>f.url().includes('site=tfu'));
  await second.waitForFunction(()=>Boolean(window.CollabPlayer));
  await second.evaluate(v=>window.CollabPlayer.open(v),{...v,id:'tfu-short',shorts:true});
  await page.locator('#collab-indicator').waitFor({state:'hidden'});
  assert.equal(await second.locator('.watch-head').evaluate(el=>el.getBoundingClientRect().top),0);
  await page.evaluate(()=>window.CollabPager.back());await page.locator('#collab-indicator').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>window.CollabPager.index()),1);
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS: nested pager, pinned header after player focus, no grip/Shorts gap, independent presets, rotation, iframe continuity, scroll/back restoration on both archives');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

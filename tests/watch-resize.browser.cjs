"use strict";
// Optional browser smoke test: node tests/watch-resize.browser.cjs (Playwright + Chromium required).
// Uses actual HTML/CSS/player JS with a disposable iframe fixture, never loads YouTube media.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.join(__dirname,'../web/public');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const dialog=read('index.html').match(/<dialog id="watch-dialog"[\s\S]*?<\/dialog>/)[0];
const fixture='<!doctype html><html data-collab-qa="1"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/style.css"><script defer src="/metadata.js"></script><script defer src="/player.js"></script></head><body>'+dialog+'</body></html>';
(async()=>{
 const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try {
  const context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='collab.test'){
    const name=url.pathname.slice(1);
    if(!name)return route.fulfill({contentType:'text/html',body:fixture});
    if(['style.css','metadata.js','player.js'].includes(name))return route.fulfill({contentType:name.endsWith('.css')?'text/css':'application/javascript',body:read(name)});
   }
   if(url.hostname==='www.youtube-nocookie.com')return route.fulfill({contentType:'text/html',body:'<body style="background:#171b2a;color:white;display:grid;place-items:center">PLAYER FIXTURE</body>'});
   return route.abort();
  });
  await page.goto('https://collab.test/');
  const v={id:'fixture-1',title:'USPEER 재생 화면 검수',channel:'USPEER OFFICIAL',group:'USPEER',duration:3405,date:'2026-12-30',desc:Array.from({length:40},(_,i)=>i+'번째 원본 설명입니다. 충분한 스크롤 공간을 검증하는 문장입니다.').join('\n'),keywords:['#USPEER','#유스피어'],members:[]};
  await page.evaluate(v=>window.CollabPlayer.open(v),v);
  const measure=()=>page.evaluate(()=>{const h=document.querySelector('#watch-host').getBoundingClientRect(), header=document.querySelector('.watch-head').getBoundingClientRect(),info=document.querySelector('#watch-info');return {w:h.width,h:h.height,top:header.top,infoH:info.clientHeight,scroll:info.scrollHeight,scale:Number(document.querySelector('#watch-resize').getAttribute('aria-valuenow'))}});
  const ratio=(m,expected)=>assert.ok(Math.abs(m.w/m.h-expected)<.025,JSON.stringify(m));
  await page.waitForSelector('#watch-host iframe');
  await page.evaluate(()=>{window.savedFrame=document.querySelector('#watch-host iframe');});
  const original=await measure();ratio(original,16/9);assert.equal(original.scale,100);assert.equal(original.top,0);assert.ok(original.infoH>50);
  assert.equal(await page.locator('#watch-description-content').isVisible(),false);
  assert.equal(await page.locator('#watch-tags button').count(),0,'duplicate channel tag removed');
  await page.locator('#watch-more').click();assert.equal(await page.locator('#watch-description-content').isVisible(),true);
  await page.evaluate(()=>document.querySelector('#watch-info').scrollTop=500);
  assert.equal((await measure()).top,0,'header remains pinned');assert.ok(await page.evaluate(()=>document.querySelector('#watch-info').scrollTop>0));
  const grip=await page.locator('#watch-resize').boundingBox();
  const cdp=await context.newCDPSession(page);
  const x=grip.x+grip.width/2,y=grip.y+grip.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-66}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  let resized=await measure();ratio(resized,16/9);assert.ok(resized.scale<90&&resized.scale>50,JSON.stringify(resized));assert.ok(resized.w<original.w);assert.ok(await page.evaluate(()=>window.savedFrame===document.querySelector('#watch-host iframe')));
  const saved=resized.scale;
  await page.evaluate(()=>window.CollabPlayer.close());await page.waitForFunction(()=>!document.querySelector('#watch-dialog').open);
  await page.evaluate(v=>window.CollabPlayer.open(v),{...v,id:'fixture-2'});assert.equal((await measure()).scale,saved,'normal preference restored');
  await page.locator('#watch-resize').focus();await page.keyboard.press('End');assert.equal((await measure()).scale,100);
  await page.evaluate(()=>window.CollabPlayer.close());await page.waitForFunction(()=>!document.querySelector('#watch-dialog').open);
  await page.evaluate(v=>window.CollabPlayer.open(v),{...v,id:'fixture-short',shorts:true});
  let small=await measure();ratio(small,9/16);assert.equal(small.scale,100);assert.equal(await page.locator('.seek-step').first().isVisible(),false);
  await page.locator('#watch-resize').focus();await page.keyboard.press('Home');assert.equal((await measure()).scale,50);ratio(await measure(),9/16);
  const bb=await page.locator('#watch-resize').boundingBox();await page.touchscreen.tap(bb.x+bb.width/2,bb.y+bb.height/2);await page.touchscreen.tap(bb.x+bb.width/2,bb.y+bb.height/2);assert.equal((await measure()).scale,100,'double tap restores max');
  await page.setViewportSize({width:852,height:393});let landscape=await measure();ratio(landscape,9/16);assert.ok(landscape.infoH>40);
  await page.evaluate(()=>window.CollabPlayer.close());await page.waitForFunction(()=>!document.querySelector('#watch-dialog').open);
  await page.evaluate(v=>window.CollabPlayer.open(v),{...v,id:'fixture-landscape'});ratio(await measure(),16/9);
  if(process.env.WATCH_QA_SCREENSHOT)await page.screenshot({path:process.env.WATCH_QA_SCREENSHOT});
  assert.equal(errors.length,0,errors.join('\n'));console.log('PASS: portrait/landscape ratios, touch drag, size persistence, double-tap, pinned header, collapsed details and iframe continuity');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

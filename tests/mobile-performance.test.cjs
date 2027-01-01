"use strict";
// Mobile performance contract: the 13MB catalog must not block first paint,
// the second archive must not parse at startup, and touch surfaces stay light.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, "web", "public", file), "utf8");
const native = file => fs.readFileSync(path.join(ROOT, "app", "src", "main", "java", "kr", "ikahive", "collab", file), "utf8");

test("13MB data.js는 첫 페인트를 막지 않고 준비되면 알린다", () => {
  const html = read("index.html");
  assert.match(html, /<script async src="data\.js\?v=[^"]+" onload="window\.dispatchEvent\(new Event\('collab:archive'\)\)"><\/script>/);
  assert.match(html, /<script src="first-paint\.js\?v=pwa\d+"><\/script>\s*<\/body>/, "캐시 복원은 defer 스크립트보다 먼저 실행한다");
  assert.match(html, /<link rel="preconnect" href="https:\/\/www\.youtube\.com" crossorigin>/);
  assert.match(html, /<link rel="preconnect" href="https:\/\/i\.ytimg\.com" crossorigin>/);
});

test("last-good 첫 페이지를 먼저 그리고 전체 데이터로 교체한다", () => {
  const first = read("first-paint.js");
  const app = read("app.js");
  assert.match(first, /collab\.firstpage\.v2/);
  assert.match(first, /if \(window\.ARCHIVE_PREVIEW\) return;/, "전체 데이터가 이미 있으면 캐시를 덮어쓰지 않는다");
  assert.match(first, /CollabFirstRows/);
  assert.match(first, /data-first-id/);
  assert.match(first, /row\.tab === "notice"/, "공지 카드는 원문 링크를 유지한다");
  assert.match(app, /let data=window\.ARCHIVE_PREVIEW\|\|null;/);
  assert.match(app, /function saveFirstPaint\(rows\)/);
  assert.match(app, /collab\.firstpage\.v2/);
  assert.match(app, /if\(!data\)return;/, "데이터가 없으면 캐시 화면을 지우지 않는다");
  assert.match(app, /addEventListener\("collab:archive"/);
});

test("동기화는 전체 데이터가 준비된 뒤에만 시작한다", () => {
  const sync = read("sync.js");
  assert.match(sync, /if \(!window\.ARCHIVE_PREVIEW\) \{[\s\S]{0,160}collab:archive/);
});

test("두 번째 아카이브는 시작 시 파싱하지 않고 첫 화면 뒤에 예열한다", () => {
  const html = read("pager.html");
  const js = read("pager.js");
  assert.match(html, /<iframe[^>]*data-src="index\.html\?app=1&amp;embed=1&amp;site=tfu"/);
  assert.match(html, /pager-placeholder/);
  assert.match(js, /function ensure\(frame\)/);
  assert.match(js, /ensure\(frames\[index\]\)/);
  assert.match(js, /setTimeout\(scheduleWarm, 3500\)/);
});

test("모바일 CSS는 hover 모션을 끄고 터치 피드백과 화면 밖 컨테인먼트를 쓴다", () => {
  const css = read("style.css");
  assert.match(css, /touch-action:manipulation/);
  assert.match(css, /content-visibility:auto/);
  assert.match(css, /contain-intrinsic-size:auto 320px/);
  assert.match(css, /@media \(hover:none\)/);
  assert.match(css, /\.video-card:active\{transform:scale\(\.985\)/);
  assert.match(css, /html\[data-app\] #download-app,html\[data-app\] #install-app,html\[data-app\] \.install-app\{display:none!important\}/);
  assert.match(css, /html\[data-app\] \.watch-description-card[^{]*\{-webkit-user-select:text/);
});

test("네이티브 셸은 두 빌드 모두 동봉 셸을 쓰고 데이터만 원격에서 갱신한다", () => {
  const gradle = fs.readFileSync(path.join(ROOT, "app", "build.gradle"), "utf8");
  const activity = native("MainActivity.java");
  assert.match(gradle, /debug\s*\{[^}]*LOCAL_FIRST", "true"/s);
  assert.match(gradle, /release\s*\{[^}]*LOCAL_FIRST", "true"/s);
  assert.match(gradle, /QA_BUILD", "true"/);
  assert.match(gradle, /QA_BUILD", "false"/);
  assert.match(activity, /settings\.setCacheMode\(WebSettings\.LOAD_DEFAULT\)/);
  assert.doesNotMatch(activity, /clearCache\(true\)/);
  assert.match(activity, /private WebResourceResponse proxy\(Uri uri\)/);
  assert.match(activity, /path\.startsWith\("\/sync\/"\)/);
  assert.match(activity, /www\.ikahive\.kr/);
  assert.match(activity, /isPlayerHost/);
  assert.match(activity, /setSupportZoom\(false\)/);
  assert.match(activity, /setOnApplyWindowInsetsListener/);
  assert.match(activity, /pauseTimers/);
  assert.match(activity, /resumeTimers/);
});

test("재생 화면은 중복 진입을 막고 백그라운드에서 멈춘다", () => {
  const player = read("player.js");
  assert.match(player, /if\(dialog\.open&&current&&current\.id===video\.id\)return true;/);
  assert.match(player, /function suspend\(\)/);
  assert.match(player, /function resume\(\)/);
  assert.match(player, /if\(document\.hidden\)suspend\(\)/);
  assert.match(player, /suspend:suspend/);
  assert.match(player, /resume:resume/);
  assert.match(player, /code===101\|\|code===150/);
});

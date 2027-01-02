"use strict";
// 재생 화면은 IKAHIVE Android 1.0.4의 실제 구현을 그대로 옮긴다.
// 기준 자산: 1.0.4 APK의 assets/android-compact.css, production-watch.css,
// video-session.js, index.html. 네이티브 셸과 웹 화면이 어긋나지 않는지 확인한다.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "web", "public");
const read = file => fs.readFileSync(file, "utf8");
const player = read(path.join(PUBLIC, "player.js"));
const html = read(path.join(PUBLIC, "index.html"));
const css = read(path.join(PUBLIC, "style.css"));

test("재생 화면 마크업은 1.0.4의 헤더·무대·10초·정보·설명 카드 구조를 쓴다", () => {
  for (const id of ["watch-close", "watch-stage", "watch-host", "watch-error", "watch-error-text", "watch-error-open", "watch-title", "watch-channel", "watch-date", "watch-length", "watch-tags", "watch-details", "watch-hash", "watch-desc", "watch-desc-full", "watch-note", "watch-more"]) {
    assert.ok(html.includes(`id="${id}"`), `${id} 마크업`);
  }
  for (const cls of ["watch-head", "watch-back", "watch-brand", "watch-stage", "video-layout", "ytwrap", "seek-bar", "seek-step", "seek-icon", "seek-value", "watch-info", "watch-title", "watch-meta", "watch-channel", "watch-date", "watch-keywords", "watch-description-card", "description-head", "description-toggle", "description-preview", "description-full", "description-note", "playback-status"]) {
    assert.ok(html.includes(`class="${cls}"`) || html.includes(`class="${cls} `) || html.includes(` ${cls}"`) || html.includes(` ${cls} `), `${cls} 클래스`);
  }
  assert.match(html, /class="watch-back"[^>]*aria-label="뒤로 가기"/);
  assert.match(player, /chip\.className="watch-keyword"/);
  assert.match(player, /chip\.className="watch-source-hashtag"/);
  assert.match(html, /class="watch-brand">IKA × TFU</);
  assert.doesNotMatch(html, /id="watch-progress"/, "1.0.4에는 별도 진행바가 없다");
  assert.doesNotMatch(html, /id="watch-mute"/, "음소거는 공식 컨트롤이 맡는다");
  assert.doesNotMatch(html, /id="watch-cc"/, "자막은 공식 컨트롤이 맡는다");
  assert.doesNotMatch(html, /id="watch-full"/, "전체 화면은 공식 컨트롤이 맡는다");
});

test("재생 화면은 로딩 스피너와 48dp 터치 영역을 유지한다", () => {
  assert.match(css, /\.watch-loading span\{[^}]*animation:watch-spin/);
  assert.match(css, /\.watch-dialog\.is-loading \.watch-loading\{display:grid\}/);
  assert.match(css, /@keyframes watch-spin\{to\{transform:rotate\(360deg\)\}\}/);
  assert.match(css, /\.description-toggle::after\{content:"";position:absolute;inset:-12px -10px\}/);
  assert.match(css, /\.playback-status button,\.watch-original\{[^}]*min-height:48px/);
});

test("1.0.4 재생 화면 CSS: 전체 화면 시트, 48dp 헤더, 폭 전체 16:9", () => {
  assert.match(css, /\.watch-dialog\{position:fixed;inset:0;[^}]*width:100%[^}]*height:100%/);
  assert.match(css, /\.watch-detail\{[^}]*display:flex;flex-direction:column[^}]*overflow-y:auto[^}]*background:var\(--bg\)/);
  assert.match(css, /\.watch-head\{[^}]*height:48px[^}]*min-height:48px/);
  assert.match(css, /\.watch-back\{[^}]*width:48px;height:48px[^}]*min-width:48px;min-height:48px/);
  assert.match(css, /\.watch-brand\{font-size:16px;font-weight:600/);
  assert.match(css, /\.watch-stage \.ytwrap\{[^}]*width:100%[^}]*border-radius:0[^}]*aspect-ratio:16\/9/);
  assert.match(css, /\.watch-dialog:not\(\.is-shorts\) \.watch-stage \.video-layout \.ytwrap\{width:min\(100%,calc\(\(100dvh - 48px - 58px/);
  assert.match(css, /\.seek-bar\{[^}]*justify-content:center;gap:20px/);
  assert.match(css, /\.seek-step\{[^}]*width:56px;height:48px[^}]*border-radius:8px;background:#171b2a/);
  assert.match(css, /\.seek-icon\{[^}]*width:34px;height:34px/);
  assert.match(css, /\.watch-info\{[^}]*padding:16px/);
  assert.match(css, /\.watch-title\{font-size:16px;font-weight:600/);
  assert.match(css, /\.watch-keyword\{[^}]*height:28px[^}]*border-radius:7px[^}]*font-size:12px/);
  assert.match(css, /\.watch-description-card\{[^}]*border-radius:12px;background:#1b1e2b/);
  assert.match(css, /\.description-preview\{[^}]*webkit-line-clamp:4/);
});

test("일반 영상은 16:9, Shorts는 9:16이며 Shorts에는 10초 바가 없다", () => {
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*aspect-ratio:9\/16/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*max-height:var\(--short-max-h\)/);
  assert.match(css, /\.watch-dialog\.is-shorts \.seek-bar\{display:none\}/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-title\{font-size:16px\}/);
  assert.match(css, /@media \(orientation:landscape\)\{[\s\S]*?--short-landscape-h/);
});

test("공식 임베드는 자동 재생·공식 컨트롤·Shorts 루프를 쓴다", () => {
  assert.match(player, /controls:"1"/);
  assert.match(player, /fs:"1"/, "일반 영상과 Shorts 모두 공식 전체 화면 버튼을 쓴다");
  assert.doesNotMatch(player, /fs:shorts\?"0"/, "Shorts에서 전체 화면을 숨기지 않는다");
  assert.match(player, /if\(shorts\)\{params\.set\("loop","1"\);params\.set\("playlist",video\.id\)\}/);
  assert.match(player, /enablejsapi:"1"/);
});

test("10초 탐색은 공식 seekTo로 보내고 반복 입력을 합친다", () => {
  assert.match(html, /data-watch-seek="-10"/);
  assert.match(html, /data-watch-seek="10"/);
  assert.match(player, /const SEEK_COALESCE_MS=150,SEEK_SETTLE_MS=1200,SEEK_MARGIN=0\.4;/);
  assert.match(player, /if\(now-watchLastDispatch>SEEK_COALESCE_MS\)dispatch\(\)/);
  assert.match(player, /post\(watchFrame,"seekTo",\[value,true\]\)/);
  assert.match(player, /for\(const btn of dialog\.querySelectorAll\("\[data-watch-seek\]"\)\)/);
});

test("설명 카드는 4줄 미리보기와 더보기 토글을 쓴다", () => {
  assert.match(player, /const long=body\.length>90\|\|body\.includes\("\\n"\)\|\|/);
  assert.match(player, /more\.hidden=!expandable/);
  assert.match(player, /preview\.hidden=open;\s*full\.hidden=!open;/);
  assert.match(player, /more\.setAttribute\("aria-expanded",String\(open\)\)/);
  assert.match(player, /className="watch-source-hashtag"/);
  assert.match(player, /chip\.dataset\.overflow="true"/);
});

test("실패 상태는 원인별로 다시 시도와 YouTube 원문 링크를 제공한다", () => {
  assert.match(player, /if\(code===100\)setWatchError/);
  assert.match(player, /code===101\|\|code===150/);
  assert.match(player, /,12000\);/, "무한 로딩 방지 타이머");
  assert.match(player, /open\.hidden=opts\.open===false/);
  assert.match(player, /retry\.hidden=opts\.retry===false/);
  assert.match(player, /if\(current\)mountWatchFrame\(current,0\)/);
});

test("재생을 닫으면 목록의 스크롤 위치로 돌아가고 세션을 남긴다", () => {
  assert.match(player, /if\(!dialog\.open\)savedScroll=window\.scrollY\|\|0;/);
  assert.match(player, /requestAnimationFrame\(\(\)=>\{if\(!dialog\.open\)window\.scrollTo\(0,y\)\}\)/);
  assert.match(player, /function capturePlayback\(\)/);
  assert.match(player, /localStorage\.setItem\("collab_watch_position_v1"/);
  assert.match(player, /capturePlayback:capturePlayback/);
});


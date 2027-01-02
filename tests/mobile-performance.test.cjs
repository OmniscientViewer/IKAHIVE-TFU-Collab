"use strict";
// Mobile performance contract: the 13MB catalog must not block first paint,
// the second archive must not parse at startup, and touch surfaces stay light.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, "web", "public", file), "utf8");

test("13MB 아카이브는 첫 화면 이후에야 도착한다", () => {
  const html = read("index.html");
  assert.doesNotMatch(html, /src="data\.js/, "한 파일 전체를 기다리면 첫 카드가 13MB 뒤에 온다");
  assert.match(html, /<script src="archive-shards\.js\?v=pwa\d+"><\/script>/, "탭 단위 로더가 첫 청크만 받는다");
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


test("모바일 CSS는 hover 모션을 끄고 터치 피드백과 화면 밖 컨테인먼트를 쓴다", () => {
  const css = read("style.css");
  assert.match(css, /touch-action:manipulation/);
  assert.match(css, /content-visibility:auto/);
  assert.match(css, /contain-intrinsic-size:auto 320px/);
  assert.match(css, /@media \(hover:none\)/);
  assert.match(css, /\.video-card:active\{transform:scale\(\.985\)/);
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

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

function loadPlayer() {
  const sandbox = {
    console,
    URLSearchParams,
    Date,
    Math,
    Number,
    String,
    JSON,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    location: { origin: "https://collab.example" },
    document: { readyState: "loading", addEventListener() {}, getElementById: () => null },
  };
  sandbox.window = sandbox;
  sandbox.window.matchMedia = () => ({ matches: false });
  sandbox.window.addEventListener = () => {};
  vm.createContext(sandbox);
  vm.runInContext(read("player.js"), sandbox);
  return sandbox.CollabPlayer;
}

const player = loadPlayer();
const HOUR = 3600000;
const iso = ms => new Date(ms).toISOString();

test("NEW 배지는 실제 공개 시각 기준 2시간 동안만 유지된다", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  assert.equal(player.isNewUpload({ published_at: iso(now - 60000) }, now), true, "업로드 직후");
  assert.equal(player.isNewUpload({ published_at: iso(now - HOUR) }, now), true, "1시간 경과");
  assert.equal(player.isNewUpload({ published_at: iso(now - (2 * HOUR - 1000)) }, now), true, "1시간 59분 59초");
  assert.equal(player.isNewUpload({ published_at: iso(now - 2 * HOUR) }, now), false, "정확히 2시간");
  assert.equal(player.isNewUpload({ published_at: iso(now - 3 * HOUR) }, now), false, "과거 영상 뒤늦은 수집");
  assert.equal(player.isNewUpload({ published_at: iso(now + 60000) }, now), false, "미래 공개 시각");
  assert.equal(player.isNewUpload({ date: "2026-12-30" }, now), false, "날짜만 있는 필드는 쓰지 않는다");
  assert.equal(player.isNewUpload({ published_at: "" }, now), false, "공개 시각 누락");
  assert.equal(player.isNewUpload({ published_at: "not-a-date" }, now), false, "해석 불가 값");
  assert.equal(player.isNewUpload({}, now), false);
});

test("미리보기는 원본과 같은 500ms 지연과 no-cookie 임베드를 쓴다", () => {
  const src = read("player.js");
  assert.match(src, /const HOVER_DELAY=500;/);
  assert.match(src, /setTimeout\(start,HOVER_DELAY\)/);
  assert.match(src, /const YT_ORIGIN="https:\/\/www\.youtube-nocookie\.com"/);
  assert.match(src, /YT_ORIGIN\+"\/embed\/"/);
  assert.match(src, /autoplay=1&mute=1&controls=0&disablekb=1&fs=0/);
  assert.match(src, /enablejsapi=1/);
  assert.match(src, /origin="\+originParam\(\)/);
});

test("미리보기 플레이어는 하나만 살아 있고 종료 시 정리된다", () => {
  const src = read("player.js");
  assert.match(src, /if\(activePreview&&activePreview\.stop\)activePreview\.stop\(\)/, "새 미리보기가 이전 미리보기를 정지");
  assert.match(src, /frames\.delete\(iframe\.contentWindow\)/);
  assert.match(src, /iframe\.remove\(\)/);
  assert.match(src, /thumb\.addEventListener\("mouseleave",\(\)=>\{stop\(\)\}\)/);
  assert.match(src, /if\(ticker\)\{clearInterval\(ticker\);ticker=0\}/, "진행 타이머 정리");
  assert.match(src, /function stopAll\(\)/);
});

test("진행바는 공식 API의 실제 시간과 클릭·드래그 탐색을 쓴다", () => {
  const src = read("player.js");
  assert.match(src, /post\(iframe,"seekTo",\[next,true\]\)/);
  assert.match(src, /info\.time\b/);
  assert.match(src, /info\.duration>0\)duration=info\.duration/);
  assert.match(src, /rect\.width>0\?Math\.min\(1,Math\.max\(0,\(event\.clientX-rect\.left\)\/rect\.width\)\)/);
  assert.match(src, /setPointerCapture\(event\.pointerId\)/);
  assert.match(src, /releasePointerCapture/);
  assert.match(src, /addEventListener\("pointercancel"/);
  assert.match(src, /stopCtl\(event\);seekFromPointer\(event\)/, "드래그 중 카드 클릭으로 새지 않는다");
});

test("미리보기 소리·자막 토글은 공식 명령만 사용한다", () => {
  const src = read("player.js");
  assert.match(src, /post\(iframe,next\?"mute":"unMute"\)/);
  assert.match(src, /post\(iframe,"setVolume",\[100\]\)/);
  assert.match(src, /post\(iframe,"loadModule",\["captions"\]\)/);
  assert.match(src, /post\(iframe,"setOption",\["captions","track",\{languageCode:"ko"\}\]\)/);
  assert.match(src, /ui\.cc\.setAttribute\("aria-pressed",String\(next\)\)/);
});

test("미리보기에서 본편으로 넘어갈 때 재생 위치가 전달된다", () => {
  const src = read("player.js");
  assert.match(src, /const handoff=activePreview&&activePreview\.id===video\.id\?activePreview\.time:0;/);
  assert.match(src, /mountWatchFrame\(video,\(startAt\|\|0\)>0\?startAt:handoff\)/);
  assert.match(src, /params\.set\("start",String\(Math\.floor\(startAt\)\)\)/);
});

test("본편 화면은 공식 컨트롤을 쓰고 실패 상태를 처리한다", () => {
  const src = read("player.js");
  const html = read("index.html");
  assert.match(html, /id="watch-dialog"/);
  assert.match(html, /id="watch-host"/);
  assert.match(html, /id="watch-error"/);
  assert.match(html, /id="watch-title"/);
  assert.match(html, /id="watch-channel"/);
  assert.match(html, /id="watch-error-open"/);
  assert.match(src, /autoplay:"1",playsinline:"1",controls:"1"/);
  assert.match(src, /post\(frame,"addEventListener",\["onError"\]\)/);
  assert.match(src, /if\(code===100\)setWatchError/);
  assert.match(src, /,12000\);/, "무한 로딩 방지 타이머");
  assert.match(src, /window\.addEventListener\("popstate"/, "뒤로 가기로 닫힌다");
  assert.match(src, /dialog\.addEventListener\("cancel"/);
  assert.match(src, /destroyWatchFrame\(\)/);
});

test("Shorts는 세로 비율로 재생한다", () => {
  const css = read("style.css");
  const src = read("player.js");
  assert.match(src, /dialog\.classList\.toggle\("is-shorts",shorts\)/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*aspect-ratio:9\/16/);
});

test("썸네일 중앙 오버레이는 사라지고 카드는 사이트 재생으로 연결된다", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /YouTube에서 보기/);
  assert.doesNotMatch(app, /play-pill/);
  assert.match(app, /if\(e\.metaKey\|\|e\.ctrlKey\|\|e\.shiftKey\|\|e\.altKey\|\|e\.button!==0\)return;/, "새 탭 열기는 유지");
  assert.match(app, /e\.preventDefault\(\);\s*player\.open\(v\);/);
  assert.match(app, /if\(!notice\)\{[\s\S]*?player\.attachPreview/);
  assert.match(app, /function renderGrid\(\)\{\s*if\(!data\)return;[\s\S]{0,900}?const grid=\$\("#content-grid"\);player\.stopAll\(\);/);
});

test("NEW 배지는 분류 아이콘 바로 오른쪽에 붙고 스펙 색상을 쓴다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.match(app, /for\(const mark of marks\)badges\.append\(contentBadge\(mark\)\);\s*const fresh=player\.newBadge\(v\);/);
  assert.match(css, /\.thumb-new\{[^}]*height:15px[^}]*border-radius:3px[^}]*background:#e0444d[^}]*color:#fff[^}]*font-size:10px[^}]*font-weight:600/);
  assert.match(css, /@media\(max-width:520px\)\{\.thumb-new\{height:14px;font-size:9px/);
  assert.match(css, /\.content-marks\{[^}]*gap:5px/);
});

test("세 그룹 멤버 프로필은 같은 규격을 쓴다", () => {
  const css = read("style.css");
  const app = read("app.js");
  assert.match(css, /\.member\{[^}]*font-size:14\.5px/);
  assert.match(css, /\.member \.avatar\{height:var\(--member-avatar,73px\);width:var\(--member-avatar,73px\)/);
  assert.match(css, /#members\[data-mode="split"\]\{--member-avatar:clamp\(40px,calc\(\(100vw - 68px\)\/6\),44px\);--member-gap:8px\}/, "모바일 아바타는 40~44px 유동");
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\{display:grid;grid-template-columns:repeat\(var\(--member-cols,6\),minmax\(0,var\(--member-avatar,73px\)\)\);justify-content:center;gap:var\(--member-gap,16px\)/, "두 그룹이 같은 프로필·간격을 쓴다");
  assert.doesNotMatch(css, /body\[data-site="tfu"\] \.members\{justify-content:center;gap:25px\}/);
  assert.match(app, /if\(state\.site==="tfu"\)\{[\s\S]*?memberButton\(name,asset,short,true\)/, "USPEER는 사진+이름이 하나의 필터 버튼");
  assert.match(app, /const b=button\("","member"\+\(photo\?" member-photo":""\),state\.member===name/, "그룹 멤버와 같은 규격의 버튼");
  assert.match(app, /b\.setAttribute\("aria-label",name\+" 콘텐츠 필터"\)/);
  assert.doesNotMatch(app, /member-photo[\s\S]{0,400}openPhoto/, "USPEER 프로필은 확대 모달을 열지 않는다");
});

test("USPEER 대표 로고는 확대 없이 정적으로 표시된다", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /openPhoto\("sarang-banner"/);
  assert.match(read("index.html"), /<dialog id="photo-dialog"/, "공용 확대 모달은 남는다");
});

test("IVE·KiiiKiii 그룹 카드는 배너 하나로 선택하고 다시 누르면 전체로 돌아온다", () => {
  const app = read("app.js");
  assert.match(app, /function pickGroup\(group\)\{state\.group=state\.group===group\?"ALL":group/);
  assert.match(app, /const card=el\("button","hero-group"/);
  assert.match(read("index.html"), /<dialog id="photo-dialog"/, "공용 확대 모달은 남는다");
});

test("공지 항목은 영상이 아니므로 원문 링크를 유지한다", () => {
  const app = read("app.js");
  assert.match(app, /if\(notice\)\{a\.target="_blank";a\.rel="noopener noreferrer"\}/);
  const src = read("player.js");
  assert.match(src, /if\(!video\|\|!video\.id\|\|video\.tab==="notice"\)return;/, "공지는 미리보기 대상이 아니다");
  assert.match(src, /if\(!dialog\|\|!video\|\|video\.tab==="notice"\|\|!video\.id\)return false;/);
});

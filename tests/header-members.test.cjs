const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

test("상단 헤더는 두 브랜드를 같은 크기의 세그먼트 버튼으로 묶는다", () => {
  const css = read("style.css");
  const html = read("index.html");
  assert.match(css, /\.brand-switch\{display:inline-flex;align-items:center;flex:0 0 auto;gap:2px;padding:2px;border:1px solid var\(--line\);border-radius:999px/);
  assert.match(css, /\.brand-switch button\{font-size:15px;font-weight:800;letter-spacing:-\.035em;line-height:1\.2;padding:6px 12px;border-radius:999px/);
  assert.doesNotMatch(css, /\.brand-switch button\[aria-pressed=true\]\{color:var\(--text\);border-bottom-color/, "밑줄 대신 세그먼트 배경을 쓴다");
  assert.match(css, /\.header-inner\{[^}]*padding:10px 34px\}/, "헤더 세로 여백을 줄인다");
  assert.match(html, /<div class="brand-switch" role="group" aria-label="사이트 전환"><button type="button" data-site="ika" aria-pressed="true">IKAHIVE<\/button><span class="brand-sep" aria-hidden="true">×<\/span><button type="button" data-site="tfu" aria-pressed="false">TIME FOR US<\/button><\/div>/);
});

test("헤더는 검색과 아이콘형 설치 버튼을 그대로 유지한다", () => {
  const html = read("index.html");
  assert.match(html, /<input id="search" type="search"/);
  assert.match(html, /<button id="install-app" type="button" class="install-app" aria-label="앱 설치" title="앱 설치" hidden>/);
  const install = html.slice(html.indexOf('id="install-app"'), html.indexOf("</button>", html.indexOf('id="install-app"')));
  assert.ok(!/>[^<]*[가-힣A-Za-z][^<]*<\/button>/.test(install), "설치 버튼은 아이콘만 남긴다");
});

test("그룹 선택은 ALL·IVE·KiiiKiii 하나의 세그먼트 컨트롤이다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.match(app, /for\(const name of \["ALL","IVE","KiiiKiii"\]\)group\.append\(button\(name,"",state\.group===name/);
  assert.match(app, /group\.setAttribute\("role","group"\)/);
  assert.match(css, /\.group-select\{display:inline-flex;align-items:center;align-self:flex-start;gap:2px;margin-top:9px;padding:2px;max-width:100%;border:1px solid var\(--line\);border-radius:999px/);
  assert.match(css, /\.group-select button\{[^}]*transition:color \.2s ease,background \.2s ease,box-shadow \.2s ease/, "선택 하이라이트는 200ms");
  assert.match(css, /\.group-select button\[aria-pressed=true\]\{color:var\(--text\);background:var\(--accent-soft\);box-shadow:inset 0 0 0 1px var\(--accent\)\}/);
  assert.doesNotMatch(app, /avatar all/, "ALL 프로필을 만들지 않는다");
});

test("배너 전체가 그룹 선택 영역이고 중복 토글은 없다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.match(app, /const card=el\("button","hero-group"\+\(state\.group===name\?" selected":""\)\)/);
  assert.match(app, /card\.setAttribute\("aria-pressed",String\(state\.group===name\)\)/);
  assert.match(app, /card\.addEventListener\("click",\(\)=>pickGroup\(name\)\)/);
  assert.doesNotMatch(app, /hero-select|groupToggle|state\.expanded/, "별도 선택 오버레이와 펼침 토글을 두지 않는다");
  assert.doesNotMatch(css, /\.hero-select|\.group-toggle/);
  assert.match(css, /\.hero-group\.selected:before\{border-color:var\(--accent\);opacity:\.92\}/, "선택 배너만 은은한 테두리");
  assert.match(css, /\.hero-group:before\{content:"";position:absolute;inset:0;border:2px solid transparent;pointer-events:none;z-index:2;transition:border-color \.2s ease\}/);
});

test("멤버 영역은 IVE·KiiiKiii 두 개의 독립 영역이다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.match(app, /m\.dataset\.mode="split"/);
  assert.match(app, /for\(const \[name,list\] of \[\["IVE",memberData\.IVE\],\["KiiiKiii",memberData\.KiiiKiii\]\]\)/);
  assert.match(app, /const muted=state\.group!=="ALL"&&state\.group!==name/);
  assert.match(app, /if\(muted\)\{block\.setAttribute\("aria-hidden","true"\);block\.inert=true\}/);
  assert.match(app, /block\.style\.setProperty\("--member-cols",String\(list\.length\)\)/, "그룹마다 자기 인원수로 배치");
  assert.match(css, /\.members\[data-mode="split"\]\{display:grid;grid-template-columns:1fr 1fr;align-items:start;gap:0/);
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\{display:grid;grid-template-columns:repeat\(var\(--member-cols,6\),minmax\(0,var\(--member-avatar,73px\)\)\);justify-content:center;gap:var\(--member-gap,16px\)/, "같은 프로필·간격, 가운데 정렬");
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\+\.member-group\{border-left:1px solid var\(--line\)\}/);
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\.is-muted\{opacity:0;pointer-events:none\}/, "PC에서는 자리를 지킨 채 사라진다");
  const splitRules = css.match(/\.members\[data-mode="split"\][^{]*\{[^}]*\}/g).join("");
  assert.doesNotMatch(splitRules, /space-between/, "강제 균등 배치를 쓰지 않는다");
});

test("좁은 화면에서는 두 그룹을 쌓고 고른 그룹만 남긴다", () => {
  const css = read("style.css");
  assert.match(css, /#members\[data-mode="split"\]\{--member-avatar:clamp\(40px,calc\(\(100vw - 68px\)\/6\),44px\);--member-gap:8px\}/, "모바일 아바타 40~44px");
  assert.match(css, /\.members\[data-mode="split"\]\{grid-template-columns:1fr;gap:8px;padding:2px 0 0\}/);
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\+\.member-group\{border-left:0;border-top:1px solid var\(--line\);padding-top:10px\}/);
  assert.match(css, /\.members\[data-mode="split"\] \.member-group\.is-muted\{display:none\}/);
});

test("좁은 PC는 IVE 여섯 명 기준으로 두 그룹에 같은 값을 쓴다", () => {
  const css = read("style.css");
  assert.match(css, /@media\(min-width:601px\) and \(max-width:1180px\)\{\s*\.members\[data-mode="split"\] \.member-group\{--member-avatar:clamp\(36px,calc\(\(50vw - 84px\)\/6\),73px\);--member-gap:clamp\(6px,1\.1vw,16px\)\}/);
  assert.doesNotMatch(css, /\.member-group:nth-child\(2\) \.avatar\{width:/, "키키만 확대하지 않는다");
});

test("그룹 전환은 멤버 선택을 초기화하고 되돌아온다", () => {
  const app = read("app.js");
  assert.match(app, /function pickGroup\(group\)\{state\.group=state\.group===group\?"ALL":group;state\.member="ALL";resetFilters\(\);render\(\);\}/);
  assert.match(app, /state\.member=state\.member===name\?"ALL":name/, "같은 멤버 재선택은 필터 해제");
});

test("멤버 순서와 선택 상태 표시는 그대로다", () => {
  const app = read("app.js");
  assert.match(app, /const memberData=\{IVE:\[\["안유진","yujin","유진"\],\["가을","gaeul"\],\["레이","rei"\],\["장원영","wonyoung","원영"\],\["리즈","liz"\],\["이서","leeseo"\]\],KiiiKiii:\[\["이솔","leesol"\],\["지유","jiyu"\],\["수이","sui"\],\["하음","haum"\],\["키야","kiya"\]\],USPEER:/);
  assert.match(app, /b\.dataset\.member=name;/);
  const css = read("style.css");
  assert.match(css, /\.member\[aria-pressed=true\] \.avatar\{outline:2px solid var\(--accent\)\}/);
});

test("그룹 전환 애니메이션은 prefers-reduced-motion을 존중한다", () => {
  const css = read("style.css");
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*?\.group-select button,\.members\[data-mode="split"\] \.member-group,\.hero-group:before/);
});

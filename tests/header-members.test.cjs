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

test("멤버 줄에는 ALL 프로필이 없고 실제 멤버 수로 균등 배치한다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.doesNotMatch(app, /avatar all/, "ALL 프로필을 만들지 않는다");
  assert.doesNotMatch(app, /pickAll/, "ALL 버튼 핸들러를 두지 않는다");
  assert.match(app, /m\.style\.setProperty\("--member-cols",String\(list\.length\)\)/, "멤버 수로 나눈다");
  assert.match(css, /\.members\{display:grid;grid-template-columns:repeat\(var\(--member-cols,7\),minmax\(0,84px\)\)/);
  assert.match(css, /#members\[data-mode="grid"\]\{display:grid;grid-template-columns:repeat\(var\(--member-cols,6\),minmax\(0,1fr\)\)/);
  assert.doesNotMatch(css, /\.member \.avatar\.all\{/, "ALL 아바타 스타일도 남기지 않는다");
});

test("전체 보기는 같은 멤버 재선택으로 돌아온다", () => {
  const app = read("app.js");
  assert.match(app, /if\(state\.member===name\)state\.member="ALL"/);
  assert.match(app, /function pickGroup\(group\)\{state\.group=state\.group===group\?"ALL":group;state\.member="ALL"/);
});

test("통합 보기는 가로 스크롤과 추가 멤버 표시를 유지한다", () => {
  const app = read("app.js");
  const css = read("style.css");
  assert.match(app, /const combined=state\.site==="ika"&&!state\.expanded/);
  assert.match(app, /m\.dataset\.mode=combined\?"scroll":"grid"/);
  assert.match(app, /m\.dataset\.overflow=String\(m\.scrollWidth-m\.clientWidth-m\.scrollLeft>4\)/);
  assert.match(css, /\.members\[data-overflow="true"\]\{mask-image:linear-gradient\(90deg,#000 calc\(100% - 36px\),transparent\)/);
  assert.match(css, /#members\[data-mode="scroll"\] \.member\{flex:0 0 auto;width:calc\(var\(--member-avatar\) \+ 14px\)\}/);
});

test("모바일 멤버 타이포와 터치 영역을 확보한다", () => {
  const css = read("style.css");
  assert.match(css, /#members \.member\{font-size:clamp\(12px,3\.2vw,13px\)[^}]*min-height:44px\}/);
  assert.match(css, /#members \.member \.member-name\{max-width:100%;text-align:center;white-space:nowrap/);
  assert.match(css, /#members\{--member-avatar:clamp\(40px,min\(13\.6vw/);
  assert.match(css, /#members\[data-mode="scroll"\]\{--member-avatar:44px/, "스크롤 모드는 44px 고정");
});

test("멤버 순서와 선택 상태 표시는 그대로다", () => {
  const app = read("app.js");
  assert.match(app, /const memberData=\{IVE:\[\["안유진","yujin","유진"\],\["가을","gaeul"\],\["레이","rei"\],\["장원영","wonyoung","원영"\],\["리즈","liz"\],\["이서","leeseo"\]\],KiiiKiii:\[\["이솔","leesol"\],\["지유","jiyu"\],\["수이","sui"\],\["하음","haum"\],\["키야","kiya"\]\],USPEER:/);
  assert.match(app, /const list=combined\?\[\.\.\.memberData\.IVE,\.\.\.memberData\.KiiiKiii\]:memberData\[group\]/);
  assert.match(app, /b\.dataset\.member=name;b\.dataset\.selected=String\(state\.member===name\)/);
  const css = read("style.css");
  assert.match(css, /\.member\[aria-pressed=true\] \.avatar\{outline:2px solid var\(--accent\)\}/);
});

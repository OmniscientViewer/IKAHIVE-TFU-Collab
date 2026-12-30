const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

test("USPEER 멤버는 접기 없이 항상 노출된다", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /groupToggle\("USPEER"\)/);
  assert.match(app, /const group=state\.site==="tfu"\?"USPEER":state\.expanded/);
  assert.match(app, /m\.setAttribute\("aria-label",state\.site==="tfu"\?"USPEER 멤버":"멤버 필터"\)/);
});

test("IVE·KiiiKiii 접기 시스템은 그대로 남는다", () => {
  const app = read("app.js");
  assert.match(app, /function groupToggle\(name\)/);
  assert.match(app, /card\.append\(pick,groupToggle\(name\)\)/);
});

test("USPEER 배너는 20% 낮은 높이와 네이비→로즈 그라데이션을 쓴다", () => {
  const css = read("style.css");
  assert.match(css, /\.hero\.tfu-hero\{\s*min-height:189px/);
  assert.match(css, /\.hero\.tfu-hero \.hero-group\{min-height:189px\}/);
  assert.match(css, /\.hero\.tfu-hero\{[^}]*background:linear-gradient\(100deg,#080d15/);
  assert.match(css, /\.hero\.tfu-hero \.hero-intro\{[^}]*background:none/);
  assert.match(css, /\.hero\.tfu-hero \.logo-card \.hero-logo\{[^}]*border-radius:10px/);
  assert.doesNotMatch(css, /mask-image:linear-gradient\(180deg,transparent,#000 13%/, "로고는 더 이상 페이드 마스크를 쓰지 않는다");
});

test("모바일 배너와 멤버 타이포는 독립적으로 조정된다", () => {
  const css = read("style.css");
  assert.match(css, /@media\(max-width:520px\)\{[\s\S]*?\.hero\.tfu-hero\{[\s\S]*?grid-template-columns:1fr/);
  assert.match(css, /\.hero\.tfu-hero \.hero-visual\{height:124px\}/);
  assert.match(css, /body\[data-site="tfu"\] #members \.member\{font-size:14\.5px\}/);
  assert.match(css, /body\[data-site="tfu"\] #members \.member\{font-size:clamp\(13\.2px,3\.6vw,14\.5px\)\}/);
  assert.match(css, /body\[data-site="tfu"\] \.members-section\{padding:17px 0 13px\}/);
  assert.match(css, /body\[data-site="tfu"\] \.members-section\{padding:13px 0 8px\}/);
  assert.match(css, /body\[data-site="tfu"\] \.member-heading\{position:absolute/, "Members 문구는 시각적으로 숨기고 접근성만 남긴다");
});

test("상단 5대 메뉴와 자동 동기화·PWA는 그대로 동작한다", () => {
  const app = read("app.js");
  const sw = read("sw.js");
  const html = read("index.html");
  assert.match(app, /const tabs=\[\["contents"/);
  assert.ok(app.includes("install-app") || html.includes("install-app"));
  const version = html.match(/style\.css\?v=(pwa\d+)/)[1];
  assert.ok(sw.includes(`style.css?v=${version}`));
  assert.match(sw, /const CACHE = "ikahive-tfu-pwa-20261230-v9"/);
});

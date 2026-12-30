const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

test("USPEER는 ALL과 여섯 멤버를 분리된 단일 행에 노출한다", () => {
  const app = read("app.js");
  assert.match(app, /if\(state\.site==="tfu"\)\{[\s\S]*?m\.dataset\.mode="grid"/, "USPEER는 단일 그룹 레이아웃");
  assert.match(app, /m\.setAttribute\("aria-label","USPEER 멤버"\)/);
  assert.match(app, /const all=memberButton\("ALL","uspeer-logo","ALL",true\);[\s\S]*?m\.append\(all\);[\s\S]*?for\(const \[name,asset,short\] of list\)m\.append\(memberButton\(name,asset,short,true\)\)/);
  assert.match(app, /m\.style\.setProperty\("--member-cols",String\(list\.length\+1\)\)/);
  assert.match(read("style.css"), /\.member-all\{margin-inline-end:var\(--tfu-all-space\)\}/);
  assert.match(read("style.css"), /grid-template-columns:calc\(var\(--member-avatar\) \+ var\(--tfu-all-space\)\) repeat\(6,minmax\(0,var\(--member-avatar\)\)\)/);
  assert.doesNotMatch(app, /groupToggle|member-group[\s\S]{0,80}USPEER/, "USPEER에는 그룹 선택 구조를 두지 않는다");
  assert.doesNotMatch(read("style.css"), /body\[data-site="tfu"\] \.members\[data-mode="split"\]/, "USPEER 멤버 CSS는 그대로 둔다");
});

test("IVE·KiiiKiii 그룹은 배너와 세그먼트 버튼 하나로 움직인다", () => {
  const app = read("app.js");
  assert.match(app, /for\(const name of \["ALL","IVE","KiiiKiii"\]\)group\.append\(button\(name/);
  assert.match(app, /card\.addEventListener\("click",\(\)=>pickGroup\(name\)\)/);
  assert.doesNotMatch(app, /state\.expanded|groupToggle/);
});

test("USPEER 배너는 20% 낮은 높이와 Youth Blue × Rose 그라데이션을 쓴다", () => {
  const css = read("style.css");
  assert.match(css, /\.hero\.tfu-hero\{\s*min-height:189px/);
  assert.match(css, /\.hero\.tfu-hero \.hero-group\{min-height:189px\}/);
  assert.match(css, /\.hero\.tfu-hero\{[^}]*background:linear-gradient\(110deg,#19394e 0%,#292b40 48%,#75475e 100%\)/);
  assert.match(css, /\.hero\.tfu-hero \.hero-intro\{[^}]*background:none/);
  assert.match(css, /\.hero\.tfu-hero \.logo-card \.hero-logo\{[^}]*border-radius:10px/);
  assert.doesNotMatch(css, /mask-image:linear-gradient\(180deg,transparent,#000 13%/, "로고는 더 이상 페이드 마스크를 쓰지 않는다");
});

test("모바일 배너와 멤버 타이포는 독립적으로 조정된다", () => {
  const css = read("style.css");
  assert.match(css, /@media\(max-width:520px\)\{[\s\S]*?\.hero\.tfu-hero\{[\s\S]*?grid-template-columns:1fr/);
  assert.match(css, /\.hero\.tfu-hero \.hero-visual\{height:124px\}/);
  assert.match(css, /#members \.member\{font-size:clamp\(12px,3\.2vw,13px\)/, "모바일 멤버 이름 12~13px");
  assert.match(css, /body\[data-site="tfu"\] \.members-section\{padding:17px 0 13px\}/);
  assert.match(css, /body\[data-site="tfu"\] \.members-section\{padding:13px 0 8px\}/);
  assert.doesNotMatch(css, /body\[data-site="tfu"\] \.member-heading\{position:absolute/, "Members 제목을 노출한다");
  assert.match(css, /body\[data-site="tfu"\] \.member-heading span\{color:var\(--accent\);font-weight:650\}/);
  assert.match(css, /--member-avatar:clamp\(32px,calc\(\(100vw - 72px\)\/7\),44px\)/);
  assert.match(read("index.html"), /id="selected-member" aria-live="polite"/);
});

test("상단 5대 메뉴와 자동 동기화·PWA는 그대로 동작한다", () => {
  const app = read("app.js");
  const sw = read("sw.js");
  const html = read("index.html");
  assert.match(app, /const tabs=\[\["contents"/);
  assert.ok(app.includes("install-app") || html.includes("install-app"));
  const version = html.match(/style\.css\?v=(pwa\d+)/)[1];
  assert.ok(sw.includes(`style.css?v=${version}`));
  assert.match(sw, /const CACHE = "ikahive-tfu-pwa-20261230-v\d+"/);
});

test("ALL은 멤버 필터를 해제하고 선택 상태 및 그룹 전환을 보존한다", () => {
  const vm = require("node:vm");
  const app = read("app.js");
  const make = (tag, cls="", text="") => ({
    tag, cls, textContent: text, dataset: {}, attributes: {}, children: [],
    style: {setProperty(){}}, classList: {add(){}, toggle(){}},
    setAttribute(k,v){this.attributes[k]=v}, removeAttribute(k){delete this.attributes[k]},
    replaceChildren(){this.children=[]}, append(...nodes){this.children.push(...nodes)},
    focus(){this.focused=true}
  });
  const nodes = {"#members":make("div"), "#members-section":make("section"), "#selected-member":make("span")};
  const state = {site:"tfu",group:"USPEER",member:"ALL",page:3};
  const ctx = {
    state, $:s=>nodes[s], el:make, img:(asset,alt)=>({asset,alt}),
    button:(text,cls,pressed,click)=>Object.assign(make("button",cls,text),{pressed,click}),
    resetFilters:()=>{state.page=1},
    document:{querySelector:()=>null},
    render:()=>vm.runInContext("members()", sandbox)
  };
  const sandbox=vm.createContext(ctx);
  const memberData=app.slice(app.indexOf("const memberData="),app.indexOf("const tabs="));
  const members=app.slice(app.indexOf("function members(){"),app.indexOf("function nav(){"));
  vm.runInContext(memberData+members+"members()",sandbox);
  const buttons=()=>nodes["#members"].children;
  const picked=()=>buttons().filter(b=>b.pressed).map(b=>b.dataset.member);
  assert.deepStrictEqual(buttons().map(b=>b.dataset.member),["ALL","소이","시안","서유","다온","채나","로아"]);
  assert.deepStrictEqual(picked(),["ALL"]);
  assert.equal(nodes["#selected-member"].textContent,"전체");
  buttons()[1].click();
  assert.deepStrictEqual(picked(),["소이"]);
  assert.equal(nodes["#selected-member"].textContent,"소이");
  assert.equal(state.page,1);
  buttons()[0].click();
  assert.deepStrictEqual(picked(),["ALL"]);
  assert.equal(state.group,"USPEER");
  assert.equal(nodes["#selected-member"].textContent,"전체");
  buttons()[1].click();
  buttons()[1].click();
  assert.deepStrictEqual(picked(),["ALL"]);
  Object.assign(state,{site:"ika",group:"ALL",member:"ALL"});
  vm.runInContext("members()", sandbox);
  assert.equal(buttons().length,2);
  assert.equal(buttons().flatMap(group=>group.children).length,11);
  assert.ok(buttons().flatMap(group=>group.children).every(b=>b.dataset.member!=="ALL"));
});

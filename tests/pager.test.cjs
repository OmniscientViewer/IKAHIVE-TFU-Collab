"use strict";
// 앱은 IKAHIVE(IVE·KiiiKiii)와 TIME FOR US(USPEER)를 각각 독립 페이지로 열고 좌우로 넘긴다.
// 이 테스트는 셸 마크업, 제스처 판정, 콘텐츠 분리가 서로 어긋나지 않는지 확인한다.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "web", "public");
const read = file => fs.readFileSync(path.join(PUBLIC, file), "utf8");
const pagerHtml = read("pager.html");
const pagerJs = read("pager.js");

function stubElement(overrides = {}) {
  return {
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {},
    setAttribute() {},
    ...overrides
  };
}

// pager.js는 브라우저 전용이므로 최소 DOM 스텁으로 로드해 판정 함수만 꺼내 쓴다.
function loadPager() {
  const tabs = [0, 1].map(page => stubElement({ dataset: { page: String(page) } }));
  const frames = [0, 1].map(() => ({ contentDocument: null, dataset: { src: "index.html?app=1&embed=1&site=ika" }, src: "", addEventListener() {}, removeAttribute() {}, closest: () => ({ classList: { add() {} } }) }));
  const track = stubElement();
  const indicator = { querySelectorAll: () => tabs };
  const window = {
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    innerWidth: 360
  };
  const context = vm.createContext({
    window,
    document: {
      getElementById: id => (id === "collab-track" ? track : indicator),
      querySelectorAll: () => frames
    },
    performance: { now: () => 0 },
    setTimeout: () => 0,
    requestAnimationFrame: () => 0
  });
  vm.runInContext(pagerJs, context);
  return { api: window.CollabPager, track };
}

test("셸은 두 아카이브를 각각 독립 문서로 띄운다", () => {
  const pages = [...pagerHtml.matchAll(/<section class="pager-page" data-site="(ika|tfu)"[\s\S]*?<iframe[^>]*(?:src|data-src)="([^"]+)"/g)];
  assert.equal(pages.length, 2, "페이지는 두 개여야 합니다");
  assert.deepEqual(pages.map(page => page[1]), ["ika", "tfu"]);
  for (const [, site, src] of pages) {
    assert.match(src, /index\.html\?app=1&amp;embed=1&amp;site=/);
    assert.ok(src.includes(`site=${site}`), `${site} 페이지 주소`);
  }
  assert.equal((pagerHtml.match(/<iframe/g) || []).length, 2, "페이지마다 별도 iframe이어야 상태가 섞이지 않습니다");
  assert.ok(pagerHtml.includes('allow="fullscreen; encrypted-media; picture-in-picture"'));
  assert.ok(pagerHtml.includes("allowfullscreen"));
});

test("하단 인디케이터로 두 페이지를 오갈 수 있다", () => {
  const indicator = pagerHtml.match(/<nav class="pager-indicator"[\s\S]*?<\/nav>/)[0];
  const tabs = [...indicator.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map(match => match[0]);
  assert.equal(tabs.length, 2);
  assert.match(tabs[0], /data-page="0"[^>]*aria-selected="true"/);
  assert.match(tabs[1], /data-page="1"[^>]*aria-selected="false"/);
  assert.ok(indicator.includes(">IKAHIVE<") && indicator.includes(">TIME FOR US<"));
  assert.ok(pagerHtml.includes('id="collab-track"'));
  assert.match(pagerJs, /tab\.addEventListener\("click"/);
});

test("스와이프 판정은 거리와 속도로만 페이지를 넘긴다", () => {
  const { api } = loadPager();
  assert.equal(api.resolveSwipe(-120, 360, 0), 1, "충분히 왼쪽으로 끌면 다음 페이지");
  assert.equal(api.resolveSwipe(120, 360, 0), -1, "충분히 오른쪽으로 끌면 이전 페이지");
  assert.equal(api.resolveSwipe(-40, 360, -0.6), 0, "40px 빠른 튕김은 짧은 제스처로 복귀");
  assert.equal(api.resolveSwipe(-60, 360, -0.6), 1, "충분히 빠른 튕김은 넘어간다");
  assert.equal(api.resolveSwipe(-40, 360, 0), 0, "짧고 느린 드래그는 무시");
  assert.equal(api.resolveSwipe(12, 360, 0), 0, "탭 수준의 움직임은 무시");
  assert.equal(api.resolveSwipe(-90, 360, 0.9), 1, "먼 거리는 속도 방향과 무관하게 넘어간다");
  assert.equal(api.resolveSwipe(-120, 0, 0), 0, "너비를 모르면 넘기지 않는다");
  assert.equal(api.resolveSwipe(Number.NaN, 360, 0), 0);
});

test("인디케이터 전환은 트랙을 한 페이지 너비만큼 옮긴다", () => {
  const { api, track } = loadPager();
  assert.equal(api.index(), 0);
  api.go(1);
  assert.equal(api.index(), 1);
  assert.ok(track.style.transform.includes("-360px"), track.style.transform);
  api.go(9);
  assert.equal(api.index(), 1, "마지막 페이지를 넘어가지 않는다");
  api.go(-3);
  assert.equal(api.index(), 0);
});

test("페이지 넘김은 재생·입력·가로 스크롤 위에서 시작하지 않는다", () => {
  assert.match(pagerJs, /dialog\[open\], \[data-pager-block\]/);
  assert.match(pagerJs, /input, select, textarea, video, audio, \[contenteditable=true\]/);
  assert.match(pagerJs, /overflowX\) && n\.scrollWidth > n\.clientWidth/);
  // 세로로 그은 제스처는 페이지를 넘기지 않는다.
  assert.match(pagerJs, /Math\.abs\(dx\) > Math\.abs\(dy\) \* GESTURE\.RATIO \? "x" : "y"/);
});

test("가로 제스처는 브라우저 뒤로가기로 새지 않는다", () => {
  assert.match(pagerJs, /doc\.addEventListener\("touchmove"[\s\S]*?\{ passive: false \}/);
  assert.match(pagerJs, /gesture\.axis === "x" && event\.cancelable\) event\.preventDefault\(\)/);
});

test("뒤로 가기는 열린 화면을 닫고 첫 페이지로 돌아간다", () => {
  const { api } = loadPager();
  assert.equal(api.back(), false, "첫 페이지에서는 앱이 뒤로 가기를 처리하지 않는다");
  assert.match(pagerJs, /doc\.querySelector\("dialog\[open\]"\)/);
  assert.match(pagerJs, /if \(index !== 0\) \{ setIndex\(0\); return true; \}/);
  const activity = fs.readFileSync(path.join(ROOT, "app", "src", "main", "java", "kr", "ikahive", "collab", "MainActivity.java"), "utf8");
  assert.ok(activity.includes("window.CollabPager?window.CollabPager.back():false"));
});

test("애니메이션은 부드럽게 넘어가고 감소 효과 설정을 존중한다", () => {
  assert.match(pagerHtml, /transition:transform \.22s cubic-bezier/);
  assert.match(pagerHtml, /@media \(prefers-reduced-motion:reduce\)\{\.pager-track\{transition:none\}\}/);
  assert.match(pagerHtml, /env\(safe-area-inset-bottom/);
});

test("브라우저 사이트는 앱 셸을 끼워 넣지 않는다", () => {
  const html = read("index.html");
  assert.ok(!html.includes("pager.html"), "일반 방문자 화면은 그대로여야 합니다");
  assert.ok(html.includes('class="brand-switch"'), "웹은 두 사이트 전환 버튼을 계속 쓴다");
  assert.ok(html.includes("embed-mode.js"), "앱 모드 판정 스크립트는 함께 배포한다");
});

test("임베드 모드는 페이지마다 사이트를 고정한다", () => {
  const window = {};
  vm.runInContext(read("embed-mode.js"), vm.createContext({ window, URLSearchParams }));
  const resolve = window.CollabEmbed.resolve;
  assert.deepEqual({ ...resolve("", null) }, { site: "ika", group: "ALL", embed: false, locked: false });
  assert.deepEqual({ ...resolve("", "tfu") }, { site: "tfu", group: "USPEER", embed: false, locked: false });
  assert.deepEqual({ ...resolve("?embed=1&site=tfu", "ika") }, { site: "tfu", group: "USPEER", embed: true, locked: true });
  assert.deepEqual({ ...resolve("?embed=1&site=ika", "tfu") }, { site: "ika", group: "ALL", embed: true, locked: true });
  assert.equal(resolve("?embed=1&site=nope", null).site, "ika", "알 수 없는 사이트는 무시한다");
});

test("앱 페이지는 자기 아카이브만 담는다", () => {
  const app = read("app.js");
  assert.ok(app.includes("window.CollabEmbed.resolve(location.search"), "부트 판정을 공용 모듈로 쓴다");
  assert.match(app, /function saveBrand\(\)\{if\(boot\.locked\)return;/, "고정된 페이지는 사이트 선택을 저장하지 않는다");
  assert.match(app, /if\(boot\.locked\)return;/, "사이트 전환 버튼도 잠근다");

  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(read("data.js"), context);
  const data = context.window.ARCHIVE_PREVIEW;
  const groups = site => [...new Set(data[site].map(row => row.group))].sort();
  assert.deepEqual(groups("ika"), ["IVE", "IVE, KiiiKiii", "KiiiKiii", "KiiiKiii, IVE"]);
  assert.deepEqual(groups("tfu"), ["USPEER"]);
  assert.ok(!groups("ika").some(group => group.includes("USPEER")), "IKAHIVE 페이지에 USPEER가 없어야 합니다");
  assert.ok(!groups("tfu").some(group => /IVE|KiiiKiii/.test(group)), "TIME FOR US 페이지에 IVE/KiiiKiii가 없어야 합니다");
});

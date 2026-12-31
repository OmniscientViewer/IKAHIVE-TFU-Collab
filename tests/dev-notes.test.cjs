const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

const STATUSES = new Set(["done", "in_progress", "verifying", "planned", "needs_user"]);

// dev-notes.js is an IIFE with no exports; evaluating it with a stub document
// surfaces the notes object it keeps for the dialog.
function loadNotes() {
  const source = read("dev-notes.js");
  const stub = { readyState: "loading", addEventListener() {}, getElementById: () => null };
  const sandbox = { window: {}, document: stub };
  new Function("window", "document", source)(sandbox.window, sandbox.document);
  return sandbox.window.COLLAB_DEV_NOTES;
}

test("개발자 노트 버튼은 앱 설치 버튼 바로 왼쪽에 같은 상자로 놓인다", () => {
  const html = read("index.html");
  const css = read("style.css");
  const notes = html.indexOf('id="dev-notes-open"');
  const install = html.indexOf('id="install-app"');
  assert.ok(notes > 0, "노트 버튼이 있다");
  assert.ok(install > notes, "노트 버튼은 설치 버튼보다 앞에 있다");
  assert.equal(html.slice(notes, install).includes("</button>"), true, "두 버튼 사이에 다른 요소가 없다");
  assert.match(html, /<button id="dev-notes-open" type="button" class="dev-notes" aria-label="개발자 노트" title="개발자 노트" aria-haspopup="dialog">/);
  assert.match(css, /\.install-app,\.dev-notes\{display:inline-flex[^}]*width:36px;height:36px/, "같은 크기·여백·정렬을 공유한다");
  assert.match(css, /\.install-app svg,\.dev-notes svg\{width:18px;height:18px\}/, "아이콘 크기가 같다");
  assert.match(css, /\.dev-notes\{order:2;width:32px;height:32px;border-radius:8px;margin-left:auto\}/, "모바일에서도 설치 버튼과 같은 순서·크기");
  assert.match(css, /\.install-app\{order:2;width:32px;height:32px;border-radius:8px;margin-left:6px\}/, "모바일에서 두 버튼은 6px 간격으로 붙는다");
});

test("상단 5개 메뉴와 기존 헤더는 그대로 유지된다", () => {
  const html = read("index.html");
  const css = read("style.css");
  assert.match(css, /\.primary-nav\{display:grid;grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/, "5개 메뉴 그리드 유지");
  assert.match(html, /id="search" type="search"/, "검색 유지");
  assert.match(html, /<button id="install-app" type="button" class="install-app" aria-label="앱 설치" title="앱 설치" hidden>/, "설치 버튼 유지");
  assert.doesNotMatch(html, /dev-notes-open[^>]*hidden/, "노트 버튼은 숨기지 않는다");
});

test("개발자 노트 다이얼로그는 접근 가능한 이름과 닫기 수단을 가진다", () => {
  const html = read("index.html");
  assert.match(html, /<dialog id="dev-notes" class="dev-notes-dialog" aria-labelledby="dev-notes-title">/);
  assert.match(html, /<h2 id="dev-notes-title">개발자 노트<\/h2>/);
  assert.match(html, /<button type="submit" class="dev-notes-close" aria-label="개발자 노트 닫기">×<\/button>/);
  assert.match(html, /<div class="dev-notes-body"><\/div>/);
  const script = read("dev-notes.js");
  assert.match(script, /dialog\.showModal\(\)/, "모달로 연다");
  assert.match(script, /if \(event\.target === dialog\) dialog\.close\(\)/, "배경 클릭으로 닫는다");
});

test("업데이트 이력은 실제 병합 기록을 버전·날짜와 함께 담는다", () => {
  const notes = loadNotes();
  assert.ok(notes, "데이터를 노출한다");
  assert.match(notes.version, /^\d+\.\d+\.\d+$/);
  assert.match(notes.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(notes.releases.length >= 5, "릴리스 이력이 남아 있다");
  for (const release of notes.releases) {
    assert.match(release.version, /^\d+\.\d+\.\d+$/);
    assert.match(release.date, /^\d{4}\.\d{2}\.\d{2}$/);
    assert.ok(release.title.trim(), "제목이 있다");
    assert.ok(release.items.length > 0, `${release.version} 항목이 비어 있다`);
    for (const item of release.items) {
      assert.ok(item.label.trim() && item.text.trim(), "항목은 이름과 설명을 함께 쓴다");
      assert.ok(item.text.trim().endsWith("."), `문장이 끝나지 않았다: ${item.text}`);
    }
  }
  const versions = notes.releases.map(release => release.version);
  assert.equal(new Set(versions).size, versions.length, "같은 버전을 두 번 적지 않는다");
  assert.deepEqual(versions, [...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })), "최신 버전이 먼저 온다");
});

test("향후 해결 과제는 정해진 상태와 이유를 함께 적는다", () => {
  const notes = loadNotes();
  assert.ok(Array.isArray(notes.roadmap) && notes.roadmap.length > 0);
  const seen = new Set();
  for (const task of notes.roadmap) {
    assert.ok(task.title.trim(), "과제 이름이 있다");
    assert.ok(STATUSES.has(task.status), `알 수 없는 상태: ${task.status}`);
    assert.ok(task.items.length > 0, `${task.title}에 설명이 없다`);
    for (const item of task.items) assert.ok(item.trim().endsWith("."), `문장이 끝나지 않았다: ${item}`);
    seen.add(task.status);
  }
  assert.ok(seen.has("done") && seen.has("verifying") && seen.has("planned"), "완료·검증 중·예정을 구분해 보여 준다");
});

test("노트 자산은 오프라인 캐시에 포함되고 버전이 페이지와 같다", () => {
  const html = read("index.html");
  const sw = read("sw.js");
  const version = html.match(/dev-notes\.js\?v=(pwa\d+)/);
  assert.ok(version, "페이지가 노트 스크립트를 불러온다");
  assert.ok(sw.includes(`./dev-notes.js?v=${version[1]}`), "서비스 워커가 같은 버전을 미리 받는다");
  const style = html.match(/style\.css\?v=(pwa\d+)/)[1];
  assert.ok(sw.includes(`style.css?v=${style}`), "스타일 버전도 일치한다");
});

test("노트는 원본 분류를 다시 만들지 않고 수집기를 두지 않는다", () => {
  const script = read("dev-notes.js");
  assert.doesNotMatch(script, /fetch\(/, "콜라보는 원본만 읽고 직접 수집하지 않는다");
  assert.doesNotMatch(script, /ytimg|youtube\.com|googleapis/, "외부 API를 부르지 않는다");
  assert.doesNotMatch(script, /innerHTML/, "데이터는 텍스트 노드로만 넣는다");
});

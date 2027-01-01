const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

global.window = global.window || {};
require(path.join(PUBLIC, "metadata.js"));
const meta = global.window.ArchiveMeta;

test("제목에 붙은 해시태그는 잘라내고 칩으로 넘긴다", () => {
  const split = meta.splitTitleHashtags("#IVE #아이브 IVE - Rebel Heart 무대 #Shorts");
  assert.strictEqual(split.title, "IVE - Rebel Heart 무대");
  assert.deepStrictEqual(split.tags, ["#IVE", "#아이브", "#Shorts"]);
  const plain = meta.splitTitleHashtags("[IVE ON] PUBG UNITED 2026 BEHIND");
  assert.strictEqual(plain.title, "[IVE ON] PUBG UNITED 2026 BEHIND");
  assert.deepStrictEqual(plain.tags, []);
});

test("키워드 칩은 그룹·멤버·채널·시리즈 순서로 중복 없이 만들어진다", () => {
  const tags = meta.playerTags({
    group: "IVE",
    members: ["가을", "안유진"],
    channel: "IVE",
    title: "[IVE ON] PUBG UNITED 2026 BEHIND"
  });
  assert.deepStrictEqual(tags.map(tag => [tag.kind, tag.label]), [
    ["group", "IVE"],
    ["member", "가을"],
    ["member", "안유진"],
    ["series", "IVE ON"]
  ]);
  const uspeer = meta.playerTags({ group: "USPEER", members: [], channel: "USPEER OFFICIAL", title: "사랑타령" });
  assert.deepStrictEqual(uspeer.map(tag => [tag.kind, tag.label]), [["channel", "USPEER OFFICIAL"]]);
});

test("시리즈 표기는 제목에서만 읽고 사전에 있는 것만 쓴다", () => {
  assert.deepStrictEqual(meta.playerTags({ group: "KiiiKiii", members: [], title: "WhyKiiiKiii EP.3" }).map(t => t.label), ["KiiiKiii", "WhyKiiiKiii"]);
  assert.deepStrictEqual(meta.playerTags({ group: "IVE", members: [], title: "임의 시리즈명" }).map(t => t.label), ["IVE"]);
});

test("해시태그는 저장된 값과 본문에 있는 것만, 중복 없이 보여준다", () => {
  const tags = meta.originalHashtags({
    title: "무대 #Shorts #IVE",
    keywords: ["#IVE", "#아이브", "#2026"],
    desc: "본문 #아이브 #DIVE"
  });
  assert.deepStrictEqual(tags, ["#IVE", "#아이브", "#Shorts", "#DIVE"]);
});

test("설명은 표시 단계에서만 홍보·SNS 줄을 걷어낸다", () => {
  const text = meta.simplifiedDescription([
    "구독과 좋아요 부탁드립니다",
    "IVE X : https://twitter.com/IVEstarship",
    "본문 내용입니다",
    "본문 내용입니다",
    "#IVE #아이브"
  ].join("\n"));
  assert.strictEqual(text, "본문 내용입니다\n#IVE #아이브");
  assert.strictEqual(meta.description({ desc: "저장된 설명" }), "저장된 설명");
});

test("공개 시각은 저장된 published_at을 그대로 쓴다", () => {
  assert.deepStrictEqual(meta.stamp({ published_at: "2026-12-30T11:02:23Z" }), { date: "2026.12.30", time: "11:02" });
  assert.deepStrictEqual(meta.stamp({ date: "2026-12-25" }), { date: "2026.12.25", time: "" });
});

test("멤버 상징색은 원본 아카이브 값을 유지한다", () => {
  assert.strictEqual(meta.signatureColor("가을"), "#3B82F6");
  assert.strictEqual(meta.signatureColor("로아"), "#FACC15");
  assert.strictEqual(meta.signatureColor("없는이름"), "#A1A1AA");
});

test("재생 화면 마크업은 제목·일시·키워드·해시태그·더보기를 갖는다", () => {
  const html = read("index.html");
  for (const id of ["watch-channel", "watch-date", "watch-length", "watch-tags", "watch-details", "watch-desc", "watch-desc-full", "watch-hash", "watch-more"]) {
    assert.ok(html.includes(`id="${id}"`), `${id} 유지`);
  }
});

test("본편 화면은 1.0.4 치수(전체 폭 16:9·48dp 헤더·16px 제목)를 따른다", () => {
  const css = read("style.css");
  assert.match(css, /\.watch-dialog\{position:fixed;inset:0;[^}]*width:100%[^}]*height:100%/);
  assert.match(css, /\.watch-head\{[^}]*height:48px[^}]*min-height:48px/);
  assert.match(css, /\.watch-stage \.ytwrap\{[^}]*width:100%[^}]*border-radius:0[^}]*aspect-ratio:16\/9/);
  assert.match(css, /\.watch-info\{[^}]*padding:16px/);
  assert.match(css, /\.watch-title\{font-size:16px;font-weight:600/);
  assert.match(css, /\.watch-keyword\{[^}]*height:28px[^}]*border-radius:7px[^}]*font-size:12px/);
  assert.match(css, /\.watch-description-card\{[^}]*border-radius:12px;background:#1b1e2b/);
  assert.match(css, /\.description-preview\{[^}]*webkit-line-clamp:4/);
  assert.match(css, /\.description-preview,\.video-description,\.description-full\{[^}]*line-height:1\.6/);
});

test("Shorts는 9:16 세로 무대를 쓰고 10초 바를 숨긴다", () => {
  const css = read("style.css");
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-stage \.ytwrap\{[^}]*max-height:var\(--short-max-h\)[^}]*aspect-ratio:9\/16/);
  assert.match(css, /\.watch-dialog\.is-shorts \.seek-bar\{display:none\}/);
  assert.match(css, /\.watch-dialog\.is-shorts \.watch-title\{font-size:16px\}/);
});

test("데이터 스냅샷은 설명·키워드·시리즈 필드를 갖는다", () => {
  const data = read("data.js");
  assert.match(data, /"desc":"/);
  assert.match(data, /"keywords":\[/);
  assert.doesNotMatch(data, /"description":/, "표시용 desc로만 저장한다");
  const source = read("sync.js");
  assert.match(source, /const SYNC_MUTABLE = \[[^\]]*"keywords", "desc", "era"\]/);
  assert.match(source, /keywords: syncHashtags\(item\)/);
  assert.match(source, /desc: syncDesc\(item\)/);
});

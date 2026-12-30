"use strict";
// 공식 콘텐츠와 팬 콘텐츠가 서로의 탭에 섞이지 않는지 배포용 data.js로 확인한다.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "../web/public/data.js"), "utf8");
global.window = {};
eval(source);
const data = global.window.ARCHIVE_PREVIEW;

const OFFICIAL_TABS = new Set(["contents", "shorts", "live", "notice"]);

test("IKAHIVE 팬 행은 Fan 탭에만 있고 공식 탭에는 없다", () => {
  const rows = data.ika;
  assert.ok(rows.length > 0);
  const fan = rows.filter(row => row.source_kind === "fan");
  assert.ok(fan.length > 0, "팬 행이 있어야 검증이 의미 있다");
  assert.deepStrictEqual(fan.filter(row => row.tab !== "fan"), []);
  const leaked = rows.filter(row => OFFICIAL_TABS.has(row.tab) && row.source_kind === "fan");
  assert.deepStrictEqual(leaked, []);
  const wrong = rows.filter(row => row.tab === "fan" && row.source_kind !== "fan");
  assert.deepStrictEqual(wrong, []);
});

test("TIME FOR US 팬 탭에는 공식 채널 행이 없다", () => {
  const rows = data.tfu;
  assert.ok(rows.length > 0);
  const fan = rows.filter(row => row.tab === "fan");
  assert.ok(fan.length > 0, "팬 행이 있어야 검증이 의미 있다");
  assert.deepStrictEqual(fan.filter(row => row.source_kind === "official"), []);
  assert.deepStrictEqual(rows.filter(row => OFFICIAL_TABS.has(row.tab) && row.source_kind === "fan"), []);
});

test("콜라보 데이터는 중복 없이 원본 합계와 같다", () => {
  const ika = data.ika;
  const tfu = data.tfu;
  assert.strictEqual(new Set(ika.map(row => row.id)).size, ika.length);
  assert.strictEqual(new Set(tfu.map(row => row.id)).size, tfu.length);
  assert.strictEqual(data.meta.ika.catalogTotal, ika.length);
  assert.strictEqual(data.meta.tfu.catalogTotal, tfu.length);
  assert.strictEqual(data.meta.ika.catalogTotal + data.meta.tfu.catalogTotal, ika.length + tfu.length);
});

test("팬 탭도 그룹·멤버·연도·검색 필터에 쓰는 필드를 갖는다", () => {
  for (const row of data.ika.filter(item => item.tab === "fan")) {
    assert.strictEqual(typeof row.group, "string");
    assert.ok(Array.isArray(row.members));
    assert.strictEqual(typeof row.date, "string");
    assert.strictEqual(typeof row.title, "string");
  }
});

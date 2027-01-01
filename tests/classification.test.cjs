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
const IKA_FAN_KINDS = new Set(["fan"]);
const TFU_OFFICIAL_KINDS = new Set([
  "artist_official", "production_official", "event_official",
  "collaboration_official", "media_official", "platform_official", "official"
]);

test("IKAHIVE 팬 행은 Fan 탭에만 있고 공식 탭에는 없다", () => {
  const rows = data.ika;
  assert.ok(rows.length > 0);
  const fan = rows.filter(row => row.source_kind === "fan");
  assert.ok(fan.length > 0, "팬 행이 있어야 검증이 의미 있다");
  assert.deepStrictEqual(fan.filter(row => row.tab !== "fan"), []);
  const leaked = rows.filter(row => OFFICIAL_TABS.has(row.tab) && IKA_FAN_KINDS.has(row.source_kind));
  assert.deepStrictEqual(leaked, []);
  const wrong = rows.filter(row => row.tab === "fan" && !IKA_FAN_KINDS.has(row.source_kind));
  assert.deepStrictEqual(wrong, []);
});

test("TIME FOR US 팬 탭에는 공식 채널 행이 없다", () => {
  const rows = data.tfu;
  assert.ok(rows.length > 0);
  const fan = rows.filter(row => row.tab === "fan");
  assert.ok(fan.length > 0, "팬 행이 있어야 검증이 의미 있다");
  assert.deepStrictEqual(fan.filter(row => TFU_OFFICIAL_KINDS.has(row.source_kind)), []);
  assert.deepStrictEqual(rows.filter(row => OFFICIAL_TABS.has(row.tab) && ["fan", "fan_external"].includes(row.source_kind)), []);
});

test("공식 탭에는 팬 레인 ID가 없고 Fan 탭에는 공식 ID가 없다", () => {
  for (const key of ["ika", "tfu"]) {
    const fanIds = new Set(data[key].filter(row => row.tab === "fan").map(row => row.id));
    const leaked = data[key].filter(row => OFFICIAL_TABS.has(row.tab) && fanIds.has(row.id));
    assert.deepStrictEqual(leaked, [], `${key} official tab fan id leak`);
    const officialIds = new Set(data[key].filter(row => !OFFICIAL_TABS.has(row.tab) && row.tab !== "fan").map(row => row.id));
    assert.deepStrictEqual(data[key].filter(row => row.tab === "fan" && officialIds.has(row.id)), [], `${key} fan tab official id leak`);
    const duplicates = data[key].length - new Set(data[key].map(row => row.id)).size;
    assert.equal(duplicates, 0, `${key} duplicate ids`);
  }
});

test("공식 MV 통계와 수상 기록에는 팬 메이드 MV가 없다", () => {
  for (const key of ["ika", "tfu"]) {
    const fanIds = new Set(data[key].filter(row => row.tab === "fan").map(row => row.id));
    const statsIds = new Set(data.stats[key].map(row => row.id));
    const fanMvIds = new Set(data[key].filter(row => row.tab === "fan" && /\bMV\b|M\/V|music\s*video|뮤직비디오|가사/i.test(`${row.title} ${row.bucket}`)).map(row => row.id));
    assert.ok(fanMvIds.size > 0, `${key} fan MV sample`);
    for (const id of fanMvIds) assert.equal(statsIds.has(id), false, `${key} fan MV ${id} in stats`);
    assert.equal([...statsIds].filter(id => fanIds.has(id)).length, 0);
    assert.equal(data.awards[key].filter(row => row.video_id && fanIds.has(row.video_id)).length, 0);
    for (const stat of data.stats[key]) {
      const row = data[key].find(item => item.id === stat.id);
      assert.ok(row, `${key} stats row ${stat.id} has a catalog row`);
      assert.ok(row.source_kind !== "fan" && row.source_kind !== "fan_external", `${key} stats fan source ${stat.id}`);
    }
  }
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

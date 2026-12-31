"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { projectIka, projectTfu, mergeRows, syncValid, validateRows, deriveTab, applyExclusions, syncApply, SYNC_HEARTBEAT, SYNC_THROTTLE, GROUPS } = require("../web/public/sync.js");

const ikaSnapshot = {
  excluded: ["EXCLUDEDID1"],
  files: {
    contents: [
      { video_id: "VIDCONTENT1", title: "stage", date: "2026-12-30", group: "IVE", members: ["안유진"], bucket: "Stage", channel: "KBS", duration: 120, shorts: false, thumbnail_url: "https://i.ytimg.com/vi/VIDCONTENT1/hqdefault.jpg" },
      { video_id: "VIDSHORT001", title: "short", date: "2026-12-30", group: "KiiiKiii", members: [], bucket: "Stage", channel: "KBS", duration: 20, shorts: true },
      { video_id: "EXCLUDEDID1", title: "removed upstream", date: "2026-12-01", group: "IVE", members: [] },
      { video_id: "VIDPOST0001", title: "community post", date: "2026-12-20", group: "IVE", members: [], thumbnail_url: "https://yt3.ggpht.com/abc=s2250" }
    ],
    videos: [{ video_id: "VIDLIVE0001", title: "live", date: "2026-12-29", group: "IVE", members: [], channel: "IVE" }],
    youtube_lives: [{ video_id: "VIDLIVE0002", title: "live2", date: "2026-12-28", group: "IVE", members: [] }]
  }
};

const tfuSnapshot = {
  catalog: [
    { id: "TFUCONTENT1", title: "mv", archive_kind: "contents", bucket: "MV", category: "Music Video", channel: "USPEER OFFICIAL", date: "2026-12-30", members: ["소이"], duration: 200, thumbnail: "https://i.ytimg.com/vi/TFUCONTENT1/hqdefault.jpg" },
    { id: "TFUSHORT001", title: "short", archive_kind: "shorts", bucket: "Original Contents", category: "USPEER OFFICIAL", date: "2026-12-30", members: [], shorts: true },
    { id: "TFULIVE0001", title: "live", archive_kind: "youtube_live", bucket: "Original Contents", date: "2026-12-27", members: [] },
    { title: "no id" }
  ]
};

test("projectIka는 원본 분류를 보존하고 제외 목록을 적용한다", () => {
  const rows = projectIka(ikaSnapshot);
  assert.deepStrictEqual(rows.map(row => row.id), ["VIDCONTENT1", "VIDSHORT001", "VIDPOST0001", "VIDLIVE0001", "VIDLIVE0002"]);
  const [content, short, post, video, live] = rows;
  assert.strictEqual(content.tab, "contents");
  assert.strictEqual(short.tab, "shorts");
  assert.strictEqual(video.tab, "live");
  assert.strictEqual(live.tab, "live");
  assert.strictEqual(content.bucket, "Stage");
  assert.deepStrictEqual(content.members, ["안유진"]);
  assert.strictEqual(content.thumbnail, "", "YouTube 썸네일 주소는 화질 사다리가 계산하므로 저장하지 않는다");
  assert.strictEqual(short.thumbnail, "");
  assert.strictEqual(post.thumbnail, "https://yt3.ggpht.com/abc=s2250", "외부 원본 썸네일은 그대로 보존한다");
});

test("projectTfu는 archive_kind를 탭으로 옮기고 잘못된 행을 버린다", () => {
  const rows = projectTfu(tfuSnapshot);
  assert.deepStrictEqual(rows.map(row => row.id), ["TFUCONTENT1", "TFUSHORT001", "TFULIVE0001"]);
  assert.deepStrictEqual(rows.map(row => row.tab), ["contents", "shorts", "live"]);
  assert.strictEqual(rows[0].category, "Music Video");
  assert.strictEqual(rows[1].shorts, true);
});

test("mergeRows는 신규 추가·메타데이터 갱신과 함께 원본 탭을 계승한다", () => {
  const base = [{ id: "A", title: "old", tab: "fan", bucket: "Performance", members: ["소이"], date: "2026-12-01" }];
  const incoming = [
    { id: "A", title: "new title", tab: "contents", bucket: "Stage", members: [], date: "2026-12-02" },
    { id: "B", title: "fresh", tab: "contents", bucket: "Stage", members: ["로아"], date: "2026-12-30" }
  ];
  const result = mergeRows(base, incoming);
  assert.strictEqual(result.rows.length, 2);
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.updated, 1);
  const a = result.rows.find(row => row.id === "A");
  assert.strictEqual(a.title, "new title");
  assert.strictEqual(a.date, "2026-12-02");
  assert.strictEqual(a.tab, "contents", "탭은 원본 분류를 따른다");
  assert.strictEqual(a.bucket, "Performance", "버킷은 직전 상태 없이는 덮어쓰지 않는다");
  assert.deepStrictEqual(a.members, ["소이"]);
});

test("mergeRows는 중복을 만들지 않는다", () => {
  const base = [{ id: "A", title: "t" }];
  const result = mergeRows(mergeRows(base, [{ id: "A", title: "t2" }]).rows, [{ id: "A", title: "t3" }]);
  assert.strictEqual(result.rows.length, 1);
  assert.strictEqual(result.rows[0].title, "t3");
});

test("syncValid는 빈 응답과 축소된 응답을 거부한다", () => {
  assert.strictEqual(syncValid([], 100), false);
  assert.strictEqual(syncValid(null, 100), false);
  assert.strictEqual(syncValid([{ title: "no id" }], 1), false);
  assert.strictEqual(syncValid(Array.from({ length: 50 }, (_, i) => ({ id: "ID" + i })), 100), false);
  assert.strictEqual(syncValid(Array.from({ length: 95 }, (_, i) => ({ id: "ID" + i })), 100), true);
});

test("deriveTab은 bucket을 콜라보 탭으로 변환한다", () => {
  assert.strictEqual(deriveTab("ika", "Stage", false), "contents");
  assert.strictEqual(deriveTab("ika", "Original Contents", true), "shorts");
  assert.strictEqual(deriveTab("ika", "Fancam", false), "fan");
  assert.strictEqual(deriveTab("ika", "Other", true), "shorts");
  assert.strictEqual(deriveTab("ika", "Solo", false), "live");
  assert.strictEqual(deriveTab("ika", "Notice", false), "notice");
  assert.strictEqual(deriveTab("ika", "Unknown", false), null);
  assert.strictEqual(deriveTab("tfu", "Variety", false, { archive_kind: "youtube_live" }), "live");
  assert.strictEqual(deriveTab("tfu", "Other", true, { archive_kind: "shorts", relevance_policy: "fan-composite-evidence" }), "fan");
  assert.strictEqual(deriveTab("tfu", "Stage", false, { archive_kind: "contents", source_class: "fan_external" }), "fan");
  assert.strictEqual(deriveTab("tfu", "Stage", false, { archive_kind: "contents", source_class: "artist_official" }), "contents");
  assert.strictEqual(deriveTab("tfu", "Stage", true, { archive_kind: "shorts", source_class: "media_official" }), "shorts");
  assert.strictEqual(deriveTab("tfu", "Stage", false, { archive_kind: "youtube_live", source_class: "fan_external" }), "fan");
});

test("validateRows는 중복 ID를 제거하고 비정상 급증을 보류한다", () => {
  const rows = [{ id: "A" }, { id: "A" }, { id: "B" }, { title: "no id" }];
  const result = validateRows(rows, 0);
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.rows.map(row => row.id), ["A", "B"]);
  assert.strictEqual(result.duplicates, 1);
  assert.strictEqual(result.badId, 1);
  assert.strictEqual(validateRows(Array.from({ length: 170 }, (_, i) => ({ id: "ID" + i })), 100).reason, "growth");
  assert.strictEqual(validateRows([], 100).reason, "empty");
});

test("applyExclusions는 명시적으로 제외된 ID만 제거한다", () => {
  const rows = [{ id: "A" }, { id: "B" }, { id: "C" }];
  const result = applyExclusions(rows, new Set(["B"]));
  assert.deepStrictEqual(result.rows.map(row => row.id), ["A", "C"]);
  assert.strictEqual(result.removed, 1);
  assert.deepStrictEqual(applyExclusions(rows, new Set()).rows.map(row => row.id), ["A", "B", "C"]);
  assert.deepStrictEqual(applyExclusions(rows, null).rows.map(row => row.id), ["A", "B", "C"]);
});

test("분류는 원본 탭을 계승하고 세부 분류는 직전 상태와 달라진 경우에만 반영한다", () => {
  const base = [{ id: "A", title: "t", tab: "contents", bucket: "Stage", group: "IVE", members: ["안유진"], category: "Stage" }];
  const baseline = [{ id: "A", tab: "contents", bucket: "Stage", group: "IVE", members: ["안유진"], category: "Stage" }];
  const incoming = [{ id: "A", title: "t", tab: "fan", bucket: "Fancam", group: "IVE", members: ["안유진"], category: "Fancam" }];
  // 원본이 팬으로 분류하면 탭은 원본을 따른다(버킷·카테고리는 직전 상태 기준).
  const first = mergeRows(base, incoming, { brand: "ika" });
  assert.strictEqual(first.reclassified, 1);
  assert.strictEqual(first.rows[0].tab, "fan");
  assert.strictEqual(first.rows[0].bucket, "Stage");
  // 원본 변경 감지 시 세부 분류도 반영
  const prev = new Map(baseline.map(row => [row.id, row]));
  const second = mergeRows(first.rows, incoming, { brand: "ika", previousById: prev });
  assert.strictEqual(second.rows[0].bucket, "Fancam");
  assert.strictEqual(second.rows[0].category, "Fancam");
  assert.strictEqual(second.rows[0].tab, "fan");
  // 같은 입력을 다시 적용해도 결과가 같다(멱등)
  const again = mergeRows(second.rows, incoming, { brand: "ika", previousById: new Map(incoming.map(row => [row.id, row])) });
  assert.strictEqual(again.reclassified, 0);
  assert.strictEqual(again.rows[0].tab, "fan");
});

test("알 수 없는 분류값과 다른 그룹 값은 반영하지 않는다", () => {
  const base = [{ id: "A", tab: "contents", bucket: "Stage", group: "IVE", members: ["안유진"] }];
  const prev = new Map([{ id: "A", bucket: "Stage", group: "IVE", members: ["안유진"] }].map(row => [row.id, row]));
  const incoming = [{ id: "A", bucket: "Bogus", group: "OTHER", members: ["외부인"] }];
  const result = mergeRows(base, incoming, { brand: "ika", previousById: prev });
  assert.strictEqual(result.reclassified, 0);
  assert.strictEqual(result.rows[0].bucket, "Stage");
  assert.strictEqual(result.rows[0].group, "IVE");
  assert.deepStrictEqual(result.rows[0].members, ["안유진"]);
});

test("분류가 한 번에 과도하게 바뀌면 반영을 보류한다", () => {
  const size = 40;
  const base = Array.from({ length: size }, (_, i) => ({ id: "ID" + i, tab: "contents", bucket: "Stage" }));
  const prev = new Map(base.map(row => [row.id, { id: row.id, bucket: "Stage" }]));
  const incoming = Array.from({ length: size }, (_, i) => ({ id: "ID" + i, bucket: "Fancam" }));
  const result = mergeRows(base, incoming, { brand: "ika", previousById: prev });
  assert.strictEqual(result.classifySkipped, true);
  assert.strictEqual(result.reclassified, 0);
  assert.strictEqual(result.rows[0].bucket, "Stage");
});

test("mergeRows는 그룹 화이트리스트를 유지한다", () => {
  assert.strictEqual(GROUPS.ika.has("IVE"), true);
  assert.strictEqual(GROUPS.tfu.has("USPEER"), true);
  const base = [{ id: "A", tab: "contents", group: "IVE" }];
  const prev = new Map([{ id: "A", group: "IVE" }].map(row => [row.id, row]));
  const result = mergeRows(base, [{ id: "A", group: "KiiiKiii" }], { brand: "ika", previousById: prev });
  assert.strictEqual(result.rows[0].group, "KiiiKiii");
  const fresh = [{ id: "A", tab: "contents", group: "IVE" }];
  assert.strictEqual(mergeRows(fresh, [{ id: "A", group: "NOPE" }], { brand: "ika", previousById: prev }).rows[0].group, "IVE");
});

test("검증된 대량 복구는 성장 제한을 넘으면 병합으로 받아들인다", () => {
  const rows = Array.from({ length: 500 }, (_, i) => ({ id: "ID" + i }));
  assert.strictEqual(validateRows(rows, 100).reason, "growth");
  const grown = validateRows(rows, 100, { allowGrowth: true });
  assert.strictEqual(grown.ok, true);
  assert.strictEqual(grown.grown, true);
  assert.strictEqual(validateRows(Array.from({ length: 700 }, (_, i) => ({ id: "X" + i })), 100, { allowGrowth: true }).reason, "growth");
  assert.strictEqual(validateRows([...rows, { title: "no id" }], 100, { allowGrowth: true }).reason, "growth");
});

test("성장 허용 병합도 기존 기록을 지우지 않고 신규만 더한다", () => {
  const data = { ika: [{ id: "OLD", title: "stale" }], meta: {} };
  global.window = { ARCHIVE_PREVIEW: data };
  const merged = syncApply("ika", [{ id: "A" }, { id: "B" }], null, new Set(), null);
  assert.deepStrictEqual(data.ika.map(row => row.id).sort(), ["A", "B", "OLD"]);
  assert.strictEqual(merged.added, 2);
  assert.strictEqual(merged.updated, 0);
});

test("deriveTab은 원본 팬 레인을 공식 탭보다 먼저 적용한다", () => {
  assert.strictEqual(deriveTab("ika", "Stage", false, { source_kind: "fan" }), "fan");
  assert.strictEqual(deriveTab("ika", "Variety", false, { source_kind: "fan" }), "fan");
  assert.strictEqual(deriveTab("ika", "Original Contents", true, { source_kind: "fan" }), "fan");
  assert.strictEqual(deriveTab("ika", "Stage", false, { source_kind: "external" }), "contents");
  assert.strictEqual(deriveTab("ika", "Stage", false, { source_kind: "official" }), "contents");
});

test("projectIka는 팬 행을 버킷과 무관하게 Fan으로 보낸다", () => {
  const snapshot = {
    files: {
      contents: [
        { video_id: "FANSTAGE01", title: "fan fancam", date: "2026-12-30", group: "IVE", members: [], bucket: "Stage", shorts: false, source_kind: "fan" },
        { video_id: "FANSHORT01", title: "fan short", date: "2026-12-30", group: "IVE", members: [], bucket: "Variety", shorts: true, source_kind: "fan" },
        { video_id: "OFFSTAGE01", title: "official stage", date: "2026-12-30", group: "IVE", members: [], bucket: "Stage", shorts: false, source_kind: "official" }
      ]
    }
  };
  const rows = projectIka(snapshot);
  assert.deepStrictEqual(rows.map(row => row.tab), ["fan", "fan", "contents"]);
});

test("팬 일괄 교정은 20% 가드를 넘어도 적용하고 다른 탭 대량 변경은 보류한다", () => {
  const base = Array.from({ length: 100 }, (_, i) => ({ id: "F" + i, tab: "contents", bucket: "Stage" }));
  const fanIncoming = base.map(row => ({ id: row.id, tab: "fan", bucket: "Stage", source_kind: "fan" }));
  const fanResult = mergeRows(base, fanIncoming, { brand: "ika" });
  assert.strictEqual(fanResult.classifySkipped, false);
  assert.strictEqual(fanResult.rows.every(row => row.tab === "fan"), true);

  const otherBase = Array.from({ length: 100 }, (_, i) => ({ id: "O" + i, tab: "contents", bucket: "Stage" }));
  const otherIncoming = otherBase.map(row => ({ id: row.id, tab: "shorts", bucket: "Stage", source_kind: "official" }));
  const otherResult = mergeRows(otherBase, otherIncoming, { brand: "ika" });
  assert.strictEqual(otherResult.classifySkipped, true);
  assert.strictEqual(otherResult.rows.every(row => row.tab === "contents"), true);
});

test("장시간 열린 탭도 60초 목표 안에서 버전을 확인한다", () => {
  assert.ok(SYNC_HEARTBEAT <= 60 * 1000);
  assert.ok(SYNC_THROTTLE <= 60 * 1000);
});

test("data.js 캐시 토큰은 페이지와 서비스 워커가 일치한다", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "../web/public/index.html"), "utf8");
  const sw = fs.readFileSync(path.join(__dirname, "../web/public/sw.js"), "utf8");
  const tokens = text => [...text.matchAll(/data\.js\?v=([A-Za-z0-9]+)/g)].map(match => match[1]);
  const page = tokens(html);
  const worker = tokens(sw);
  assert.ok(page.length >= 1);
  assert.ok(worker.length >= 1);
  assert.strictEqual(new Set([...page, ...worker]).size, 1);
});


test("푸터는 스냅샷 날짜와 자동 갱신 확인 시각을 데이터에서 읽는다", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const html = fs.readFileSync(path.join(__dirname, "../web/public/index.html"), "utf8");
  assert.match(html, /id="footer-status"/);
  assert.ok(!/Last updated 20\d\d\./.test(html), "the footer must not hardcode a date");
  const app = fs.readFileSync(path.join(__dirname, "../web/public/app.js"), "utf8");
  const source = app.match(/function footerStatus\(\)\{[\s\S]*?\n\}/)[0];
  const run = (meta, site) =>
    new Function("window", "state", `${source};return footerStatus();`)(
      { ARCHIVE_PREVIEW: { meta } },
      { site }
    );
  assert.strictEqual(run({ snapshot: "2026-12-31" }, "ika"), "저장소 스냅샷 2026.12.31 · 자동 갱신 대기");
  assert.match(
    run({ snapshot: "2026-12-31", ika: { syncedAt: "2026-12-31T03:04:05.000Z" } }, "ika"),
    /^저장소 스냅샷 2026\.12\.31 · 자동 갱신 \d{2}:\d{2} 확인$/
  );
});

test("버전이 그대로여도 확인 시각을 남긴다", () => {
  global.window = { ARCHIVE_PREVIEW: { meta: { ika: {} } }, dispatchEvent: event => captured.push(event.detail) };
  global.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } };
  const captured = [];
  const { syncStampCurrent } = require("../web/public/sync.js");
  syncStampCurrent("ika", "v1");
  const meta = global.window.ARCHIVE_PREVIEW.meta.ika;
  assert.equal(meta.syncedVersion, "v1");
  assert.ok(!Number.isNaN(Date.parse(meta.syncedAt)));
  assert.deepEqual(captured, [{ brand: "ika", version: "v1", status: "current" }]);
  delete global.window;
  delete global.CustomEvent;
});

test("병합까지 끝난 실행도 확인 시각을 남긴다", () => {
  const source = fs.readFileSync(path.join(__dirname, "../web/public/sync.js"), "utf8");
  const body = source.match(/const result = syncApply\(brand[\s\S]*?status: "synced"/)[0];
  assert.match(body, /syncedAt: new Date\(\)\.toISOString\(\)/);
  assert.match(body, /dispatchEvent\(new CustomEvent\("collab:sync"/);
});

"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { projectIka, projectTfu, mergeRows, syncValid } = require("../web/public/sync.js");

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

test("mergeRows는 신규 추가·메타데이터 갱신만 하고 분류는 덮어쓰지 않는다", () => {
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
  assert.strictEqual(a.tab, "fan");
  assert.strictEqual(a.bucket, "Performance");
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

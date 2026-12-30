const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = name => fs.readFileSync(path.join(PUBLIC, name), "utf8");

test("USPEER 대표 카드는 사랑타령 로고를 정적 자산으로 사용한다", () => {
  const app = read("app.js");
  assert.match(app, /img\("sarang-banner-720","USPEER 사랑타령 로고"/);
  assert.match(app, /logo\.width=720;logo\.height=240/);
  assert.doesNotMatch(app, /img\("uspeer-group"/);
});

test("사랑타령 배너는 확대 팝업·확대 버튼 없이 정적으로만 표시된다", () => {
  const app = read("app.js");
  const css = read("style.css");
  const card = app.slice(app.indexOf('const card=el("div","hero-group logo-card")'), app.indexOf("h.append(intro,visual)"));
  assert.doesNotMatch(card, /hero-select/, "배너에는 클릭·확대 버튼이 없다");
  assert.doesNotMatch(card, /openPhoto/, "배너는 확대 모달을 열지 않는다");
  assert.doesNotMatch(app, /openPhoto\(/, "확대 헬퍼는 배너에서 더 이상 쓰이지 않는다");
  assert.doesNotMatch(css, /\.logo-card:hover/, "배너에 hover 확대 효과가 없다");
  assert.doesNotMatch(css, /\.hero\.tfu-hero \.logo-card \.hero-select/);
  assert.match(css, /background:linear-gradient\(110deg,#19394e 0%,#292b40 48%,#75475e 100%\)/, "Youth Blue × Rose 그라데이션 유지");
  assert.match(css, /min-height:189px/, "PC 배너 높이 189px 유지");
});

test("공용 이미지 확대 모달 자체는 삭제되지 않는다", () => {
  const html = read("index.html");
  assert.match(html, /<dialog id="photo-dialog"/);
  assert.match(html, /id="photo-close"/);
});

test("로고 카드 스타일은 TFU 전용이며 원본 비율을 왜곡하지 않는다", () => {
  const css = read("style.css");
  assert.match(css, /\.hero\.tfu-hero \.logo-card \.hero-logo\{[^}]*object-fit:contain/);
  assert.match(css, /\.hero\.tfu-hero \.logo-card \.hero-logo\{[^}]*aspect-ratio:3\/1/);
  assert.match(css, /\.hero\.tfu-hero \.logo-card:after\{display:none\}/);
  assert.doesNotMatch(css, /\.hero-group \.logo-card/);
});

test("로고 자산은 자동 연동 대상이 아니다", () => {
  const sync = read("sync.js");
  assert.doesNotMatch(sync, /sarang-banner/);
  assert.doesNotMatch(sync, /uspeer-group/);
});

test("로고 자산은 오프라인 캐시에 포함되고 버전이 일치한다", () => {
  const sw = read("sw.js");
  const html = read("index.html");
  const version = html.match(/style\.css\?v=(pwa\d+)/)[1];
  assert.ok(sw.includes("./assets/sarang-banner.webp"));
  assert.ok(sw.includes("./assets/sarang-banner-720.webp"));
  assert.ok(sw.includes(`style.css?v=${version}`), "서비스워커 프리캐시 버전이 index.html과 같아야 한다");
});

test("로고 원본 파일은 지정된 해상도를 유지한다", () => {
  const original = fs.readFileSync(path.join(PUBLIC, "assets", "sarang-banner.webp"));
  const cropped = fs.readFileSync(path.join(PUBLIC, "assets", "sarang-banner-720.webp"));
  assert.strictEqual(original.length, 11306);
  assert.strictEqual(cropped.length > 0, true);
  // WebP 헤더의 캔버스 크기(가변 길이)를 직접 읽어 1080x360 / 720x240을 확인한다.
  const dims = buf => {
    let offset = 12;
    while (offset < buf.length) {
      const chunk = buf.toString("ascii", offset, offset + 4);
      if (chunk === "VP8X") return { width: buf.readUIntLE(offset + 12, 3) + 1, height: buf.readUIntLE(offset + 15, 3) + 1 };
      if (chunk === "VP8 ") return { width: buf.readUInt16LE(offset + 14) & 0x3fff, height: buf.readUInt16LE(offset + 16) & 0x3fff };
      offset += 8 + buf.readUInt32LE(offset + 4) + (buf.readUInt32LE(offset + 4) % 2);
    }
    throw new Error("WebP 크기를 찾지 못했습니다");
  };
  assert.deepStrictEqual(dims(original), { width: 1080, height: 360 });
  assert.deepStrictEqual(dims(cropped), { width: 720, height: 240 });
});

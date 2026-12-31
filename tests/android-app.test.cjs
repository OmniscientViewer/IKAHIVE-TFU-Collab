"use strict";
// The APK is built and published by hand, so these checks keep the download page,
// the shipped shell and the signed file from drifting apart.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const PUBLIC = path.join(ROOT, "web", "public");
const read = file => fs.readFileSync(file, "utf8");
const release = JSON.parse(read(path.join(PUBLIC, "app-release.json")));
const qa = JSON.parse(read(path.join(PUBLIC, "downloads", "qa", "app-release-qa.json")));
const apkPath = path.join(PUBLIC, release.url);
const qaPath = path.join(PUBLIC, qa.url.replace(/^\//, ""));

test("릴리스 정보는 실제 APK와 일치한다", () => {
  assert.ok(fs.existsSync(apkPath), `${release.url} 파일이 없습니다`);
  assert.strictEqual(fs.statSync(apkPath).size, release.size_bytes);
  const digest = crypto.createHash("sha256").update(fs.readFileSync(apkPath)).digest("hex");
  assert.strictEqual(digest, release.sha256);
  const sums = read(`${apkPath}.sha256`);
  assert.ok(sums.includes(digest) && sums.includes(path.basename(apkPath)));
});

test("QA 빌드는 현재 빌드 설정과 같고 정식 배포보다 뒤에 있다", () => {
  const gradle = read(path.join(ROOT, "app", "build.gradle"));
  assert.strictEqual(gradle.match(/versionName '([^']+)'/)[1], qa.version);
  assert.strictEqual(Number(gradle.match(/versionCode (\d+)/)[1]), qa.version_code);
  assert.strictEqual(gradle.match(/applicationId '([^']+)'/)[1], qa.package);
  assert.strictEqual(release.package, qa.package, "패키지명은 그대로 유지한다");
  assert.strictEqual(release.cert_sha256, qa.cert_sha256, "서명 키도 그대로 유지한다");
  assert.ok(release.version_code <= qa.version_code, "정식 배포가 QA보다 앞설 수 없다");
  assert.strictEqual(qa.official, false, "실기기 승인 전 QA는 정식 배포가 아니다");
  assert.strictEqual(qa.approved, false);
});

test("QA APK는 게시된 파일과 해시가 같다", () => {
  assert.ok(fs.existsSync(qaPath), `${qa.url} 파일이 없습니다`);
  assert.strictEqual(fs.statSync(qaPath).size, qa.size_bytes);
  const digest = crypto.createHash("sha256").update(fs.readFileSync(qaPath)).digest("hex");
  assert.strictEqual(digest, qa.sha256);
  assert.ok(read(`${qaPath}.sha256`).includes(digest));
});

test("앱은 두 아카이브 셸을 열고 앱 모드를 표시한다", () => {
  const activity = read(path.join(ROOT, "app", "src", "main", "java", "kr", "ikahive", "collab", "MainActivity.java"));
  assert.match(activity, /String HOST = "ikahive-timeforus\.vercel\.app"/);
  assert.match(activity, /String HOME = "https:\/\/" \+ HOST \+ "\/pager\.html\?app=1"/);
  assert.match(activity, /assets\/archive\/pager\.html\?app=1/);
});

test("런처 아이콘은 v3 적응형 아이콘을 쓴다", () => {
  const manifest = read(path.join(ROOT, "app", "src", "main", "AndroidManifest.xml"));
  assert.ok(manifest.includes('android:icon="@mipmap/ic_launcher"'));
  assert.ok(manifest.includes('android:roundIcon="@mipmap/ic_launcher_round"'));
  const adaptive = read(path.join(ROOT, "app", "src", "main", "res", "mipmap-anydpi-v26", "ic_launcher.xml"));
  assert.ok(adaptive.includes("@drawable/ic_launcher_background"));
  assert.ok(adaptive.includes("@mipmap/ic_launcher_foreground"));
  for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    const dir = path.join(ROOT, "app", "src", "main", "res", `mipmap-${density}`);
    assert.ok(fs.existsSync(path.join(dir, "ic_launcher_foreground.png")), `mipmap-${density}`);
  }
});

test("APK에 내장한 셸은 배포본과 같다", () => {
  const archive = path.join(ROOT, "app", "src", "main", "assets", "archive");
  const html = read(path.join(PUBLIC, "index.html"));
  const assets = [...html.matchAll(/(?:src|href)="([A-Za-z0-9._-]+\.(?:js|css))(?:\?v=[A-Za-z0-9]+)?"/g)]
    .map(m => m[1])
    // the offline catalog is re-synced with every APK release, so it lags until the next build
    .filter(asset => asset !== "data.js");
  assert.ok(assets.length >= 10);
  for (const asset of assets) {
    const bundled = path.join(archive, asset);
    assert.ok(fs.existsSync(bundled), `앱에 ${asset}이 없습니다`);
    const same = crypto.createHash("sha256").update(fs.readFileSync(bundled)).digest("hex")
      === crypto.createHash("sha256").update(fs.readFileSync(path.join(PUBLIC, asset))).digest("hex");
    assert.ok(same, `앱에 든 ${asset}이 배포본과 다릅니다. tools/sync-app-assets.cjs를 실행하세요`);
  }
  assert.ok(fs.existsSync(path.join(archive, "data.js")));
  for (const shell of ["pager.html", "pager.js", "embed-mode.js", "index.html"]) {
    assert.ok(fs.existsSync(path.join(archive, shell)), `앱에 ${shell}이 없습니다`);
  }
});

test("APK는 설치 가능한 패키지 구조를 갖는다", () => {
  const entries = execFileSync("python3", ["-c",
    "import sys,zipfile;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", apkPath], { encoding: "utf8" }).split("\n");
  assert.ok(entries.includes("AndroidManifest.xml"));
  assert.ok(entries.some(name => /^classes\d*\.dex$/.test(name)));
  assert.ok(entries.includes("assets/archive/index.html"));
  const qaEntries = execFileSync("python3", ["-c",
    "import sys,zipfile;print('\\n'.join(zipfile.ZipFile(sys.argv[1]).namelist()))", qaPath], { encoding: "utf8" }).split("\n");
  assert.ok(qaEntries.includes("assets/archive/pager.html"), "QA APK에 두 페이지 셸이 들어 있어야 합니다");
  assert.ok(qaEntries.includes("assets/archive/pager.js"));
  const resources = read(path.join(ROOT, "app", "src", "main", "res", "values", "strings.xml"));
  assert.ok(resources.includes("IKAHIVE × TIME FOR US"));
});

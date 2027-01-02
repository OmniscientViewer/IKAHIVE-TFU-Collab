"use strict";
// qa.4 UI polish contracts: system splash, cache-aware skeleton, thumbnail and
// player continuity, restrained motion, and dark system bars.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const gradle = read("app/build.gradle");
const styles = read("app/src/main/res/values/styles.xml");
const manifest = read("app/src/main/AndroidManifest.xml");
const activity = read("app/src/main/java/kr/ikahive/collab/MainActivity.java");
const first = read("web/public/first-paint.js");
const app = read("web/public/app.js");
const player = read("web/public/player.js");
const html = read("web/public/index.html");
const css = read("web/public/style.css");

test("Android SplashScreen API uses the official logo, dark theme, and no forced wait", () => {
  assert.match(gradle, /androidx\.core:core-splashscreen:1\.0\.1/);
  assert.match(styles, /parent="Theme\.SplashScreen"/);
  assert.match(styles, /windowSplashScreenBackground">#11131F/);
  assert.match(styles, /windowSplashScreenAnimatedIcon">@mipmap\/ic_launcher_foreground/);
  assert.match(styles, /postSplashScreenTheme">@style\/AppTheme/);
  assert.match(manifest, /android:theme="@style\/Theme\.App\.Starting"/);
  assert.match(activity, /SplashScreen\.installSplashScreen\(this\);\s*super\.onCreate\(state\)/);
  assert.doesNotMatch(activity, /setKeepOnScreenCondition/, "스플래시를 강제로 붙잡지 않는다");
});

test("cache-aware skeleton keeps the exact card footprint and disappears on render", () => {
  assert.match(first, /const showSkeleton = \(\) =>/);
  assert.match(first, /if \(!saved \|\| !saved\.html \|\| !saved\.html\.grid\) \{/);
  assert.match(first, /className = "video-grid is-skeleton"/);
  assert.match(first, /el\("div", "video-card skeleton-card"\)/);
  assert.match(first, /skeleton-title/);
  assert.match(first, /aria-busy/);
  assert.match(app, /grid\.removeAttribute\("aria-busy"\)/);
  assert.match(css, /\.skeleton-card \.thumb/);
  assert.match(css, /\.skeleton-title\{[^}]*min-height:2\.9em/);
  assert.match(css, /@keyframes skeleton-shimmer/);
  assert.match(css, /#content-grid\.is-first-paint \.thumb \.image\{opacity:1/);
});

test("thumbnails fade in for 150ms and cached first paint stays immediate", () => {
  assert.match(app, /classList\.add\("is-loaded"\)/);
  assert.match(css, /\.thumb \.image\{[^}]*opacity:0;transition:opacity 150ms/);
  assert.match(css, /\.thumb \.image\.is-loaded\{opacity:1\}/);
  assert.match(css, /#content-grid\.is-first-paint \.thumb \.image\{opacity:1;transition:none\}/);
});

test("player keeps the poster under the iframe and reveals controls only when ready", () => {
  assert.match(html, /id="watch-poster" class="watch-poster"/);
  assert.match(player, /function posterUrl\(video\)/);
  assert.match(player, /poster\.src=src/);
  assert.match(player, /poster\.hidden=!src/);
  assert.match(player, /dialog\.classList\.add\("is-ready"\)/);
  assert.match(player, /dialog\.setAttribute\("aria-busy","false"\)/);
  assert.match(css, /\.watch-poster\{[^}]*object-fit:cover[^}]*z-index:1/);
  assert.match(css, /\.watch-frame\{[^}]*opacity:0[^}]*transition:opacity 160ms/);
  assert.match(css, /\.watch-dialog\.is-ready \.watch-frame\{opacity:1\}/);
  assert.match(player, /dialog\.showModal\(\);[\s\S]{0,500}mountWatchFrame\(video/);
  assert.match(html, /class="watch-loading"/);
  assert.match(css, /\.watch-dialog\.is-loading \.watch-loading\{display:grid\}/);
});

test("qa.4 motion is restrained, respects reduced motion, and removes glow", () => {
  assert.match(css, /--motion-base:180ms/);
  assert.match(css, /--motion-fast:150ms/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.watch-poster,\.watch-frame\{transition:none!important\}/);
  assert.doesNotMatch(css, /0 0 14px/, "과도한 발광 효과를 남기지 않는다");
  assert.match(styles, /android:navigationBarColor">#11131F/);
  assert.match(styles, /android:windowLightStatusBar">false/);
});

test("standalone recovery QA is versionCode 11 and keeps the release lane untouched", () => {
  assert.match(gradle, /applicationIdSuffix '\.qa\.player'/);
  assert.match(read("app/src/debug/res/values/strings.xml"), /QA Player/);
  assert.match(gradle, /versionNameSuffix '-qa\.10-player-standalone'/);
  assert.match(gradle, /BUILD_ID", "\\"qa-1\.0\.2-11-player-standalone\\""/);
  assert.match(gradle, /output\.versionCode\.set\(11\)/);
  assert.match(gradle, /output\.versionName\.set\("1\.0\.2-qa\.10-player-standalone"\)/);
  assert.match(gradle, /versionCode 2\s*\n\s*versionName '1\.0\.1'/);
  assert.match(gradle, /BUILD_ID", "\\"release-1\.0\.1-2\\""/);
});

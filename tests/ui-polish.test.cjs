"use strict";
// qa.4 UI polish contracts: system splash, cache-aware skeleton, thumbnail and
// player continuity, restrained motion, and dark system bars.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const first = read("web/public/first-paint.js");
const app = read("web/public/app.js");
const player = read("web/public/player.js");
const html = read("web/public/index.html");
const css = read("web/public/style.css");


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

test("Web motion is restrained, respects reduced motion, and removes glow", () => {
  assert.match(css, /--motion-base:180ms/);
  assert.match(css, /--motion-fast:150ms/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.watch-poster,\.watch-frame\{transition:none!important\}/);
  assert.doesNotMatch(css, /0 0 14px/, "과도한 발광 효과를 남기지 않는다");
});


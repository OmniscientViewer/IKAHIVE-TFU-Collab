#!/usr/bin/env node
"use strict";
// The app shell is served without a build step, so a stale `?v=` token keeps the
// previous copy in the service worker cache for every installed PWA. This script
// records a content hash per tokenized asset and bumps the token whenever the
// bytes change. Run it after editing any file in `web/public`, then commit.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..", "web", "public");
const MANIFEST = path.join(ROOT, "asset-versions.json");
const SW = path.join(ROOT, "sw.js");
const PAGES = [path.join(ROOT, "index.html"), path.join(ROOT, "download.html")].filter(file => fs.existsSync(file));
const TOKENIZED = /\.\/[A-Za-z0-9._-]+\.(?:js|css)\?v=(pwa\d+)/g;

const read = file => fs.readFileSync(file, "utf8");
const sha = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function tokenizedAssets() {
  return [...new Set([...read(SW).matchAll(TOKENIZED)].map(match => match[0].split("?")[0].replace("./", "")))];
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST)) return {};
  return JSON.parse(read(MANIFEST));
}

function bump(token) {
  return "pwa" + (Number(token.replace("pwa", "")) + 1);
}

function setToken(text, asset, token) {
  const pattern = new RegExp(`(?<![\\w.-])(${escape(asset)}\\?v=)pwa\\d+`, "g");
  return text.replace(pattern, `$1${token}`);
}

const manifest = loadManifest();
const next = {};
const changes = [];
for (const asset of tokenizedAssets()) {
  const hash = sha(path.join(ROOT, asset));
  const known = manifest[asset];
  if (known && known.sha256 === hash) {
    next[asset] = known;
    continue;
  }
  const token = known ? bump(known.token) : "pwa1";
  next[asset] = { token, sha256: hash };
  changes.push(asset);
}

if (changes.length) {
  let sw = read(SW);
  for (const asset of changes) sw = setToken(sw, asset, next[asset].token);
  for (const asset of changes) {
    for (const page of PAGES) fs.writeFileSync(page, setToken(read(page), asset, next[asset].token));
  }
  sw = sw.replace(/(ikahive-tfu-pwa-\d+-v)(\d+)/, (_, prefix, n) => prefix + (Number(n) + 1));
  fs.writeFileSync(SW, sw);
}

fs.writeFileSync(MANIFEST, JSON.stringify(next, null, 2) + "\n");
console.log(changes.length ? `bumped ${changes.join(", ")}` : "all tokens current");

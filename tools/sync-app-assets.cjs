#!/usr/bin/env node
"use strict";
// The APK ships a copy of the web shell so the app still opens when the site is
// unreachable. Copy the current public assets in before every build and drop files
// that no longer exist, otherwise the APK keeps serving an old catalog.
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "web", "public");
const TARGET = path.join(__dirname, "..", "app", "src", "main", "assets", "archive");
const SKIP = new Set(["downloads", "download.html", "app-release.json", "manifest.webmanifest", "sw.js", "icons"]);

function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      copyTree(path.join(from, entry.name), path.join(to, entry.name));
    } else {
      fs.copyFileSync(path.join(from, entry.name), path.join(to, entry.name));
    }
  }
}

if (!fs.existsSync(ROOT)) throw new Error(`missing ${ROOT}`);
fs.rmSync(TARGET, { recursive: true, force: true });
fs.mkdirSync(TARGET, { recursive: true });
for (const entry of fs.readdirSync(ROOT, { withFileTypes: true })) {
  if (SKIP.has(entry.name)) continue;
  const from = path.join(ROOT, entry.name);
  const to = path.join(TARGET, entry.name);
  if (entry.isDirectory()) copyTree(from, to);
  else fs.copyFileSync(from, to);
}
console.log(`synced ${path.relative(path.join(__dirname, ".."), TARGET)}`);

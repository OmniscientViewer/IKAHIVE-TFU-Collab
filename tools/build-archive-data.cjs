#!/usr/bin/env node
"use strict";
// Rebuilds web/public/data.js from the two original archives' published
// snapshots, using the same projection/merge rules the browser sync applies.
// Existing rows keep their classification; only display metadata is refreshed
// and newly published rows are appended.
//
//   node tools/build-archive-data.cjs <ika-snapshot.json> <tfu-snapshot.json>
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const web = path.join(root, "web", "public");

global.window = global.window || {};
require(path.join(web, "metadata.js"));
require(path.join(web, "data.js"));
const sync = require(path.join(web, "sync.js"));

const [ikaPath, tfuPath] = process.argv.slice(2);
if (!ikaPath || !tfuPath) {
  console.error("usage: node tools/build-archive-data.cjs <ika-snapshot.json> <tfu-snapshot.json>");
  process.exit(1);
}
const ikaSnapshot = JSON.parse(fs.readFileSync(ikaPath, "utf8"));
const tfuSnapshot = JSON.parse(fs.readFileSync(tfuPath, "utf8"));

const data = global.window.ARCHIVE_PREVIEW;
const tabCounts = rows => rows.reduce((map, row) => {
  map[row.tab] = (map[row.tab] || 0) + 1;
  return map;
}, {});

function rebuild(brand, projected, excludedIds) {
  const base = data[brand] || [];
  const merged = sync.mergeRows(base, projected, { brand, groups: sync.GROUPS[brand], classify: false });
  const kept = excludedIds ? sync.applyExclusions(merged.rows, excludedIds) : { rows: merged.rows, removed: 0 };
  data[brand] = kept.rows;
  console.log(`${brand}: base ${base.length} + projected ${projected.length} -> ${kept.rows.length}` +
    ` (added ${merged.added}, updated ${merged.updated}, excluded ${kept.removed})`);
  return kept.rows;
}

const ikaExcluded = new Set(ikaSnapshot.excluded || []);
const ikaRows = rebuild("ika", sync.projectIka(ikaSnapshot), ikaExcluded);
const tfuRows = rebuild("tfu", sync.projectTfu(tfuSnapshot), null);

data.meta = Object.assign({}, data.meta, {
  ika: Object.assign({}, data.meta.ika, {
    sourceCommit: ikaSnapshot.sourceCommit || data.meta.ika.sourceCommit,
    catalogTotal: ikaRows.length,
    counts: tabCounts(ikaRows)
  }),
  tfu: Object.assign({}, data.meta.tfu, {
    sourceCommit: tfuSnapshot.version || data.meta.tfu.sourceCommit,
    catalogTotal: tfuRows.length,
    counts: tabCounts(tfuRows)
  }),
  snapshot: new Date().toISOString().slice(0, 10)
});

const withDesc = rows => rows.filter(row => row.desc).length;
console.log(`ika descriptions ${withDesc(ikaRows)}/${ikaRows.length}, tfu ${withDesc(tfuRows)}/${tfuRows.length}`);

// The browser no longer downloads one 13 MB file before it can draw the first
// row. Each site and tab is written as its own chunked file, named by the
// content hash so a cached copy can never be served for newer data; the index
// that names them is the only mutable part.
const CHUNK_ROWS = 1200;
const archiveDir = path.join(web, "archive");
function writeShards(data, version) {
  fs.mkdirSync(archiveDir, { recursive: true });
  for (const file of fs.readdirSync(archiveDir)) {
    if (/\.json$/.test(file) && file !== "index.json") fs.rmSync(path.join(archiveDir, file), { force: true });
  }
  const sites = {};
  for (const brand of ["ika", "tfu"]) {
    const rows = data[brand] || [];
    const byTab = new Map();
    for (const row of rows) {
      if (!byTab.has(row.tab)) byTab.set(row.tab, []);
      byTab.get(row.tab).push(row);
    }
    const chunks = [];
    const counts = {};
    for (const [tab, tabRows] of byTab) {
      counts[tab] = tabRows.length;
      for (let at = 0, index = 0; at < tabRows.length; at += CHUNK_ROWS, index += 1) {
        const slice = tabRows.slice(at, at + CHUNK_ROWS);
        const name = `${brand}-${tab}-${index}.${version}.json`;
        fs.writeFileSync(path.join(archiveDir, name), JSON.stringify(slice));
        chunks.push({ site: brand, tab, index, file: `archive/${name}`, rows: slice.length });
      }
    }
    sites[brand] = { counts, chunks };
  }
  const index = { version, chunkRows: CHUNK_ROWS, meta: data.meta, sites };
  fs.writeFileSync(path.join(archiveDir, "index.json"), JSON.stringify(index));
  console.log(`archive chunks ${Object.values(sites).reduce((sum, site) => sum + site.chunks.length, 0)} files for ${version}`);
}

const out = path.join(web, "data.js");
const serialized = "window.ARCHIVE_PREVIEW=" + JSON.stringify(data) + ";";
const previous = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
fs.writeFileSync(out, serialized);

// A new catalog must not sit behind the service worker's old data.js entry.
// The content hash becomes the cache-busting token in both the page and the
// worker, and the precache name advances so the old copy is dropped on activate.
const hash = require("crypto").createHash("sha1").update(serialized).digest("hex").slice(0, 10);
writeShards(data, hash);
if (serialized !== previous) {
  const token = "data.js?v=" + hash;
  for (const file of ["index.html", "sw.js"]) {
    const filePath = path.join(web, file);
    if (!fs.existsSync(filePath)) continue;
    let text = fs.readFileSync(filePath, "utf8");
    text = text.replace(/data\.js\?v=[A-Za-z0-9]+/g, token);
    if (file === "sw.js") {
      text = text.replace(/const CACHE = "ikahive-tfu-pwa-(\d+)-v(\d+)"/,
        (_, date, version) => `const CACHE = "ikahive-tfu-pwa-${date}-v${Number(version) + 1}"`);
    }
    fs.writeFileSync(filePath, text);
  }
  console.log(`cache token ${token}`);
}
console.log(`wrote ${out} (${(fs.statSync(out).size / 1048576).toFixed(2)} MB)`);


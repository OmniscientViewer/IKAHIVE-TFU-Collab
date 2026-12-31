#!/usr/bin/env node
// The collab copy must follow the two source snapshots. This decides whether the
// committed data.js is behind, using the same version markers the sync job
// records, so a stalled sync shows up without waiting for a visitor to notice.

const fs = require("fs");
const path = require("path");

const SOURCES = {
  ika: { url: "https://www.ikahive.kr/app-snapshot.json", marker: "version" },
  tfu: { url: "https://uspeer-timeforus.vercel.app/api/archive-version", marker: "version" },
};

function readLocal(file) {
  global.window = {};
  eval(fs.readFileSync(file, "utf8"));
  const meta = (window.ARCHIVE_PREVIEW && window.ARCHIVE_PREVIEW.meta) || {};
  return {
    ika: (meta.ika && meta.ika.sourceCommit) || "",
    tfu: (meta.tfu && meta.tfu.sourceCommit) || "",
    snapshot: meta.snapshot || "",
  };
}

// Pure decision so the rule can be tested without the network.
function decide(live, local) {
  const behind = [];
  for (const brand of ["ika", "tfu"]) {
    if (!live[brand]) continue; // source unreachable: never act on a guess
    if (!local[brand] || local[brand] !== live[brand]) behind.push(brand);
  }
  return { behind, action: behind.length ? "dispatch" : "none" };
}

async function fetchVersion(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  const body = await response.json();
  return body.version || "";
}

async function main() {
  const file = path.join(__dirname, "..", "web", "public", "data.js");
  const local = readLocal(file);
  const live = {};
  for (const [brand, source] of Object.entries(SOURCES)) {
    try {
      live[brand] = await fetchVersion(source.url);
    } catch (error) {
      console.error(`::warning::${brand} snapshot unreachable: ${error.message}`);
      live[brand] = "";
    }
  }
  const verdict = decide(live, local);
  console.log(JSON.stringify({ ...verdict, live, local }));
  if (process.argv.includes("--json")) process.stdout.write(JSON.stringify(verdict));
  if (verdict.action === "dispatch") process.exitCode = 2;
}

if (require.main === module) main();
module.exports = { decide, readLocal };

"use strict";
// The archive is split per site and tab so the first screen never waits for the
// whole catalog. These checks keep the split complete: every row of the built
// archive must live in exactly one chunk, in archive order, and the loader must
// never let a late chunk overwrite a newer view.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const PUBLIC = path.join(__dirname, "..", "web", "public");
const read = (file) => fs.readFileSync(path.join(PUBLIC, file), "utf8");
const loadArchive = () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read("data.js"), sandbox);
  return sandbox.window.ARCHIVE_PREVIEW;
};
const index = () => JSON.parse(read(path.join("archive", "index.json")));
const chunk = (file) => JSON.parse(read(path.join("archive", path.basename(file))));

test("the index names the same version the chunks carry", () => {
  const meta = index();
  assert.match(meta.version, /^[0-9a-f]{10}$/);
  for (const site of Object.values(meta.sites)) {
    for (const entry of site.chunks) {
      assert.ok(entry.file.startsWith("archive/"), "chunks live under archive/");
      assert.ok(entry.file.includes(`.${meta.version}.json`), "a cached chunk can never answer for newer data");
      assert.ok(entry.rows > 0 && entry.rows <= meta.chunkRows, "no chunk is empty or oversized");
      assert.equal(entry.site, entry.file.split("/")[1].split("-")[0], "each chunk knows its site");
    }
  }
});

test("every archive row is in exactly one chunk and the order is kept", () => {
  const data = loadArchive();
  const meta = index();
  for (const brand of ["ika", "tfu"]) {
    const rows = data[brand];
    const byTab = new Map();
    for (const row of rows) {
      if (!byTab.has(row.tab)) byTab.set(row.tab, []);
      byTab.get(row.tab).push(row);
    }
    for (const [tab, tabRows] of byTab) {
      const entries = meta.sites[brand].chunks.filter((entry) => entry.tab === tab).sort((a, b) => a.index - b.index);
      assert.equal(entries.reduce((sum, entry) => sum + entry.rows, 0), tabRows.length, `${brand}/${tab} row count`);
      assert.equal(meta.sites[brand].counts[tab], tabRows.length, `${brand}/${tab} manifest count`);
      const collected = entries.flatMap((entry) => chunk(entry.file));
      assert.deepEqual(collected.map((row) => row.id), tabRows.map((row) => row.id), `${brand}/${tab} keeps archive order`);
    }
    const total = [...byTab.values()].reduce((sum, list) => sum + list.length, 0);
    assert.equal(total, rows.length, `${brand} chunks cover the archive`);
  }
});

test("the loader paints from one chunk, then reads the rest without blocking", () => {
  const loader = read("archive-shards.js");
  assert.match(loader, /await ensureFirst\(site, tab\);/, "the first paint waits for one chunk");
  assert.match(loader, /prefetchIdle\(site\)/, "the rest arrives while the browser is idle");
  assert.match(loader, /if \(!index \|\| chunk\.file\.indexOf\(index\.version\) < 0\) return 0;/, "a stale chunk is dropped");
  assert.match(loader, /if \(!row \|\| !row\.id \|\| map\.has\(row\.id\)\) continue;/, "a row is never stored twice");
  assert.match(loader, /if \(waiting\.has\(chunk\.file\)\) return waiting\.get\(chunk\.file\);/, "the same chunk is never fetched twice");
  assert.match(loader, /window\.ARCHIVE_PREVIEW/, "chunks land in the object the sync and the app already use");
});

test("a site-wide search reads every tab, not only the visible one", () => {
  const app = read("app.js");
  assert.match(app, /const siteWide=Boolean\(state\.search\)\|\|state\.year!=="All"/, "search and facets need the whole site");
  assert.match(app, /if\(siteWide\)window\.CollabArchive\.ensureSite\(state\.site\)/, "those ask for every chunk");
  assert.match(app, /else window\.CollabArchive\.ensure\(state\.site,state\.tab\)/, "a tab switch asks for its own tab");
  assert.match(app, /window\.CollabArchive\.ensureSite\(state\.site\)\.catch\(\(\)=>\{\}\);clearTimeout\(searchTimer\)/, "typing pulls the archive in at once");
  assert.match(app, /document\.addEventListener\("collab:rows"/, "chunks that land repaint the grid");
  assert.match(app, /if\(next===drawnSignature\)return;/, "and only when the visible page really changed");
});

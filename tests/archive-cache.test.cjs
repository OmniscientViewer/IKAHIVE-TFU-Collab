const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const web = path.join(__dirname, "..", "web");
const config = JSON.parse(fs.readFileSync(path.join(web, "vercel.json"), "utf8"));
const html = fs.readFileSync(path.join(web, "public", "index.html"), "utf8");
const worker = fs.readFileSync(path.join(web, "public", "sw.js"), "utf8");

const ruleFor = (source) => config.headers.find((rule) => rule.source === source);
const header = (source, key) => ruleFor(source)?.headers.find((entry) => entry.key === key)?.value;

test("every archive chunk is named by its content hash and cached for a year", () => {
  const index = JSON.parse(fs.readFileSync(path.join(web, "public", "archive", "index.json"), "utf8"));
  for (const site of Object.values(index.sites)) {
    for (const chunk of site.chunks) {
      assert.ok(chunk.file.includes(`.${index.version}.json`), `${chunk.file} must carry the archive version`);
    }
  }
  assert.equal(header("/archive/(.*)\\.json", "Cache-Control"), "public, max-age=31536000, immutable");
  assert.equal(header("/archive/index.json", "Cache-Control"), "no-cache, must-revalidate", "the index is the only mutable file");
});

test("the page asks for the index, not for one 13 MB archive", () => {
  assert.ok(!/src="data\.js/.test(html), "data.js must not gate the page any more");
  assert.ok(/src="archive-shards\.js\?v=pwa\d+"/.test(html), "the chunk loader must load before the app");
  assert.ok(html.indexOf("archive-shards.js") < html.indexOf("app.js"), "the loader registers before app.js reads it");
});

test("the service worker keeps its own no-store rule and pre-caches the loader", () => {
  assert.equal(header("/sw.js", "Cache-Control"), "no-cache, no-store, must-revalidate");
  assert.equal(config.headers[0].source, "/sw.js", "the worker rule must not be shadowed");
  const token = html.match(/archive-shards\.js\?v=(pwa\d+)/)[1];
  assert.ok(worker.includes(`./archive-shards.js?v=${token}`), "the worker must pre-cache the loader");
  assert.ok(!worker.includes("./data.js?v="), "a 13 MB precache download is what this change removed");
  assert.ok(!worker.includes("./archive/index.json"), "the mutable index must not be pinned by the worker");
});

test("assets with hand-written tokens are not cached for a year", () => {
  // metadata.js and the other pwa* tokens are bumped by hand, so a stale token
  // would pin an old file. Only the machine-named archive chunks get immutable.
  const versioned = [...html.matchAll(/(?:src|href)="\.?\/?([^"?]+\.(?:js|css))\?v=([A-Za-z0-9]+)"/g)];
  for (const [, file, token] of versioned) {
    if (file === "data.js" || file === "archive-shards.js") continue;
    const body = fs.readFileSync(path.join(web, "public", file));
    const hash = crypto.createHash("sha1").update(body).digest("hex").slice(0, 10);
    assert.notEqual(token, hash, `${file} uses a manual token; it must stay revalidating`);
    assert.equal(ruleFor(`/${file}`), undefined, `${file} must not carry an immutable rule`);
  }
});

test("the publisher snapshot stays the sync's single source", () => {
  // Chunks are a read path, never a second write target: sync.js still merges
  // the publisher snapshot into the same archive object the chunks fill.
  const sync = fs.readFileSync(path.join(web, "public", "sync.js"), "utf8");
  assert.ok(!/archive\/index\.json/.test(sync), "sync must not read the chunk index");
  assert.ok(/ARCHIVE_PREVIEW/.test(sync), "sync still writes into the archive the page reads");
  const shards = fs.readFileSync(path.join(web, "public", "archive-shards.js"), "utf8");
  assert.ok(/window\.ARCHIVE_PREVIEW/.test(shards), "chunks land in the same object");
  assert.ok(!/localStorage|indexedDB/.test(shards), "chunks are not cached locally, only by HTTP");
});

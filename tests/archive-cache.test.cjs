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

test("the 13 MB archive is cached by its content hash instead of revalidating every visit", () => {
  // 2.5 MB on the wire per visit was the largest remaining cost on repeat views.
  assert.equal(header("/data.js", "Cache-Control"), "public, max-age=31536000, immutable");
  const token = html.match(/data\.js\?v=([A-Za-z0-9]+)/)[1];
  const body = fs.readFileSync(path.join(web, "public", "data.js"));
  const hash = crypto.createHash("sha1").update(body).digest("hex").slice(0, 10);
  assert.equal(token, hash, "the token must be the content hash, or a change would be cached for a year");
});

test("the service worker keeps its own no-store rule and still pre-caches the archive", () => {
  assert.equal(header("/sw.js", "Cache-Control"), "no-cache, no-store, must-revalidate");
  assert.equal(config.headers[0].source, "/sw.js", "the worker rule must not be shadowed");
  const token = html.match(/data\.js\?v=([A-Za-z0-9]+)/)[1];
  assert.ok(worker.includes(`./data.js?v=${token}`), "the worker must pre-cache the same archive version");
});

test("assets with hand-written tokens are not cached for a year", () => {
  // metadata.js and the other pwa* tokens are bumped by hand, so a stale token
  // would pin an old file. Only the machine-hashed archive gets immutable.
  const versioned = [...html.matchAll(/(?:src|href)="\.?\/?([^"?]+\.(?:js|css))\?v=([A-Za-z0-9]+)"/g)];
  for (const [, file, token] of versioned) {
    if (file === "data.js") continue;
    const body = fs.readFileSync(path.join(web, "public", file));
    const hash = crypto.createHash("sha1").update(body).digest("hex").slice(0, 10);
    assert.notEqual(token, hash, `${file} uses a manual token; it must stay revalidating`);
    assert.equal(ruleFor(`/${file}`), undefined, `${file} must not carry an immutable rule`);
  }
});

test("the archive stays one request so the sync has a single source", () => {
  assert.ok(html.includes(`data.js?v=${html.match(/data\.js\?v=([A-Za-z0-9]+)/)[1]}`));
  assert.equal([...html.matchAll(/src="data(-\w+)?\.js/g)].length, 1, "splitting the archive would double the sync target");
});

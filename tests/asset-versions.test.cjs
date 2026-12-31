const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "../web/public");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "asset-versions.json"), "utf8"));
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("토큰이 붙은 자산은 기록된 해시와 일치한다", () => {
  for (const [asset, entry] of Object.entries(manifest)) {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(ROOT, asset))).digest("hex");
    assert.equal(hash, entry.sha256, `${asset} changed without running tools/stamp-assets.cjs`);
  }
});

test("페이지와 서비스 워커가 매니페스트와 같은 토큰을 쓴다", () => {
  const files = { "index.html": fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), "sw.js": fs.readFileSync(path.join(ROOT, "sw.js"), "utf8") };
  for (const [asset, entry] of Object.entries(manifest)) {
    const pattern = new RegExp(`(?<![\\w.-])${escape(asset)}\\?v=(pwa\\d+)`, "g");
    for (const [name, text] of Object.entries(files)) {
      const found = [...text.matchAll(pattern)];
      assert.ok(found.length > 0, `${name} must reference ${asset}`);
      for (const match of found) assert.equal(match[1], entry.token, `${name} token for ${asset}`);
    }
  }
});

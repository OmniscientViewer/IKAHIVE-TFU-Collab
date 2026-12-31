const test = require("node:test");
const assert = require("node:assert");
const { decide } = require("../tools/sync-watchdog.cjs");

test("in sync when both markers match", () => {
  const verdict = decide({ ika: "a1", tfu: "b2" }, { ika: "a1", tfu: "b2" });
  assert.deepStrictEqual(verdict.behind, []);
  assert.strictEqual(verdict.action, "none");
});

test("dispatches when a source advanced", () => {
  const verdict = decide({ ika: "a2", tfu: "b2" }, { ika: "a1", tfu: "b2" });
  assert.deepStrictEqual(verdict.behind, ["ika"]);
  assert.strictEqual(verdict.action, "dispatch");
});

test("unreachable source is never treated as a change", () => {
  const verdict = decide({ ika: "", tfu: "b2" }, { ika: "a1", tfu: "b2" });
  assert.strictEqual(verdict.action, "none");
});

test("a local file without markers counts as behind", () => {
  const verdict = decide({ ika: "a1", tfu: "b2" }, { ika: "", tfu: "" });
  assert.deepStrictEqual(verdict.behind, ["ika", "tfu"]);
});

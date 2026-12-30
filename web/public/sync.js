"use strict";
// 콘텐츠 자동 연동.
// 원본 사이트가 공개하는 버전/스냅샷을 그대로 받아 신규·변경 항목만 반영한다.
// 기존 분류(tab·bucket·members)는 덮어쓰지 않고, 신규 항목만 원본 분류를 그대로 사용한다.
const SYNC_SOURCES = {
  ika: {
    version: "https://www.ikahive.kr/app-version.json",
    snapshot: () => "https://www.ikahive.kr/app-snapshot.json",
    project: projectIka
  },
  tfu: {
    version: "/sync/tfu/archive-version",
    snapshot: version => "/sync/tfu/archive-snapshot?v=" + encodeURIComponent(version),
    project: projectTfu
  }
};
const SYNC_CACHE = "collab-sync-v1";
// 분류(tab·bucket·group·members·category·shorts)는 원본 변경과 무관하게 보존하고,
// 표시용 메타데이터만 갱신한다. YouTube 썸네일 주소는 화질 사다리가 계산하므로 저장하지 않는다.
const SYNC_MUTABLE = ["title", "date", "published_at", "duration", "channel", "thumbnail"];
const SYNC_MIN_RATIO = 0.8;

function syncThumb(value) {
  return typeof value === "string" && /^https:\/\//.test(value) && !/i\.ytimg\.com\/vi\//.test(value) ? value : "";
}

function syncMembers(item) {
  if (Array.isArray(item.members)) return item.members;
  if (Array.isArray(item.member)) return item.member;
  return [];
}

function projectIka(snapshot) {
  const excluded = new Set(snapshot.excluded || []);
  const files = snapshot.files || {};
  const rows = [];
  for (const file of ["contents", "videos", "youtube_lives"]) {
    for (const item of files[file] || []) {
      if (!item.video_id || excluded.has(item.video_id)) continue;
      const tab = file === "contents" ? (item.shorts ? "shorts" : "contents") : "live";
      rows.push({
        id: item.video_id,
        title: item.title || "",
        date: item.date || "",
        group: item.group || "IVE",
        members: syncMembers(item),
        tab,
        bucket: item.bucket || "",
        channel: item.channel || "",
        duration: item.duration || 0,
        source_kind: item.source_kind || "",
        shorts: !!item.shorts,
        category: item.category || "",
        published_at: item.published_at || "",
        thumbnail: syncThumb(item.thumbnail_url)
      });
    }
  }
  return rows;
}

function projectTfu(snapshot) {
  const tabs = { contents: "contents", shorts: "shorts", youtube_live: "live" };
  return (snapshot.catalog || []).filter(item => item && item.id).map(item => ({
    id: item.id,
    title: item.title || "",
    date: item.date || "",
    group: item.group || "USPEER",
    members: syncMembers(item),
    tab: tabs[item.archive_kind] || "contents",
    bucket: item.bucket || "",
    channel: item.channel || "",
    duration: item.duration || 0,
    source_kind: item.source_kind || "",
    shorts: !!item.shorts,
    category: item.category || "",
    published_at: item.published_at || "",
    thumbnail: syncThumb(item.thumbnail || item.thumbnail_url)
  }));
}

function mergeRows(base, incoming) {
  const byId = new Map(base.map(row => [row.id, row]));
  let added = 0;
  let updated = 0;
  for (const next of incoming) {
    const current = byId.get(next.id);
    if (!current) {
      byId.set(next.id, next);
      added++;
      continue;
    }
    let touched = false;
    for (const field of SYNC_MUTABLE) {
      const value = next[field];
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value) && !value.length) continue;
      if (JSON.stringify(value) === JSON.stringify(current[field])) continue;
      current[field] = value;
      touched = true;
    }
    if (touched) updated++;
  }
  return { rows: [...byId.values()], added, updated };
}

function syncValid(rows, baseCount) {
  return Array.isArray(rows) && rows.length > 0 && rows.every(row => row && row.id) && rows.length >= baseCount * SYNC_MIN_RATIO;
}

async function syncFetchJSON(url, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal, credentials: "omit" });
    if (!response.ok) throw new Error(url + " " + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function syncCacheGet(brand) {
  try {
    const cache = await caches.open(SYNC_CACHE);
    const hit = await cache.match(new URL("/__sync/" + brand, location.origin).href);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

async function syncCacheSet(brand, payload) {
  try {
    const cache = await caches.open(SYNC_CACHE);
    await cache.put(new URL("/__sync/" + brand, location.origin).href,
      new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } }));
  } catch {}
}

function syncApply(brand, rows) {
  const data = window.ARCHIVE_PREVIEW;
  if (!data || !data[brand]) return null;
  const result = mergeRows(data[brand], rows);
  data[brand] = result.rows;
  if (!data.meta) data.meta = {};
  data.meta[brand] = Object.assign({}, data.meta[brand], {
    syncedRows: result.rows.length,
    syncedAdded: result.added,
    syncedUpdated: result.updated,
    syncedAt: new Date().toISOString()
  });
  return result;
}

function syncNotify(brand, result) {
  if (!result || (!result.added && !result.updated)) return;
  window.dispatchEvent(new CustomEvent("collab:data", { detail: { brand, added: result.added, updated: result.updated } }));
}

async function syncBrand(brand, stored) {
  const source = SYNC_SOURCES[brand];
  const data = window.ARCHIVE_PREVIEW;
  const baseCount = (data[brand] || []).length;
  const cached = stored[brand];
  if (cached && syncValid(cached.rows, baseCount)) {
    syncNotify(brand, syncApply(brand, cached.rows));
  }
  let version;
  try {
    const info = await syncFetchJSON(source.version, 8000);
    version = info && info.version;
  } catch {
    return { brand, status: "offline" };
  }
  if (!version) return { brand, status: "no-version" };
  if (cached && cached.version === version) return { brand, status: "current", version };
  let rows;
  try {
    rows = source.project(await syncFetchJSON(source.snapshot(version), 30000));
  } catch {
    return { brand, status: "snapshot-failed", version };
  }
  if (!syncValid(rows, baseCount)) return { brand, status: "invalid", version, count: rows.length };
  await syncCacheSet(brand, { version, savedAt: Date.now(), rows });
  const result = syncApply(brand, rows);
  syncNotify(brand, result);
  return { brand, status: "synced", version, count: rows.length, added: result.added, updated: result.updated };
}

async function syncRun() {
  const stored = {};
  for (const brand of Object.keys(SYNC_SOURCES)) stored[brand] = await syncCacheGet(brand);
  const results = [];
  for (const brand of Object.keys(SYNC_SOURCES)) results.push(await syncBrand(brand, stored));
  window.__collabSyncResult = results;
  return results;
}

function syncAllowed() {
  const params = new URLSearchParams(location.search);
  if (params.get("nosync") === "1") return false;
  if (params.get("sync") === "1") return true;
  if (navigator.webdriver) return false;
  const connection = navigator.connection || {};
  if (connection.saveData || /^(slow-)?2g$/.test(connection.effectiveType || "")) return false;
  try {
    const last = Number(localStorage.getItem("collab.sync.checkedAt") || 0);
    if (Date.now() - last < 30 * 60 * 1000) return false;
    localStorage.setItem("collab.sync.checkedAt", String(Date.now()));
  } catch {}
  return true;
}

function syncSchedule() {
  if (!syncAllowed()) return;
  const start = () => setTimeout(() => { syncRun().catch(() => {}); }, 1200);
  if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 2600);
}

if (typeof window !== "undefined") {
  window.CollabSync = { projectIka, projectTfu, mergeRows, syncValid, syncRun };
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", syncSchedule);
  else syncSchedule();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { projectIka, projectTfu, mergeRows, syncValid };
}

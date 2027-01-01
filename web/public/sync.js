"use strict";
// 콘텐츠 자동 연동.
// 원본 사이트가 공개하는 버전/스냅샷을 버전 비교 후에만 내려받아 신규·변경 항목을 반영한다.
// 분류(tab·bucket·group·members)는 콜라보 변환 규칙을 유지하면서,
// 원본이 검증된 값을 제시한 경우에만 그 범위에서 갱신한다.
const SYNC_SOURCES = {
  ika: {
    version: "https://www.ikahive.kr/app-version.json",
    snapshot: () => "https://www.ikahive.kr/app-snapshot.json",
    project: projectIka,
    excludable: true
  },
  tfu: {
    version: "/sync/tfu/archive-version",
    snapshot: version => "/sync/tfu/archive-snapshot?v=" + encodeURIComponent(version),
    project: projectTfu,
    excludable: false
  }
};
const SYNC_CACHE = "collab-sync-v2";
const SYNC_LOCK = "collab-sync-run";
const SYNC_CHANNEL = "collab-sync";
// 표시용 메타데이터. YouTube 썸네일 주소는 화질 사다리가 계산하므로 저장하지 않는다.
const SYNC_MUTABLE = ["title", "date", "published_at", "duration", "channel", "thumbnail", "keywords", "desc", "era"];
const SYNC_MIN_RATIO = 0.8;
const SYNC_MAX_GROWTH = 1.6;
// A verified source snapshot that legitimately grew past the 1.6x guard (a bulk
// backfill) is rebuilt from scratch instead of rejected, but never past this
// hard ceiling or a malformed row. Anything larger is treated as a bad snapshot.
const SYNC_MAX_REBUILD = 6;
const SYNC_REBUILD_ROW_CAP = 120000;
const SYNC_MAX_RECLASS = 0.2;
// The version file is small, so a tab that stays open rechecks it every minute
// to meet the 60-second sync target. A snapshot is only downloaded when the
// version actually changed, so the steady-state cost is one small JSON per tab.
const SYNC_THROTTLE = 55 * 1000;
const SYNC_HEARTBEAT = 60 * 1000;

// 원본 bucket → 콜라보 탭 변환 규칙(기존 스냅샷 8,994건과 100% 일치 확인).
const BUCKET_TABS = {
  live: new Set(["Solo", "Talk / Daily", "Unit / Group", "Comeback / Event", "Voice Only", "Behind / Stage"]),
  fan: new Set(["Other", "Fancam", "Fan Edit", "Info / Analysis", "Fan Creative", "Performance", "Media"]),
  contents: new Set(["Stage", "Original Contents", "Variety", "MV", "Cover", "Review"]),
  notice: new Set(["Notice"])
};
const KNOWN_BUCKETS = new Set([...BUCKET_TABS.live, ...BUCKET_TABS.fan, ...BUCKET_TABS.contents, ...BUCKET_TABS.notice]);
const SOURCE_TABS = new Set(["contents", "shorts", "live", "fan", "notice"]);
const GROUPS = { ika: new Set(["IVE", "KiiiKiii"]), tfu: new Set(["USPEER"]) };

function deriveTab(brand, bucket, shorts, source) {
  if (brand === "tfu" && source) {
    // The TIME FOR US snapshot ships the channel registry's class, so the
    // collab inherits the source's own official/fan decision.
    if (source.source_class) {
      if (source.source_class === "fan_external") return "fan";
      if (source.archive_kind === "youtube_live") return "live";
      if (source.archive_kind === "shorts") return "shorts";
      if (source.archive_kind === "contents") return "contents";
    }
    if (source.archive_kind === "youtube_live") return "live";
    if (source.relevance_policy === "fan-composite-evidence") return "fan";
  }
  if (bucket === "Notice") return "notice";
  // The source's own fan lane decides the shelf: a fan fancam keeps the bucket
  // it was shot in (Stage, Variety, ...), so the bucket alone would file it
  // under Contents. Fan rows never enter an official tab, shorts included.
  if (source && source.source_kind === "fan") return "fan";
  if (BUCKET_TABS.live.has(bucket)) return "live";
  if (shorts) return "shorts";
  if (BUCKET_TABS.fan.has(bucket)) return "fan";
  if (BUCKET_TABS.contents.has(bucket)) return "contents";
  return null;
}

function syncThumb(value) {
  return typeof value === "string" && /^https:\/\//.test(value) && !/i\.ytimg\.com\/vi\//.test(value) ? value : "";
}

function syncMembers(item) {
  if (Array.isArray(item.members)) return item.members;
  if (Array.isArray(item.member)) return item.member;
  return [];
}

// 원본이 제공하는 해시태그·설명·시리즈 표기를 표시용으로만 다듬어 보존한다.
// (변환 단계에서 이 필드들이 빠져 재생 화면에 키워드가 비어 보이던 원인)
function syncHashtags(item) {
  const out = [];
  const seen = new Set();
  const push = value => {
    const text = String(value || "").trim();
    if (!text) return;
    const body = text.replace(/^#/, "").trim();
    if (!body || /^\d+$/.test(body)) return;
    const key = body.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push("#" + body);
  };
  for (const tag of Array.isArray(item.description_hashtags) ? item.description_hashtags : []) push(tag);
  if (!out.length && typeof item.description === "string") {
    for (const match of item.description.matchAll(/(?<![\p{L}\p{N}_/.:%-])#([^\s#]+)/gu)) push(match[1]);
  }
  return out.slice(0, 12);
}

function syncDesc(item) {
  const text = typeof item.description === "string" ? item.description : typeof item.content === "string" ? item.content : "";
  const meta = typeof window !== "undefined" && window.ArchiveMeta;
  const clean = meta ? meta.simplifiedDescription(text) : text;
  return clean.slice(0, 240);
}

function syncEra(item) {
  const list = Array.isArray(item.era_tags) ? item.era_tags : Array.isArray(item.playlists) ? item.playlists : [];
  return list.filter(value => typeof value === "string" && value.trim()).slice(0, 6);
}

function projectIka(snapshot) {
  const excluded = new Set(snapshot.excluded || []);
  const files = snapshot.files || {};
  const rows = [];
  for (const file of ["contents", "videos", "youtube_lives"]) {
    for (const item of files[file] || []) {
      if (!item.video_id || excluded.has(item.video_id)) continue;
      rows.push({
        id: item.video_id,
        title: item.title || "",
        date: item.date || "",
        group: item.group || "IVE",
        members: syncMembers(item),
        tab: deriveTab("ika", item.bucket, item.shorts, item) || (file === "contents" ? "contents" : "live"),
        bucket: item.bucket || "",
        channel: item.channel || "",
        duration: item.duration || 0,
        source_kind: item.source_kind || "",
        shorts: !!item.shorts,
        category: item.category || "",
        published_at: item.published_at || "",
        thumbnail: syncThumb(item.thumbnail_url),
        keywords: syncHashtags(item),
        desc: syncDesc(item),
        era: syncEra(item)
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
    tab: deriveTab("tfu", item.bucket, item.shorts, item) || tabs[item.archive_kind] || "contents",
    bucket: item.bucket || "",
    channel: item.channel || "",
    duration: item.duration || 0,
    source_kind: item.source_kind || "",
    shorts: !!item.shorts,
    category: item.category || "",
    published_at: item.published_at || "",
    thumbnail: syncThumb(item.thumbnail || item.thumbnail_url),
    keywords: syncHashtags(item),
    desc: syncDesc(item),
    era: syncEra(item)
  }));
}

function rosterOf(rows) {
  const names = new Set();
  for (const row of rows || []) for (const name of row.members || []) names.add(name);
  return names.size ? names : null;
}

function validateRows(rows, baseCount, options = {}) {
  if (!Array.isArray(rows) || !rows.length) return { ok: false, reason: "empty", rows: [] };
  const seen = new Set();
  const clean = [];
  let duplicates = 0;
  let badId = 0;
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id) {
      badId++;
      continue;
    }
    if (seen.has(row.id)) {
      duplicates++;
      continue;
    }
    seen.add(row.id);
    clean.push(row);
  }
  if (!clean.length) return { ok: false, reason: "no-valid-id", rows: [], duplicates, badId };
  if (baseCount && clean.length < baseCount * SYNC_MIN_RATIO) return { ok: false, reason: "shrink", rows: [], count: clean.length, duplicates, badId };
  if (baseCount && clean.length > baseCount * SYNC_MAX_GROWTH) {
    // A verified bulk recovery can exceed the steady-state ceiling. Accept it
    // only when the rows are structurally sound and the growth is bounded; the
    // normal merge below then appends the new rows without dropping history.
    const grownOk = options.allowGrowth
      && clean.length <= baseCount * SYNC_MAX_REBUILD
      && clean.length <= SYNC_REBUILD_ROW_CAP
      && badId === 0
      && duplicates <= clean.length * 0.02;
    if (grownOk) return { ok: true, rows: clean, duplicates, badId, grown: true, count: clean.length };
    return { ok: false, reason: "growth", rows: [], count: clean.length, duplicates, badId };
  }
  return { ok: true, rows: clean, duplicates, badId };
}

function syncValid(rows, baseCount) {
  return validateRows(rows, baseCount).ok;
}

// 신규 항목 추가 + 표시 메타데이터 갱신 + (검증된 경우에만) 분류 갱신.
function mergeRows(base, incoming, options = {}) {
  const brand = options.brand || "ika";
  const groups = options.groups || GROUPS[brand] || null;
  const roster = options.roster || rosterOf(base);
  const sourceById = options.sourceById || null;
  const previousById = options.previousById || null;
  const classify = options.classify !== false;
  const byId = new Map(base.map(row => [row.id, row]));
  const thumbs = [];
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
      if (field === "thumbnail") thumbs.push(current.id);
      touched = true;
    }
    if (touched) updated++;
  }

  // Classification belongs to the source archive: each row keeps the tab its
  // own source metadata derives, so a fan fancam cannot stay on the Contents
  // shelf after the projection moves it. A one-time fan correction arrives in
  // bulk, so fan rows bypass the 20% guard; other tab moves keep it.
  const tabPatches = [];
  for (const next of incoming) {
    const row = byId.get(next.id);
    if (!row || !SOURCE_TABS.has(next.tab) || next.tab === row.tab) continue;
    tabPatches.push([row, next.tab, next]);
  }
  let reclassified = 0;
  let classifySkipped = false;
  if (tabPatches.length) {
    const fanCorrection = tabPatches.every(([, tab, next]) => tab === "fan" && next.source_kind === "fan");
    if (fanCorrection || tabPatches.length <= Math.max(20, incoming.length * SYNC_MAX_RECLASS)) {
      for (const [row, tab] of tabPatches) row.tab = tab;
      reclassified += tabPatches.length;
    } else {
      classifySkipped = true;
    }
  }

  if (classify && previousById) {
    // 직전 동기화 상태와 달라진 분류만 반영한다(최초 동기화는 기준선 유지, 멱등).
    const pending = [];
    for (const next of incoming) {
      const row = byId.get(next.id);
      const prev = previousById.get(next.id);
      if (!row || !prev) continue;
      const source = sourceById ? sourceById.get(row.id) : null;
      const ruleTab = deriveTab(brand, row.bucket, row.shorts, source);
      const patch = {};
      if (next.bucket && KNOWN_BUCKETS.has(next.bucket) && next.bucket !== prev.bucket) patch.bucket = next.bucket;
      if (next.category && next.category !== prev.category) patch.category = next.category;
      if (typeof next.shorts === "boolean" && next.shorts !== prev.shorts) patch.shorts = next.shorts;
      if (next.group && (!groups || groups.has(next.group)) && next.group !== prev.group) patch.group = next.group;
      if (Array.isArray(next.members) && next.members.length && (!roster || next.members.every(name => roster.has(name))) && JSON.stringify(next.members) !== JSON.stringify(prev.members)) patch.members = next.members;
      if (ruleTab && ruleTab === row.tab) {
        const nextTab = deriveTab(brand, patch.bucket !== undefined ? patch.bucket : row.bucket, patch.shorts !== undefined ? patch.shorts : row.shorts, source);
        if (nextTab && nextTab !== row.tab) patch.tab = nextTab;
      }
      if (Object.keys(patch).length) pending.push([row, patch]);
    }
    if (pending.length > Math.max(20, incoming.length * SYNC_MAX_RECLASS)) {
      // 분류가 한 번에 과도하게 바뀌면 원본 이상으로 보고 반영을 보류한다.
      classifySkipped = true;
    } else {
      for (const [row, patch] of pending) Object.assign(row, patch);
      reclassified += pending.length;
    }
  }

  return { rows: [...byId.values()], added, updated, reclassified, classifySkipped, thumbs };
}

function applyExclusions(rows, excludedIds) {
  if (!excludedIds || !excludedIds.size) return { rows, removed: 0 };
  const kept = rows.filter(row => !excludedIds.has(row.id));
  return { rows: kept, removed: rows.length - kept.length };
}

async function syncFetchJSON(url, timeout, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const headers = { accept: "application/json" };
  if (options.etag) headers["if-none-match"] = options.etag;
  try {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal, credentials: "omit", headers });
    if (response.status === 304) return { notModified: true, etag: options.etag };
    if (!response.ok) throw new Error(url + " " + response.status);
    return { data: await response.json(), etag: response.headers.get("etag") || "" };
  } finally {
    clearTimeout(timer);
  }
}

async function syncCacheGet(brand) {
  try {
    const cache = await caches.open(SYNC_CACHE);
    const hit = await cache.match(new URL("/__sync/" + brand, location.origin).href);
    if (!hit) return null;
    const payload = await hit.json();
    if (!payload || typeof payload.version !== "string" || !Array.isArray(payload.rows)) return null;
    return payload;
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

function syncContext(brand, sourceById, previousById) {
  return { brand, groups: GROUPS[brand], sourceById, previousById, classify: true };
}

function syncApply(brand, incoming, sourceById, excludedIds, previousRows) {
  const data = window.ARCHIVE_PREVIEW;
  if (!data || !data[brand]) return null;
  const previousById = previousRows ? new Map(previousRows.map(row => [row.id, row])) : null;
  const result = mergeRows(data[brand], incoming, syncContext(brand, sourceById, previousById));
  const excluded = applyExclusions(result.rows, excludedIds);
  data[brand] = excluded.rows;
  result.removed = excluded.removed;
  if (!data.meta) data.meta = {};
  data.meta[brand] = Object.assign({}, data.meta[brand], {
    syncedRows: excluded.rows.length,
    syncedAdded: result.added,
    syncedUpdated: result.updated,
    syncedReclassified: result.reclassified,
    syncedRemoved: result.removed,
    syncedAt: new Date().toISOString()
  });
  return result;
}

function syncChanged(result) {
  return !!result && (result.added + result.updated + result.reclassified + result.removed) > 0;
}

function syncNotify(brand, result) {
  if (!syncChanged(result)) return;
  window.dispatchEvent(new CustomEvent("collab:data", {
    detail: { brand, added: result.added, updated: result.updated, reclassified: result.reclassified, removed: result.removed, thumbs: result.thumbs }
  }));
}

let syncSeq = 0;
const syncApplied = {};

function syncApplyCached(brand, cached) {
  if (!cached) return null;
  const valid = validateRows(cached.rows, 0);
  if (!valid.ok) return null;
  const result = syncApply(brand, valid.rows, null, new Set(cached.excluded || []), valid.rows);
  if (result) {
    window.ARCHIVE_PREVIEW.meta[brand].syncedVersion = cached.version;
    window.ARCHIVE_PREVIEW.meta[brand].syncedFromCache = true;
  }
  return result;
}

// A version check that ends without new rows still tells visitors the archive is
// current, so the footer can show when the last successful check happened.
function syncStampCurrent(brand, version) {
  const meta = window.ARCHIVE_PREVIEW && window.ARCHIVE_PREVIEW.meta;
  if (meta && meta[brand]) {
    Object.assign(meta[brand], { syncedVersion: version, syncedAt: new Date().toISOString() });
  }
  window.dispatchEvent(new CustomEvent("collab:sync", { detail: { brand, version, status: "current" } }));
}

async function syncBrand(brand, stored, seq) {
  const source = SYNC_SOURCES[brand];
  const data = window.ARCHIVE_PREVIEW;
  const baseCount = (data[brand] || []).length;
  const cached = stored[brand];
  const cachedResult = syncApplyCached(brand, cached);
  if (cachedResult) syncNotify(brand, cachedResult);

  let versionInfo;
  try {
    versionInfo = await syncFetchJSON(source.version, 8000, { etag: cached && cached.versionEtag });
  } catch {
    return { brand, status: "offline", lastGood: !!cached, version: cached && cached.version };
  }
  if (versionInfo.notModified) {
    syncStampCurrent(brand, cached.version);
    return { brand, status: "current", version: cached.version };
  }
  const version = versionInfo.data && versionInfo.data.version;
  if (!version) return { brand, status: "no-version" };
  if (cached && cached.version === version) {
    await syncCacheSet(brand, Object.assign({}, cached, { versionEtag: versionInfo.etag }));
    syncStampCurrent(brand, version);
    return { brand, status: "current", version };
  }

  let snapshot;
  try {
    snapshot = await syncFetchJSON(source.snapshot(version), 30000);
  } catch {
    return { brand, status: "snapshot-failed", version, lastGood: !!cached };
  }
  const projected = source.project(snapshot.data);
  const snapshotVersion = snapshot.data && snapshot.data.version;
  if (snapshotVersion && snapshotVersion !== version) {
    // The snapshot body must be the one the version file advertised, otherwise a
    // stale or half-published snapshot would be merged under a new version.
    return { brand, status: "version-mismatch", version, snapshotVersion };
  }
  const valid = validateRows(projected, baseCount, { allowGrowth: true });
  if (!valid.ok) return { brand, status: "invalid", version, reason: valid.reason, count: projected.length };
  if (seq < (syncApplied[brand] || 0)) return { brand, status: "stale", version };

  const excluded = new Set(source.excludable ? snapshot.data.excluded || [] : []);
  const sourceById = new Map((snapshot.data.catalog || []).map(item => [item.id, item]));
  await syncCacheSet(brand, { version, versionEtag: versionInfo.etag, savedAt: Date.now(), rows: valid.rows, excluded: [...excluded] });

  syncApplied[brand] = seq;
  const result = syncApply(brand, valid.rows, sourceById, excluded, cached && cached.rows);
  if (!result) return { brand, status: "no-target", version };
  syncNotify(brand, result);
  Object.assign(window.ARCHIVE_PREVIEW.meta[brand], {
    syncedVersion: version,
    syncedAt: new Date().toISOString(),
    syncedFromCache: false,
    syncedDuplicates: valid.duplicates,
    syncedClassifySkipped: result.classifySkipped,
    syncedGrown: !!valid.grown
  });
  window.dispatchEvent(new CustomEvent("collab:sync", { detail: { brand, version, status: "synced" } }));
  return {
    brand, status: "synced", version, count: valid.rows.length, grown: !!valid.grown,
    added: result.added, updated: result.updated, reclassified: result.reclassified, removed: result.removed,
    duplicates: valid.duplicates, classifySkipped: result.classifySkipped
  };
}

async function syncSources() {
  const seq = ++syncSeq;
  const stored = {};
  for (const brand of Object.keys(SYNC_SOURCES)) stored[brand] = await syncCacheGet(brand);
  const results = [];
  // 원본별 실패를 독립적으로 처리한다.
  for (const brand of Object.keys(SYNC_SOURCES)) {
    try {
      results.push(await syncBrand(brand, stored, seq));
    } catch (error) {
      results.push({ brand, status: "error", message: String((error && error.message) || error).slice(0, 120) });
    }
  }
  return results;
}

async function syncCachedOnly() {
  const results = [];
  for (const brand of Object.keys(SYNC_SOURCES)) {
    const cached = await syncCacheGet(brand);
    const result = syncApplyCached(brand, cached);
    if (result) syncNotify(brand, result);
    results.push({ brand, status: result ? "cache" : "none", version: cached && cached.version });
  }
  return results;
}

let syncInflight = null;

async function syncRun(options = {}) {
  if (syncInflight) return syncInflight;
  syncInflight = (async () => {
    let results = null;
    const canLock = typeof navigator !== "undefined" && navigator.locks && navigator.locks.request;
    if (canLock && !options.ignoreLock) {
      try {
        await navigator.locks.request(SYNC_LOCK, { ifAvailable: true }, async lock => {
          if (!lock) return;
          results = await syncSources();
        });
      } catch {}
      // 다른 탭이 동기화 중이면 네트워크를 중복 사용하지 않고 캐시만 반영한다.
      if (!results) results = await syncCachedOnly();
    } else {
      results = await syncSources();
    }
    window.__collabSyncResult = results;
    const changed = results.some(r => r.status === "synced" && (r.added + r.updated + r.reclassified + r.removed) > 0);
    if (changed) syncBroadcast({ type: "synced", at: Date.now() });
    return results;
  })().finally(() => { syncInflight = null; });
  return syncInflight;
}

let syncChannel = null;
function syncBroadcast(message) {
  try {
    if (!syncChannel && typeof BroadcastChannel !== "undefined") syncChannel = new BroadcastChannel(SYNC_CHANNEL);
    if (syncChannel) syncChannel.postMessage(message);
  } catch {}
}
function syncListen() {
  try {
    if (typeof BroadcastChannel === "undefined") return;
    if (!syncChannel) syncChannel = new BroadcastChannel(SYNC_CHANNEL);
    syncChannel.addEventListener("message", event => {
      if (event.data && event.data.type === "synced") syncCachedOnly().catch(() => {});
    });
  } catch {}
}

function syncAllowed(reason) {
  const params = new URLSearchParams(location.search);
  if (params.get("nosync") === "1") return false;
  if (params.get("sync") === "1") return true;
  if (navigator.webdriver) return false;
  if (navigator.onLine === false) return false;
  const connection = navigator.connection || {};
  if (connection.saveData || /^(slow-)?2g$/.test(connection.effectiveType || "")) return false;
  if (reason === "force") return true;
  try {
    const last = Number(localStorage.getItem("collab.sync.checkedAt") || 0);
    if (Date.now() - last < SYNC_THROTTLE) return false;
    localStorage.setItem("collab.sync.checkedAt", String(Date.now()));
  } catch {}
  return true;
}

function syncTick(reason) {
  if (!syncAllowed(reason)) return Promise.resolve([]);
  return syncRun().catch(() => []);
}

function syncSchedule() {
  const start = () => setTimeout(() => { syncTick("idle").catch(() => {}); }, 1200);
  if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 4000 });
  else setTimeout(start, 2600);
}

if (typeof window !== "undefined") {
  window.CollabSync = {
    projectIka, projectTfu, mergeRows, syncValid, validateRows, deriveTab, applyExclusions,
    syncHashtags, syncDesc, syncEra, SYNC_MUTABLE,
    syncRun, syncTick, syncCachedOnly, syncStampCurrent
  };
}
if (typeof document !== "undefined") {
  const boot = () => {
    if (!window.ARCHIVE_PREVIEW) {
      window.addEventListener("collab:archive", boot, { once: true });
      return;
    }
    syncListen();
    syncSchedule();
    // A tab left open must still notice a source update, not only when it is
    // re-focused. The throttle inside syncAllowed keeps this to one small
    // version check per minute.
    setInterval(() => { syncTick("interval").catch(() => {}); }, SYNC_HEARTBEAT);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncTick("visible").catch(() => {});
  });
  window.addEventListener("online", () => syncTick("online").catch(() => {}));
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { projectIka, projectTfu, mergeRows, validateRows, syncValid, deriveTab, applyExclusions, syncApply, syncHashtags, syncDesc, syncEra, syncStampCurrent, SYNC_MUTABLE, SYNC_THROTTLE, SYNC_HEARTBEAT, SYNC_MAX_REBUILD, GROUPS, BUCKET_TABS };
}

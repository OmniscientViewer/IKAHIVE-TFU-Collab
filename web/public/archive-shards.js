"use strict";
// The archive arrives per site, per tab, as 1,200-row chunks whose names carry
// the content hash, so a cached chunk can never answer for newer data. The index
// is the only mutable file; everything it names is immutable.
//
// The first paint waits for one chunk. The rest of the current site is read
// while the browser is idle, a search or a site-wide filter pulls it in at once,
// and a response that belongs to a request we already replaced is dropped so a
// late chunk can never overwrite a newer view.
(() => {
  if (window.CollabArchive) return;
  const INDEX = "archive/index.json";
  const CHUNK = 1200;
  const MAX_PARALLEL = 4;
  const rows = { ika: [], tfu: [] };
  const seen = { ika: new Set(), tfu: new Set() };
  const loaded = new Set();
  const waiting = new Map();
  let index = null;
  let ready = null;
  let resolveReady;
  let queued = 0;
  const listeners = new Set();

  // app.js knows which archive the URL opened; the first chunk waits for it.
  const target = { site: "ika", tab: "contents" };
  const emit = (type) => {
    for (const fn of listeners) {
      try { fn(type); } catch {}
    }
  };

  function store(site, chunkRows) {
    // The publisher sync replaces the array it merges into, so the list and the
    // id set are re-read here rather than captured once at boot.
    const list = (window.ARCHIVE_PREVIEW && Array.isArray(window.ARCHIVE_PREVIEW[site]) && window.ARCHIVE_PREVIEW[site]) || rows[site];
    if (list !== rows[site]) {
      rows[site] = list;
      seen[site] = new Set(list.map((row) => row.id));
    }
    const map = seen[site];
    let added = 0;
    for (const row of chunkRows) {
      if (!row || !row.id || map.has(row.id)) continue;
      map.add(row.id);
      list.push(row);
      added += 1;
    }
    return added;
  }

  function adopt(indexData) {
    // A publisher sync writes into ARCHIVE_PREVIEW directly; the object identity
    // has to stay stable so those rows are never replaced by an older chunk.
    const preview = window.ARCHIVE_PREVIEW || (window.ARCHIVE_PREVIEW = {});
    preview.ika = rows.ika;
    preview.tfu = rows.tfu;
    preview.meta = Object.assign({}, indexData.meta || {}, preview.meta || {});
    return preview;
  }

  function chunkList(site, tab) {
    const entry = index && index.sites && index.sites[site];
    if (!entry) return [];
    return entry.chunks.filter((chunk) => chunk.tab === tab);
  }

  function readChunk(chunk) {
    if (loaded.has(chunk.file)) return Promise.resolve(0);
    if (waiting.has(chunk.file)) return waiting.get(chunk.file);
    const task = fetch(chunk.file, { credentials: "omit" })
      .then((response) => {
        if (!response.ok) throw new Error(`Shard HTTP ${response.status}`);
        return response.json();
      })
      .then((payload) => {
        if (!Array.isArray(payload)) throw new Error("Shard is not a list");
        const site = chunk.site;
        // A newer index means every older response is stale, even if it arrives
        // last.
        if (!index || chunk.file.indexOf(index.version) < 0) return 0;
        loaded.add(chunk.file);
        const added = store(site, payload);
        if (added) emit("rows");
        return added;
      })
      .catch(() => 0)
      .finally(() => waiting.delete(chunk.file));
    waiting.set(chunk.file, task);
    return task;
  }

  async function readAll(chunks, parallel) {
    const queue = chunks.slice();
    let running = 0;
    await new Promise((resolve) => {
      const pump = () => {
        if (!queue.length && !running) return resolve();
        while (running < parallel && queue.length) {
          const chunk = queue.shift();
          running += 1;
          readChunk(chunk).finally(() => {
            running -= 1;
            pump();
          });
        }
      };
      pump();
    });
  }

  // The first paint waits for one chunk only; the rest of the tab follows.
  async function ensureFirst(site, tab) {
    if (!index) return;
    const chunk = chunkList(site, tab)[0];
    if (chunk) await readChunk(chunk);
  }

  function ensure(site, tab) {
    if (!index) return Promise.resolve();
    const list = chunkList(site, tab);
    const fresh = list.filter((chunk) => !loaded.has(chunk.file));
    if (!fresh.length) return Promise.resolve();
    queued += 1;
    return readAll(fresh, MAX_PARALLEL).finally(() => { queued -= 1; });
  }

  function ensureSite(site) {
    if (!index) return Promise.resolve();
    const entry = index.sites[site];
    if (!entry) return Promise.resolve();
    const tabs = [...new Set(entry.chunks.map((chunk) => chunk.tab))];
    return Promise.all(tabs.map((tab) => ensure(site, tab)));
  }

  function prefetchIdle(site) {
    const run = () => { ensureSite(site).catch(() => {}); };
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 1200);
  }

  const api = {
    rows,
    ensure,
    ensureFirst,
    ensureSite,
    prefetchIdle,
    get busy() { return queued > 0 || waiting.size > 0; },
    get version() { return index && index.version; },
    get counts() { return (index && index.sites) || {}; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // The first chunk follows the archive the page opened with.
    hint(site, tab) {
      if (site === "ika" || site === "tfu") target.site = site;
      if (tab) target.tab = tab;
    },
    ready() { return ready; },
  };
  window.CollabArchive = api;

  ready = new Promise((resolve) => { resolveReady = resolve; })
    .then(async () => {
      if (!index) return;
      const site = target.site;
      const tab = target.tab;
      await ensureFirst(site, tab);
      // The other tab rows of this site follow during idle time, never instead
      // of the first paint.
      prefetchIdle(site);
    });

  fetch(INDEX, { credentials: "omit", cache: "no-cache" })
    .then((response) => {
      if (!response.ok) throw new Error(`Index HTTP ${response.status}`);
      return response.json();
    })
    .then((payload) => {
      if (!payload || !payload.sites) throw new Error("Index is empty");
      index = payload;
      adopt(payload);
      resolveReady();
      document.dispatchEvent(new Event("collab:archive"));
    })
    .catch(() => {
      // No chunks: the publisher snapshot is the only source left, and sync.js
      // fills the archive from it.
      resolveReady();
      document.dispatchEvent(new Event("collab:archive"));
    });
})();

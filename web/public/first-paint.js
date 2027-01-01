"use strict";
// Last-good first page: the full data.js is parsed asynchronously, so restore the
// previous render before it arrives. app.js replaces this view once data is ready.
(() => {
  if (window.ARCHIVE_PREVIEW) return;
  const KEY = "collab.firstpage.v2";
  let cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { cache = {}; }
  const site = (() => {
    try {
      const params = new URLSearchParams(location.search);
      const requested = params.get("site");
      if (requested === "ika" || requested === "tfu") return requested;
      return localStorage.getItem("collab.archive") === "tfu" ? "tfu" : "ika";
    } catch { return "ika"; }
  })();
  const saved = cache && cache[site];

  // No usable first page: keep the card footprint on screen while data.js parses.
  // With a saved page we render it immediately and never show a skeleton.
  const showSkeleton = () => {
    const grid = document.querySelector("#content-grid");
    if (!grid || grid.children.length) return;
    const el = (tag, cls) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      return node;
    };
    grid.className = "video-grid is-skeleton";
    grid.setAttribute("aria-busy", "true");
    for (let i = 0; i < 6; i += 1) {
      const card = el("div", "video-card skeleton-card");
      card.setAttribute("aria-hidden", "true");
      const thumb = el("div", "thumb");
      thumb.append(el("span", "skeleton-glow"));
      const info = el("div", "card-info");
      const title = el("div", "skeleton-title");
      title.append(el("span", "skeleton-line"), el("span", "skeleton-line is-short"));
      const meta = el("span", "skeleton-line skeleton-meta");
      info.append(title, meta);
      card.append(thumb, info);
      grid.append(card);
    }
  };

  if (!saved || !saved.html || !saved.html.grid) {
    showSkeleton();
    return;
  }

  const html = (selector, value) => {
    const node = document.querySelector(selector);
    if (node && typeof value === "string") node.innerHTML = value;
  };
  const text = (selector, value) => {
    const node = document.querySelector(selector);
    if (node && typeof value === "string") node.textContent = value;
  };

  document.body.dataset.site = site;
  html("#hero", saved.html.hero);
  html("#members", saved.html.members);
  html("#primary-nav", saved.html.nav);
  html("#filters", saved.html.filters);
  html("#facets", saved.html.facets);
  html("#content-grid", saved.html.grid);
  html("#pagination", saved.html.pager);
  const members = document.querySelector("#members-section");
  if (members) members.hidden = !!saved.membersHidden;
  text("#result-count", saved.text && saved.text.count);
  text("#section-title", saved.text && saved.text.title);
  text("#brand-subtitle", saved.text && saved.text.subtitle);
  text("#footer-brand", saved.text && saved.text.footerBrand);
  text("#footer-status", saved.text && saved.text.footerStatus);

  window.CollabFirstRows = Array.isArray(saved.rows) ? saved.rows : [];
  window.CollabFirstState = saved.state || null;

  const grid = document.querySelector("#content-grid");
  if (grid) {
    grid.classList.add("is-first-paint");
    grid.querySelectorAll("a.video-card").forEach(card => {
      try {
        const url = new URL(card.href, location.href);
        const id = url.searchParams.get("v")
          || (url.pathname.match(/\/shorts\/([\w-]+)/) || [])[1]
          || (url.hostname === "youtu.be" ? url.pathname.slice(1) : null);
        if (id) card.dataset.firstId = id;
      } catch {}
    });
    grid.addEventListener("click", event => {
      const card = event.target.closest && event.target.closest("a.video-card[data-first-id]");
      if (!card) return;
      const row = window.CollabFirstRows.find(item => item.id === card.dataset.firstId);
      if (!row || row.tab === "notice") return;
      event.preventDefault();
      if (window.CollabPlayer && window.CollabPlayer.open) window.CollabPlayer.open(row);
      else window.__collabFirstOpen = row;
    });
  }
  document.documentElement.dataset.firstPaint = "1";
})();

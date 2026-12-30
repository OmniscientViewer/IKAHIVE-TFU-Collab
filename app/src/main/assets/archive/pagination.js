"use strict";
(function (root) {
  const PAGE_SIZE = 8;
  function pageWindow(count, requestedPage, size = PAGE_SIZE) {
    const total = Math.max(0, Math.floor(Number(count) || 0));
    const perPage = Math.max(1, Math.floor(Number(size) || PAGE_SIZE));
    const pages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(pages, Math.max(1, Math.floor(Number(requestedPage) || 1)));
    const start = (page - 1) * perPage;
    return {page, pages, start, end: Math.min(total, start + perPage)};
  }
  function pageItems(page, pages) {
    if (pages <= 7) return Array.from({length: pages}, (_, i) => i + 1);
    const selected = new Set([1, pages, page - 1, page, page + 1]);
    if (page <= 4) [2, 3, 4, 5].forEach(n => selected.add(n));
    if (page >= pages - 3) [pages - 4, pages - 3, pages - 2, pages - 1].forEach(n => selected.add(n));
    const numbers = [...selected].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
    const items = [];
    numbers.forEach((n, i) => {
      if (i && n - numbers[i - 1] > 1) items.push("…");
      items.push(n);
    });
    return items;
  }
  const api = Object.freeze({PAGE_SIZE, pageWindow, pageItems});
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArchivePagination = api;
})(globalThis);

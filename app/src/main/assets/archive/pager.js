"use strict";
// 두 아카이브 페이지를 좌우로 넘기는 셸.
// 각 페이지는 자기 문서(iframe)에서 돌아가므로 검색·필터·메뉴·스크롤 위치가 서로 섞이지 않는다.
// 페이지 안의 가로 스크롤, 재생 화면, 진행바 드래그는 건드리지 않고 그쪽 제스처로 넘긴다.
(() => {
  const track = document.getElementById("collab-track");
  const indicator = document.getElementById("collab-indicator");
  const frames = [...document.querySelectorAll(".pager-page iframe")];
  const tabs = indicator ? [...indicator.querySelectorAll("[role=tab]")] : [];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const GESTURE = { START: 10, RATIO: 1.15, COMMIT_RATIO: 0.22, COMMIT_MIN: 56, FLICK_MIN: 48, FLICK_VX: 0.35, EDGE: 0.32 };
  const last = Math.max(0, frames.length - 1);
  let index = 0;

  // 스와이프 판정: 충분히 끌었거나 빠르게 튕겼을 때만 페이지를 넘긴다.
  function resolveSwipe(dx, width, vx) {
    if (!Number.isFinite(dx) || !Number.isFinite(width) || width <= 0) return 0;
    const far = Math.abs(dx) >= Math.max(GESTURE.COMMIT_MIN, width * GESTURE.COMMIT_RATIO);
    const flick = Math.abs(dx) >= GESTURE.FLICK_MIN && Math.abs(vx || 0) >= GESTURE.FLICK_VX;
    if (!far && !flick) return 0;
    return dx < 0 ? 1 : -1;
  }

  function pageWidth() {
    const rect = typeof track.getBoundingClientRect === "function" ? track.getBoundingClientRect() : null;
    const measured = track.clientWidth || (rect && rect.width);
    return measured > 0 ? measured : window.innerWidth;
  }

  function paint(offset) {
    // Pixel offsets are tied to the viewport, not to a percentage of a flex
    // track whose width can include the second page on some WebViews.
    track.style.transform = `translate3d(${-index * pageWidth() + offset}px,0,0)`;
  }

  function syncTabs() {
    for (const tab of tabs) {
      const own = Number(tab.dataset.page) === index;
      tab.setAttribute("aria-selected", String(own));
      tab.tabIndex = own ? 0 : -1;
    }
  }

  function ensure(frame) {
    if (!frame) return;
    const src = frame.dataset.src;
    if (!src || frame.src) return;
    frame.src = src;
    frame.removeAttribute("data-src");
  }

  let watchOpen = false;
  function setWatchOpen(source, open) {
    if (!frames[index] || frames[index].contentWindow !== source) return false;
    watchOpen = Boolean(open);
    if (indicator) indicator.hidden = watchOpen;
    if (watchOpen) { track.classList.remove("is-dragging"); paint(0); }
    return true;
  }
  function setIndex(next, { animate = true } = {}) {
    if (watchOpen && next !== index) return;
    index = Math.min(last, Math.max(0, Math.round(next)));
    ensure(frames[index]);
    const still = !animate || reduced.matches;
    track.classList.toggle("is-dragging", still);
    paint(0);
    if (still) requestAnimationFrame(() => track.classList.remove("is-dragging"));
    syncTabs();
  }

  function start(pageX, pageY, target) {
    if (watchOpen || blocked(target)) return null;
    return { x: pageX, y: pageY, dx: 0, axis: null, moved: 0, time: performance.now(), vx: 0 };
  }

  function blocked(node) {
    const el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el || !el.closest) return true;
    if (el.closest("dialog[open], [data-pager-block]")) return true;
    if (el.closest("input, select, textarea, video, audio, [contenteditable=true]")) return true;
    const view = el.ownerDocument && el.ownerDocument.defaultView;
    if (!view) return true;
    for (let n = el; n && n !== el.ownerDocument.body; n = n.parentElement) {
      const style = view.getComputedStyle(n);
      if (/(auto|scroll)/.test(style.overflowX) && n.scrollWidth > n.clientWidth + 2) return true;
    }
    return false;
  }

  function move(gesture, pageX, pageY) {
    if (!gesture) return;
    const dx = pageX - gesture.x;
    const dy = pageY - gesture.y;
    if (gesture.axis === null) {
      if (Math.abs(dx) < GESTURE.START && Math.abs(dy) < GESTURE.START) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) * GESTURE.RATIO ? "x" : "y";
      if (gesture.axis === "x") track.classList.add("is-dragging");
    }
    if (gesture.axis !== "x") return;
    const now = performance.now();
    const elapsed = Math.max(1, now - gesture.time);
    gesture.vx = (pageX - gesture.moved) / elapsed;
    gesture.moved = pageX;
    gesture.time = now;
    gesture.dx = dx;
    const beyond = (index === 0 && dx > 0) || (index === last && dx < 0);
    paint(dx * (beyond ? GESTURE.EDGE : 1));
  }

  function end(gesture) {
    if (!gesture || gesture.axis !== "x") {
      track.classList.remove("is-dragging");
      paint(0);
      return;
    }
    const step = resolveSwipe(gesture.dx, pageWidth(), gesture.vx);
    setIndex(index + step, { animate: true });
  }

  function attach(frame) {
    let doc = null;
    try { doc = frame.contentDocument; } catch { doc = null; }
    if (!doc || doc.__collabPagerAttached) return;
    doc.__collabPagerAttached = true;
    const passive = { passive: true };
    let gesture = null;
    doc.addEventListener("touchstart", event => {
      const touch = event.touches[0];
      gesture = touch ? start(touch.clientX, touch.clientY, event.target) : null;
    }, passive);
    doc.addEventListener("touchmove", event => {
      const touch = event.touches[0];
      if (!touch || !gesture) return;
      move(gesture, touch.clientX, touch.clientY);
      // A passive horizontal gesture is also Chrome's back-navigation gesture.
      // Once the pager owns the axis, keep the browser from leaving the page.
      if (gesture.axis === "x" && event.cancelable) event.preventDefault();
    }, { passive: false });
    doc.addEventListener("touchend", () => { end(gesture); gesture = null; }, passive);
    doc.addEventListener("touchcancel", () => { end(gesture); gesture = null; }, passive);
    // 마우스는 데스크톱 확인용이다. 모바일 제스처 판정과 같은 규칙을 쓴다.
    let pressed = false;
    doc.addEventListener("mousedown", event => {
      if (event.button !== 0) return;
      gesture = start(event.clientX, event.clientY, event.target);
      pressed = !!gesture;
    });
    doc.addEventListener("mousemove", event => {
      if (pressed && gesture) move(gesture, event.clientX, event.clientY);
    });
    doc.addEventListener("mouseup", () => {
      if (pressed) end(gesture);
      pressed = false;
      gesture = null;
    });
    doc.addEventListener("mouseleave", () => {
      if (pressed) end(gesture);
      pressed = false;
      gesture = null;
    });
  }

  function attachAll() {
    for (const frame of frames) attach(frame);
  }

  // 뒤로 가기: 열린 재생·사진 화면을 먼저 닫고, 그다음 첫 페이지로 돌아간다.
  function playerApi() {
    const frame = frames[index];
    try { return frame && frame.contentWindow && frame.contentWindow.CollabPlayer; } catch { return null; }
  }

  // 네이티브 셸은 재생 화면의 방향을 묻는다. 쇼츠는 세로, 나머지는 가로.
  function watchMode() {
    const player = playerApi();
    try { return player && player.watchMode ? player.watchMode() : "auto-landscape"; } catch { return "auto-landscape"; }
  }

  function rememberOrientation(mode) {
    const player = playerApi();
    try { return player && player.rememberOrientation ? player.rememberOrientation(mode) : false; } catch { return false; }
  }

  function back() {
    const frame = frames[index];
    let doc = null;
    try { doc = frame && frame.contentDocument; } catch { doc = null; }
    const dialog = doc && doc.querySelector("dialog[open]");
    if (dialog) {
      const player = playerApi();
      if (player && player.close) player.close(); else dialog.close();
      return true;
    }
    if (index !== 0) { setIndex(0); return true; }
    return false;
  }

  for (const tab of tabs) tab.addEventListener("click", () => setIndex(Number(tab.dataset.page)));
  for (const frame of frames) frame.addEventListener("load", () => { const page = frame.closest(".pager-page"); if (page) page.classList.add("is-loaded"); if (frame === frames[index]) setWatchOpen(frame.contentWindow, false); attach(frame); });
  let resizeFrame = 0;
  function repaintAfterResize() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => paint(0));
  }
  window.addEventListener("resize", repaintAfterResize);
  window.addEventListener("orientationchange", repaintAfterResize);
  window.CollabPager = { index: () => index, go: setIndex, back, attach: attachAll, resolveSwipe, watchMode, rememberOrientation, setWatchOpen };
  setIndex(0, { animate: false });
  attachAll();
  // Warm the second archive only after the first page has settled, so startup
  // parses one catalog and a first swipe still loads on demand.
  let warmed = false;
  const warm = () => { if (!warmed) { warmed = true; ensure(frames[1]); } };
  const scheduleWarm = () => {
    if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 2000 });
    else warm();
  };
  if (frames[0]) frames[0].addEventListener("load", () => setTimeout(scheduleWarm, 3500), { once: true });
  else setTimeout(scheduleWarm, 3500);
})();

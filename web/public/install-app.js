"use strict";
(() => {
  const button = document.getElementById("install-app");
  const guide = document.getElementById("install-guide");
  const standalone = window.matchMedia("(display-mode: standalone)");
  let pendingPrompt = null;
  let installed = false;
  const sync = () => { button.hidden = installed || standalone.matches || navigator.standalone === true; };
  sync();
  standalone.addEventListener?.("change", sync);
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    pendingPrompt = event;
    sync();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    pendingPrompt = null;
    sync();
    if (guide.open) guide.close();
  });
  button.addEventListener("click", async () => {
    if (!pendingPrompt) {
      guide.showModal();
      return;
    }
    const prompt = pendingPrompt;
    pendingPrompt = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") { installed = true; sync(); }
    } catch {
      guide.showModal();
    }
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(error =>
      console.warn("Web app offline cache unavailable", error)
    );
  }
})();

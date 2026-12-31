"use strict";
// 앱은 두 아카이브를 각각 독립 페이지로 연다. ?embed=1&site=… 로 들어오면 그 사이트에
// 고정되고 사이트 전환 버튼을 감춘다. 일반 방문자는 지금처럼 두 사이트를 오간다.
(() => {
  const SITES = ["ika", "tfu"];
  const GROUP = { ika: "ALL", tfu: "USPEER" };

  function resolve(search, stored) {
    let params;
    try {
      params = new URLSearchParams(search || "");
    } catch {
      params = new URLSearchParams();
    }
    const embed = params.get("embed") === "1";
    const requested = params.get("site");
    const site = SITES.includes(requested) ? requested : (stored === "tfu" ? "tfu" : "ika");
    return { site, group: GROUP[site], embed, locked: embed };
  }

  window.CollabEmbed = { resolve, sites: SITES.slice() };
})();

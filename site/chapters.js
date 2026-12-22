"use strict";

// Keep the five story screens in the document. Open optional views at the
// current observation, and return to the same camera and scroll position.
(() => {
  // At phone widths the two actions must share a line above the globe.
  const compact = matchMedia("(max-width: 759px) and (min-height: 491px)");
  function placeShortcut() {
    if (compact.matches) $("sameYear").after($("wildJump"));
    else $("pointPanel").after($("wildJump"));
  }
  compact.addEventListener("change", placeShortcut);
  placeShortcut();

  const guide = $("fieldGuide");
  const tabs = [...guide.querySelectorAll(".atlasTabs a")];
  const hashes = new Set(tabs.map(a => a.hash));
  let last = "#calendar", returnTo = "";

  function showPanel(hash) {
    const wildlife = hash === "#bear" || hash === "#dayPair";
    for (const name of ["calendar", "analysis", "survey"])
      $(name).hidden = hash !== "#" + name;
    $("bear").hidden = !wildlife;
    $("habitat").hidden = hash !== "#bear";
    $("dayPair").hidden = hash !== "#dayPair";
    for (const link of tabs) {
      if (link.hash === hash) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    last = hash;
    clearTip();
    if (!guide.open) {
      stop();
      guide.append(tip);
      guide.showModal();
      guide.dispatchEvent(new Event("atlas-open"));
    }
    guide.scrollTop = 0;
  }

  function open(hash) {
    if (!guide.open) {
      returnTo = location.hash;
      history.pushState(null, "", hash);
    } else history.replaceState(null, "", hash);
    showPanel(hash);
  }
  function close() {
    if (hashes.has(location.hash)) {
      history.replaceState(null, "", returnTo || location.pathname + location.search);
    }
    if (guide.open) guide.close();
    clearTip();
    document.body.append(tip);
  }

  $("openAtlas").onclick = () => open(last);
  $("closeAtlas").onclick = close;
  guide.addEventListener("cancel", event => {
    event.preventDefault();
    close();
  });
  guide.addEventListener("scroll", clearTip, { passive: true });
  guide.addEventListener("click", event => {
    if (event.target === guide) close();
  });
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || event.button !== 0) return;
    if (hashes.has(link.hash)) {
      event.preventDefault();
      open(link.hash);
    } else if (guide.open && guide.contains(link)) {
      close();
    }
  });
  function route() {
    if (hashes.has(location.hash)) showPanel(location.hash);
    else {
      if (guide.open) close();
      returnTo = location.hash;
    }
  }
  window.addEventListener("hashchange", route);
  route();
})();

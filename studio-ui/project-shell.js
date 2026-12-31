(() => {
  const entry = document.currentScript;
  if (!entry) return;
  import(new URL('kangxi-views.js', entry.src).href).catch(() => {});
  if (window.top !== window) return;

  const home = new URL("../", entry.src);
  const studioUrl = home.href;
  const mode = entry.dataset.studioProjectShell;
  const position = entry.dataset.studioProjectPosition || "end";
  const sheets = Array.from(document.querySelectorAll("link[data-studio-project-styles]"), link => ({
    name: link.dataset.studioProjectStyles,
    href: link.href,
  }));
  const homeMarker = "data-studio-project-home";
  let previousRoot;
  let previousBody;

  function isHomeLink(link) {
    if (link.hasAttribute(homeMarker)) return true;
    const href = link.getAttribute("href");
    if (!href) return false;
    try {
      const url = new URL(href, link.baseURI);
      return url.origin === home.origin &&
        (url.pathname === home.pathname || url.pathname === home.pathname + "index.html");
    } catch {
      return false;
    }
  }

  function sync() {
    const { documentElement: root, head, body } = document;
    if (root !== previousRoot || body !== previousBody) {
      observer.disconnect();
      observer.observe(document, { childList: true });
      if (root) observer.observe(root, { childList: true });
      if (body) observer.observe(body, { childList: true });
      previousRoot = root;
      previousBody = body;
    }
    if (!head || !body) return;

    for (const { name, href } of sheets) {
      if (head.querySelector(`link[data-studio-project-styles="${name}"]`)) continue;
      const sheet = document.createElement("link");
      sheet.rel = "stylesheet";
      sheet.href = href;
      sheet.referrerPolicy = "no-referrer";
      sheet.dataset.studioProjectStyles = name;
      head.append(sheet);
    }

    const nativeHome = Array.from(body.querySelectorAll(
      "a[" + homeMarker + "], #return-studio, header a[href], nav a[href]"
    )).find(link => !link.closest("[hidden], [data-studio-project-dock]") && isHomeLink(link));
    const dock = body.querySelector("[data-studio-project-dock]");
    if (nativeHome) {
      nativeHome.setAttribute(homeMarker, nativeHome.getAttribute(homeMarker) || "existing");
      dock?.remove();
      return;
    }
    if (dock || mode === "existing") return;

    const isEnglish = /^en(?:-|$)/i.test(root.lang);
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", isEnglish ? "Studio navigation" : "Studio 導覽");
    nav.dataset.studioProjectDock = position;
    const back = document.createElement("a");
    back.href = studioUrl;
    back.referrerPolicy = "no-referrer";
    back.setAttribute(homeMarker, "return");
    back.setAttribute("aria-label", isEnglish ? "Back to Sam’s Research Studio" : "返回 sam’s research studio 首頁");
    const compact = position === "center" || position === "below-end";
    back.textContent = compact ? "Studio" : isEnglish ? "Back to Studio" : "返回 Studio";
    nav.append(back);
    body.prepend(nav);
  }

  // These projects keep the Document but replace its body (or all its
  // children) after loading. Observe direct children, never the game tree.
  const observer = new MutationObserver(sync);
  sync();
})();

/**
 * CONNECT OS — macOS Safari Browser (Live Websites via Proxy/Direct, YouTube Player & Search, Free DuckDuckGo Search)
 */
import { apiRequest, getToken } from "../api.js";
import { pushNotification } from "../state.js";
import { SF } from "../sf-icons.js";
import { launchApp } from "./registry.js";

const DEFAULT_FAVORITES = [
  { title: "YouTube", url: "https://www.youtube.com", badge: "▶", bg: "linear-gradient(135deg,#ef4444,#b91c1c)" },
  { title: "Wikipedia", url: "https://en.wikipedia.org/wiki/Macintosh", badge: "W", bg: "linear-gradient(135deg,#64748b,#334155)" },
  { title: "GitHub", url: "https://github.com/trending", badge: "GH", bg: "linear-gradient(135deg,#1e293b,#090d16)" },
  { title: "Hacker News", url: "https://news.ycombinator.com", badge: "Y", bg: "linear-gradient(135deg,#f97316,#ea580c)" },
  { title: "MDN Docs", url: "https://developer.mozilla.org/en-US/", badge: "M", bg: "linear-gradient(135deg,#3b82f6,#1d4ed8)" },
  { title: "Archive.org", url: "https://archive.org", badge: "A", bg: "linear-gradient(135deg,#475569,#1e293b)" },
  { title: "Apple", url: "https://www.apple.com", badge: "", bg: "linear-gradient(135deg,#0f172a,#334155)" },
  { title: "DuckDuckGo", url: "https://duckduckgo.com", badge: "D", bg: "linear-gradient(135deg,#fb923c,#dc2626)" },
];

function extractYouTubeVideoId(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host.includes("youtube.com")) {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/")[2];
      if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2];
    }
  } catch {}
  return null;
}

function isYouTubeDomain(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === "youtube.com" || h.endsWith(".youtube.com") || h === "youtu.be";
  } catch {
    return false;
  }
}

export function mountWebBrowser(container, winObj, launchArgs = {}) {
  let tabs = [
    {
      id: 1,
      title: "Start Page",
      url: "safari://start",
      history: ["safari://start"],
      hIdx: 0,
      mode: "home", // home | search | youtube | proxy | frame
      searchData: null,
      ytData: null,
      ytVideo: null,
    },
  ];
  let activeTabId = 1;
  let tabSeq = 2;
  let bookmarks = [];
  let historyList = [];

  container.innerHTML = `
    <div class="app-shell">
      <div class="safari-toolbar">
        <div class="d-flex align-items-center gap-1">
          <button class="cos-btn-ghost px-2" id="wb-back" title="Back">${SF.back(14)}</button>
          <button class="cos-btn-ghost px-2" id="wb-fwd" title="Forward">${SF.forward(14)}</button>
          <button class="cos-btn-ghost px-2" id="wb-home" title="Start Page">${SF.home(14)}</button>
        </div>

        <form id="wb-url-form" class="safari-url-pill">
          <span class="text-secondary" title="Secure Search">${SF.search(13)}</span>
          <input type="text" id="wb-url-input" class="safari-url-input" placeholder="Search or enter website name" autocomplete="off" />
          <button type="button" class="border-0 bg-transparent text-secondary p-0" id="wb-reload" title="Reload">${SF.refresh(13)}</button>
        </form>

        <div class="d-flex align-items-center gap-1">
          <button class="cos-btn-ghost px-2" id="wb-mode-btn" title="Switch Proxy / Direct Frame">Direct</button>
          <button class="cos-btn-ghost px-2" id="wb-bookmark-btn" title="Add Bookmark">${SF.star(14)}</button>
          <button class="cos-btn-ghost px-2" id="wb-new-tab-btn" title="New Tab">${SF.plus(14)}</button>
        </div>
      </div>

      <div class="browser-tabs-bar" id="wb-tabs-bar"></div>
      <div class="px-2 py-1 border-bottom d-flex gap-2 align-items-center overflow-auto" style="border-color:var(--border-subtle) !important;font-size:0.74rem" id="wb-bookmarks-bar"></div>
      <div class="flex-1 position-relative" style="flex:1;min-height:0;overflow:auto" id="wb-viewport"></div>
    </div>
  `;

  const tabsBar = container.querySelector("#wb-tabs-bar");
  const urlInput = container.querySelector("#wb-url-input");
  const bookmarksBar = container.querySelector("#wb-bookmarks-bar");
  const viewport = container.querySelector("#wb-viewport");
  const modeBtn = container.querySelector("#wb-mode-btn");

  const activeTab = () => tabs.find((t) => t.id === activeTabId) || tabs[0];

  // Bridge links clicked inside proxied web pages back into Safari
  const onFrameMessage = (e) => {
    if (e.data && e.data.type === "safari-navigate" && e.data.url) {
      navigate(e.data.url);
    }
  };
  window.addEventListener("message", onFrameMessage);

  async function loadBrowserMeta() {
    try {
      const data = await apiRequest("/api/browser/data");
      bookmarks = data.bookmarks || [];
      historyList = data.history || [];
    } catch {
      bookmarks = [];
    }
    renderBookmarks();
    if (launchArgs.url && launchArgs.url !== "connect://home" && launchArgs.url !== "safari://start") {
      navigate(launchArgs.url);
    } else {
      renderViewport();
    }
  }

  function renderTabs() {
    tabsBar.innerHTML = tabs
      .map(
        (t) => `
      <div class="browser-tab ${t.id === activeTabId ? "active" : ""}" data-tab="${t.id}">
        <span class="text-truncate">${t.title}</span>
        ${tabs.length > 1 ? `<span class="ms-auto" data-close-tab="${t.id}" style="opacity:0.65">&times;</span>` : ""}
      </div>`
      )
      .join("");

    tabsBar.querySelectorAll("[data-tab]").forEach((el) => {
      el.onclick = (e) => {
        if (e.target.dataset.closeTab) {
          const id = Number(e.target.dataset.closeTab);
          tabs = tabs.filter((x) => x.id !== id);
          if (activeTabId === id) activeTabId = tabs[0].id;
          renderTabs();
          renderViewport();
          return;
        }
        activeTabId = Number(el.dataset.tab);
        renderTabs();
        renderViewport();
      };
    });
  }

  function createNewTab() {
    const nt = {
      id: tabSeq++,
      title: "Start Page",
      url: "safari://start",
      history: ["safari://start"],
      hIdx: 0,
      mode: "home",
      searchData: null,
      ytData: null,
      ytVideo: null,
    };
    tabs.push(nt);
    activeTabId = nt.id;
    renderTabs();
    renderViewport();
  }

  function renderBookmarks() {
    const barItems = bookmarks.length ? bookmarks : DEFAULT_FAVORITES.slice(0, 5);
    bookmarksBar.innerHTML = barItems
      .map((b) => `<button class="cos-btn-ghost py-0 px-2" style="font-size:0.72rem" data-burl="${b.url}">${b.title}</button>`)
      .join("");
    bookmarksBar.querySelectorAll("[data-burl]").forEach((btn) => {
      btn.onclick = () => navigate(btn.dataset.burl);
    });
  }

  async function navigate(rawInput, pushHist = true) {
    const tab = activeTab();
    let target = (rawInput || "").trim();
    if (!target || target === "safari://start" || target === "connect://home") {
      tab.url = "safari://start";
      tab.title = "Start Page";
      tab.mode = "home";
      renderTabs();
      renderViewport();
      return;
    }

    if (target.toLowerCase().endsWith(".apk")) {
      launchApp("apk-installer", { apkUrl: target });
      pushNotification({ title: "APK Link Detected", body: "Opening APK Installer to download & install.", app: "Safari" });
      return;
    }

    // Shortcut domain names like "youtube", "google", "wikipedia", "github"
    const quickDomains = {
      youtube: "https://www.youtube.com",
      yt: "https://www.youtube.com",
      wikipedia: "https://en.wikipedia.org",
      github: "https://github.com",
      reddit: "https://www.reddit.com",
      apple: "https://www.apple.com",
    };
    if (quickDomains[target.toLowerCase()]) {
      target = quickDomains[target.toLowerCase()];
    }

    const looksLikeUrl = target.startsWith("http://") || target.startsWith("https://") || (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(target) && !target.includes(" "));
    if (!looksLikeUrl) {
      tab.url = `search://ddg?q=${encodeURIComponent(target)}`;
      tab.title = `${target}`;
      tab.mode = "search";
      if (pushHist) {
        tab.history = tab.history.slice(0, tab.hIdx + 1);
        tab.history.push(tab.url);
        tab.hIdx = tab.history.length - 1;
      }
      renderTabs();
      await runSearch(tab, target);
      return;
    }

    if (!target.startsWith("http://") && !target.startsWith("https://")) {
      target = "https://" + target;
    }

    tab.url = target;
    if (pushHist) {
      tab.history = tab.history.slice(0, tab.hIdx + 1);
      tab.history.push(target);
      tab.hIdx = tab.history.length - 1;
    }

    // YouTube intelligent player & feed mode
    if (isYouTubeDomain(target)) {
      const vid = extractYouTubeVideoId(target);
      let ytQ = "trending music tech 2026";
      try {
        const u = new URL(target);
        ytQ = u.searchParams.get("search_query") || ytQ;
      } catch {}
      tab.title = vid ? "YouTube Player" : "YouTube";
      tab.mode = "youtube";
      tab.ytVideo = vid ? { videoId: vid, title: "Playing YouTube Video" } : null;
      renderTabs();
      await loadYouTube(tab, ytQ);
      return;
    }

    // Standard live website rendered via Safari Web Proxy (or Direct iframe)
    try {
      tab.title = new URL(target).hostname.replace(/^www\./, "");
    } catch {
      tab.title = target;
    }
    tab.mode = "proxy";
    renderTabs();
    renderViewport();
    apiRequest("/api/browser/history", {
      method: "POST",
      body: JSON.stringify({ url: target, title: tab.title }),
    }).catch(() => {});
  }

  async function runSearch(tab, query) {
    viewport.innerHTML = `<div class="p-4 text-secondary small">Searching DuckDuckGo for "${query}"...</div>`;
    const [webRes, ytRes] = await Promise.allSettled([
      apiRequest(`/api/browser/search?q=${encodeURIComponent(query)}&engine=ddg`),
      apiRequest(`/api/browser/youtube?q=${encodeURIComponent(query)}`),
    ]);
    tab.searchData = {
      query,
      results: webRes.status === "fulfilled" ? webRes.value.results || [] : [],
      videos: ytRes.status === "fulfilled" ? (ytRes.value.videos || []).slice(0, 4) : [],
    };
    renderViewport();
  }

  async function loadYouTube(tab, query) {
    viewport.innerHTML = `<div class="p-4 text-secondary small">Loading YouTube...</div>`;
    try {
      const res = await apiRequest(`/api/browser/youtube?q=${encodeURIComponent(query)}`);
      tab.ytData = res;
    } catch {
      tab.ytData = { query, videos: [] };
    }
    renderViewport();
  }

  function renderViewport() {
    const tab = activeTab();
    urlInput.value =
      tab.url === "safari://start"
        ? ""
        : tab.url.startsWith("search://")
        ? decodeURIComponent(tab.url.split("?q=")[1] || "")
        : tab.url;
    modeBtn.textContent = tab.mode === "frame" ? "Use Proxy" : "Direct Frame";
    modeBtn.classList.toggle("hidden", tab.mode === "home" || tab.mode === "search" || tab.mode === "youtube");

    if (tab.mode === "home") {
      viewport.innerHTML = `
        <div class="p-4 mx-auto" style="max-width:740px">
          <div class="text-center my-4">
            <h3 class="fw-bold mb-2">Safari</h3>
            <form id="wb-home-search" class="d-flex gap-2 mx-auto" style="max-width:520px">
              <input type="text" id="wb-home-q" class="form-control cos-input rounded-pill px-3" placeholder="Search the web or open YouTube, Wikipedia, GitHub..." />
              <button type="submit" class="cos-btn-primary rounded-pill px-4">Search</button>
            </form>
          </div>

          <div class="fw-bold small text-secondary mb-2">Favorites</div>
          <div class="row g-2 mb-4">
            ${DEFAULT_FAVORITES.map(
              (f) => `
              <div class="col-3 col-sm-3 col-md-2">
                <div class="safari-fav-tile" data-go="${f.url}">
                  <div class="safari-fav-icon" style="background:${f.bg}">${f.badge}</div>
                  <div class="small fw-medium text-center text-truncate w-100">${f.title}</div>
                </div>
              </div>`
            ).join("")}
          </div>

          <div class="settings-group">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="fw-bold small">Recently Visited</span>
            </div>
            ${
              historyList.length === 0
                ? `<div class="text-secondary small">No recent history.</div>`
                : historyList
                    .slice(0, 6)
                    .map(
                      (h) => `
                  <div class="mac-set-row" style="cursor:pointer" data-go="${h.url}">
                    <span class="small fw-medium text-truncate">${h.title}</span>
                    <span class="small text-secondary text-truncate ms-2" style="max-width:260px">${h.url}</span>
                  </div>`
                    )
                    .join("")
            }
          </div>
        </div>
      `;
      viewport.querySelector("#wb-home-search").onsubmit = (e) => {
        e.preventDefault();
        navigate(viewport.querySelector("#wb-home-q").value);
      };
      viewport.querySelectorAll("[data-go]").forEach((el) => {
        el.onclick = () => navigate(el.dataset.go);
      });
      return;
    }

    if (tab.mode === "youtube") {
      const videos = tab.ytData?.videos || [];
      const cur = tab.ytVideo;
      viewport.innerHTML = `
        <div class="p-3 mx-auto" style="max-width:920px">
          <div class="d-flex align-items-center justify-content-between gap-2 mb-3">
            <div class="d-flex align-items-center gap-2">
              <span class="badge bg-danger px-2 py-1">▶ YouTube</span>
            </div>
            <form id="yt-search-form" class="d-flex gap-2" style="flex:1;max-width:420px">
              <input type="search" id="yt-q" class="form-control form-control-sm cos-input rounded-pill px-3" value="${tab.ytData?.query || ""}" placeholder="Search YouTube videos..." />
              <button type="submit" class="cos-btn-primary btn-sm rounded-pill px-3">Search</button>
            </form>
          </div>

          ${
            cur
              ? `<div class="mb-4">
                  <div class="ratio ratio-16x9 rounded-4 overflow-hidden bg-black shadow">
                    <iframe src="https://www.youtube-nocookie.com/embed/${cur.videoId}?autoplay=1&rel=0" title="${cur.title}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                  </div>
                  <div class="fw-bold mt-2">${cur.title}</div>
                  <div class="small text-secondary">${cur.channel || ""}</div>
                </div>`
              : ""
          }

          <div class="row g-3">
            ${
              videos.length === 0
                ? `<div class="col-12 small text-secondary">No videos found. Try searching above.</div>`
                : videos
                    .map(
                      (v, idx) => `
                <div class="col-12 col-sm-6 col-md-4">
                  <div class="settings-group p-2 mb-0 h-100" style="cursor:pointer" data-yt-idx="${idx}">
                    <div class="position-relative mb-2">
                      <img src="${v.thumbnail}" alt="${v.title}" class="w-100 rounded-3" style="height:132px;object-fit:cover" />
                      ${v.duration ? `<span class="position-absolute bottom-0 end-0 m-1 badge bg-dark bg-opacity-85">${v.duration}</span>` : ""}
                    </div>
                    <div class="fw-semibold small" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${v.title}</div>
                    <div class="text-secondary mt-1" style="font-size:0.72rem">${v.channel}${v.views ? " • " + v.views : ""}</div>
                  </div>
                </div>`
                    )
                    .join("")
            }
          </div>
        </div>
      `;
      viewport.querySelector("#yt-search-form").onsubmit = (e) => {
        e.preventDefault();
        const q = viewport.querySelector("#yt-q").value.trim();
        if (q) loadYouTube(tab, q);
      };
      viewport.querySelectorAll("[data-yt-idx]").forEach((card) => {
        card.onclick = () => {
          const v = videos[Number(card.dataset.ytIdx)];
          if (!v) return;
          tab.ytVideo = v;
          tab.url = `https://www.youtube.com/watch?v=${v.videoId}`;
          tab.title = v.title.slice(0, 28);
          renderTabs();
          renderViewport();
        };
      });
      return;
    }

    if (tab.mode === "search") {
      const sd = tab.searchData || {};
      const results = sd.results || [];
      const videos = sd.videos || [];
      viewport.innerHTML = `
        <div class="p-4 mx-auto" style="max-width:820px">
          <div class="small text-secondary mb-3">Search results for <strong>"${sd.query || ""}"</strong></div>
          ${
            videos.length
              ? `<div class="mb-4">
                  <div class="fw-bold small mb-2">Videos</div>
                  <div class="row g-2">
                    ${videos
                      .map(
                        (v) => `
                      <div class="col-6 col-md-3">
                        <div class="settings-group p-2 mb-0 h-100" style="cursor:pointer" data-surl="https://www.youtube.com/watch?v=${v.videoId}">
                          <img src="${v.thumbnail}" alt="${v.title}" class="w-100 rounded-2 mb-1" style="height:78px;object-fit:cover" />
                          <div class="small fw-semibold text-truncate">${v.title}</div>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          ${
            results.length === 0
              ? `<div class="settings-group small text-secondary">No web results returned. Enter a full domain (e.g. wikipedia.org) to open it directly.</div>`
              : results
                  .map(
                    (r) => `
                <div class="mb-3 pb-2 border-bottom" style="border-color:var(--border-subtle) !important">
                  <div class="small text-secondary">${r.source || r.url}</div>
                  <div class="fw-semibold fs-6" style="color:var(--accent);cursor:pointer" data-surl="${r.url}">${r.title}</div>
                  <div class="small text-secondary mt-1">${r.snippet || ""}</div>
                </div>`
                  )
                  .join("")
          }
        </div>
      `;
      viewport.querySelectorAll("[data-surl]").forEach((el) => {
        el.onclick = () => navigate(el.dataset.surl);
      });
      return;
    }

    // Live site rendering: Proxy mode strips X-Frame-Options so real sites render visually; Direct mode loads raw iframe
    const frameSrc =
      tab.mode === "proxy"
        ? `/api/browser/proxy?url=${encodeURIComponent(tab.url)}&token=${encodeURIComponent(getToken())}`
        : tab.url;

    viewport.innerHTML = `
      <iframe class="browser-frame w-100 h-100" src="${frameSrc}" referrerpolicy="no-referrer"></iframe>
    `;
  }

  container.querySelector("#wb-url-form").onsubmit = (e) => {
    e.preventDefault();
    navigate(urlInput.value);
  };
  container.querySelector("#wb-home").onclick = () => navigate("safari://start");
  container.querySelector("#wb-new-tab-btn").onclick = createNewTab;
  container.querySelector("#wb-reload").onclick = () => {
    const tab = activeTab();
    if (tab.mode === "search") runSearch(tab, urlInput.value);
    else if (tab.mode === "youtube") loadYouTube(tab, tab.ytData?.query || "trending");
    else renderViewport();
  };
  container.querySelector("#wb-back").onclick = () => {
    const tab = activeTab();
    if (tab.hIdx > 0) {
      tab.hIdx--;
      const prev = tab.history[tab.hIdx];
      navigate(prev.startsWith("search://") ? decodeURIComponent(prev.split("?q=")[1] || "") : prev, false);
    }
  };
  container.querySelector("#wb-fwd").onclick = () => {
    const tab = activeTab();
    if (tab.hIdx < tab.history.length - 1) {
      tab.hIdx++;
      const next = tab.history[tab.hIdx];
      navigate(next.startsWith("search://") ? decodeURIComponent(next.split("?q=")[1] || "") : next, false);
    }
  };
  modeBtn.onclick = () => {
    const tab = activeTab();
    if (tab.mode === "proxy") tab.mode = "frame";
    else if (tab.mode === "frame") tab.mode = "proxy";
    renderViewport();
  };
  container.querySelector("#wb-bookmark-btn").onclick = async () => {
    const tab = activeTab();
    if (tab.url === "safari://start" || tab.url.startsWith("search://")) return;
    const res = await apiRequest("/api/browser/bookmarks", {
      method: "POST",
      body: JSON.stringify({ title: tab.title, url: tab.url }),
    });
    bookmarks = res.bookmarks || bookmarks;
    renderBookmarks();
    pushNotification({ title: "Bookmark Added", body: tab.title, app: "Safari" });
  };

  winObj.onLaunchArgs = (args) => {
    if (args.url) navigate(args.url);
  };

  renderTabs();
  loadBrowserMeta();
  return () => window.removeEventListener("message", onFrameMessage);
}

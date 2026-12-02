/**
 * CONNECT OS — Connect Surf Browser (Free DuckDuckGo/Wikipedia Search Engine, Tabs, Bookmarks, APK Hook)
 */
import { apiRequest } from "../api.js";
import { pushNotification } from "../state.js";
import { SF } from "../sf-icons.js";
import { launchApp } from "./registry.js";

export function mountWebBrowser(container, _winObj, launchArgs = {}) {
  let tabs = [
    {
      id: 1,
      title: "CONNECT Start",
      url: launchArgs.url || "connect://home",
      history: [launchArgs.url || "connect://home"],
      hIdx: 0,
      mode: "home", // home | search | frame | reader
      searchData: null,
      readerData: null,
    },
  ];
  let activeTabId = 1;
  let tabSeq = 2;
  let bookmarks = [];
  let historyList = [];
  let searchEngine = "ddg"; // ddg | wiki

  container.innerHTML = `
    <div class="app-shell">
      <div class="browser-tabs-bar" id="wb-tabs-bar"></div>
      <div class="app-toolbar" style="gap:6px">
        <div class="d-flex gap-1">
          <button class="cos-btn-ghost" id="wb-back" title="Back">${SF.back(14)}</button>
          <button class="cos-btn-ghost" id="wb-fwd" title="Forward">${SF.forward(14)}</button>
          <button class="cos-btn-ghost" id="wb-reload" title="Reload">${SF.refresh(13)}</button>
          <button class="cos-btn-ghost" id="wb-home" title="Home">${SF.home(14)}</button>
        </div>
        <form id="wb-url-form" class="flex-1 d-flex gap-2" style="flex:1;min-width:180px">
          <select id="wb-engine-sel" class="form-select form-select-sm cos-input" style="width:128px;padding:4px 8px" title="Free Search Engine">
            <option value="ddg">DuckDuckGo</option>
            <option value="wiki">Wikipedia</option>
          </select>
          <input type="text" id="wb-url-input" class="form-control form-control-sm cos-input" placeholder="Search with DuckDuckGo or enter URL (https://...)..." />
          <button type="submit" class="cos-btn-primary btn-sm">Go</button>
        </form>
        <div class="d-flex gap-1">
          <button class="cos-btn-ghost" id="wb-apk-btn" title="Install Android APK Package">APK Installer</button>
          <button class="cos-btn-ghost" id="wb-mode-btn" title="Switch between Live Frame and Reader Mode">Reader</button>
          <button class="cos-btn-ghost" id="wb-bookmark-btn" title="Bookmark this page">${SF.star(14)}</button>
        </div>
      </div>
      <div class="px-2 py-1 border-bottom d-flex gap-2 align-items-center overflow-auto" style="border-color:var(--border-subtle) !important;font-size:0.75rem" id="wb-bookmarks-bar"></div>
      <div class="flex-1 position-relative" style="flex:1;min-height:0;overflow:auto" id="wb-viewport"></div>
    </div>
  `;

  const tabsBar = container.querySelector("#wb-tabs-bar");
  const urlInput = container.querySelector("#wb-url-input");
  const bookmarksBar = container.querySelector("#wb-bookmarks-bar");
  const viewport = container.querySelector("#wb-viewport");
  const modeBtn = container.querySelector("#wb-mode-btn");

  const activeTab = () => tabs.find((t) => t.id === activeTabId) || tabs[0];

  async function loadBrowserMeta() {
    try {
      const data = await apiRequest("/api/browser/data");
      bookmarks = data.bookmarks || [];
      historyList = data.history || [];
    } catch {
      bookmarks = [
        { title: "Wikipedia", url: "https://en.wikipedia.org/wiki/Operating_system" },
        { title: "MDN Web Docs", url: "https://developer.mozilla.org/" },
      ];
    }
    renderBookmarks();
    if (launchArgs.url && launchArgs.url !== "connect://home") {
      navigate(launchArgs.url);
    } else {
      renderViewport();
    }
  }

  function renderTabs() {
    tabsBar.innerHTML =
      tabs
        .map(
          (t) => `
      <div class="browser-tab ${t.id === activeTabId ? "active" : ""}" data-tab="${t.id}">
        <span class="text-truncate">${t.title}</span>
        ${tabs.length > 1 ? `<span class="ms-auto" data-close-tab="${t.id}" style="opacity:0.65">&times;</span>` : ""}
      </div>`
        )
        .join("") + `<button class="cos-btn-ghost" id="wb-new-tab" style="padding:2px 8px">+</button>`;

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
    tabsBar.querySelector("#wb-new-tab").onclick = () => {
      const nt = { id: tabSeq++, title: "CONNECT Start", url: "connect://home", history: ["connect://home"], hIdx: 0, mode: "home", searchData: null, readerData: null };
      tabs.push(nt);
      activeTabId = nt.id;
      renderTabs();
      renderViewport();
    };
  }

  function renderBookmarks() {
    bookmarksBar.innerHTML =
      `<span class="text-secondary fw-semibold">Favorites:</span>` +
      bookmarks
        .map((b) => `<button class="cos-btn-ghost py-0 px-2" style="font-size:0.73rem" data-burl="${b.url}">${b.title}</button>`)
        .join("");
    bookmarksBar.querySelectorAll("[data-burl]").forEach((btn) => {
      btn.onclick = () => navigate(btn.dataset.burl);
    });
  }

  async function navigate(rawInput, pushHist = true) {
    const tab = activeTab();
    let target = (rawInput || "").trim();
    if (!target || target === "connect://home") {
      tab.url = "connect://home";
      tab.title = "CONNECT Start";
      tab.mode = "home";
      renderTabs();
      renderViewport();
      return;
    }

    if (target.toLowerCase().endsWith(".apk")) {
      launchApp("apk-installer");
      pushNotification({ title: "APK Detected", body: "Opened APK Installer. Upload or select the .apk file to install.", app: "Connect Surf" });
      return;
    }

    const looksLikeUrl = target.startsWith("http://") || target.startsWith("https://") || (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(target) && !target.includes(" "));
    if (!looksLikeUrl) {
      // Perform free web search
      tab.url = `search://${searchEngine}?q=${encodeURIComponent(target)}`;
      tab.title = `${target} — Search`;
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
    tab.title = target.replace(/^https?:\/\//, "").split("/")[0];
    if (pushHist) {
      tab.history = tab.history.slice(0, tab.hIdx + 1);
      tab.history.push(target);
      tab.hIdx = tab.history.length - 1;
    }

    tab.mode = "reader";
    renderTabs();
    await fetchReader(tab);
    apiRequest("/api/browser/history", {
      method: "POST",
      body: JSON.stringify({ url: target, title: tab.title }),
    }).catch(() => {});
  }

  async function runSearch(tab, query) {
    viewport.innerHTML = `<div class="p-4 text-secondary small">Searching "${query}" via ${searchEngine === "ddg" ? "DuckDuckGo" : "Wikipedia"}...</div>`;
    try {
      const data = await apiRequest(`/api/browser/search?q=${encodeURIComponent(query)}&engine=${searchEngine}`);
      tab.searchData = data;
    } catch (err) {
      tab.searchData = { error: err.message, results: [] };
    }
    renderViewport();
  }

  async function fetchReader(tab) {
    viewport.innerHTML = `<div class="p-4 text-secondary small">Loading ${tab.url} in Connect Surf Reader...</div>`;
    try {
      const data = await apiRequest(`/api/browser/fetch?url=${encodeURIComponent(tab.url)}`);
      tab.readerData = data;
      tab.title = data.title || tab.title;
      renderTabs();
      renderViewport();
    } catch (err) {
      tab.readerData = { error: err.message };
      renderViewport();
    }
  }

  function renderViewport() {
    const tab = activeTab();
    urlInput.value = tab.url === "connect://home" ? "" : tab.url.startsWith("search://") ? decodeURIComponent(tab.url.split("?q=")[1] || "") : tab.url;
    modeBtn.textContent = tab.mode === "frame" ? "Reader" : "Live Frame";

    if (tab.mode === "home") {
      viewport.innerHTML = `
        <div class="p-4 mx-auto" style="max-width:740px">
          <div class="text-center my-4">
            <h3 class="fw-bold mb-1">Connect Surf</h3>
            <p class="text-secondary small mb-3">Private free web search powered by DuckDuckGo &amp; Wikipedia</p>
            <form id="wb-home-search" class="d-flex gap-2 mx-auto" style="max-width:520px">
              <input type="text" id="wb-home-q" class="form-control cos-input" placeholder="Search the web for anything..." />
              <button type="submit" class="cos-btn-primary px-4">Search</button>
            </form>
          </div>
          <div class="row g-3 mb-4">
            ${bookmarks
              .map(
                (b) => `
              <div class="col-6 col-md-3">
                <div class="settings-group text-center mb-0 h-100" style="cursor:pointer" data-go="${b.url}">
                  <div class="d-inline-flex align-items-center justify-content-center rounded-3 text-white mb-1" style="width:36px;height:36px;background:var(--accent)">${SF.globe(18)}</div>
                  <div class="fw-semibold small text-truncate mt-1">${b.title}</div>
                </div>
              </div>`
              )
              .join("")}
          </div>
          <div class="settings-group">
            <div class="fw-bold small mb-2">Recent History</div>
            ${
              historyList.length === 0
                ? `<div class="text-secondary small">No browsing history yet.</div>`
                : historyList
                    .slice(0, 8)
                    .map(
                      (h) => `
                  <div class="d-flex justify-content-between py-1 small border-bottom" style="border-color:var(--border-subtle) !important;cursor:pointer" data-go="${h.url}">
                    <span class="text-truncate">${h.title}</span>
                    <span class="text-secondary ms-2">${h.url}</span>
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

    if (tab.mode === "search") {
      const sd = tab.searchData || {};
      const results = sd.results || [];
      viewport.innerHTML = `
        <div class="p-4 mx-auto" style="max-width:780px">
          <div class="small text-secondary mb-3">Results for <strong>"${sd.query || ""}"</strong> (${sd.engine === "wiki" ? "Wikipedia" : "DuckDuckGo"})</div>
          ${
            sd.instant
              ? `<div class="settings-group border-primary">
                  <div class="small text-uppercase fw-bold" style="color:var(--accent)">Instant Answer &bull; ${sd.instant.source}</div>
                  <h5 class="fw-bold mt-1 mb-1">${sd.instant.heading}</h5>
                  <p class="small mb-2">${sd.instant.text}</p>
                  ${sd.instant.url ? `<button class="cos-btn-ghost" data-surl="${sd.instant.url}">Read Full Source</button>` : ""}
                </div>`
              : ""
          }
          ${
            results.length === 0
              ? `<div class="settings-group small text-secondary">No search results returned. Try switching search engine or entering a direct URL.</div>`
              : results
                  .map(
                    (r) => `
                <div class="settings-group mb-2">
                  <div class="fw-bold" style="color:var(--accent);cursor:pointer" data-surl="${r.url}">${r.title}</div>
                  <div class="small text-success text-truncate mb-1">${r.url}</div>
                  <div class="small text-secondary">${r.snippet || ""}</div>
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

    if (tab.mode === "frame") {
      viewport.innerHTML = `
        <div class="h-100 d-flex flex-column">
          <div class="px-3 py-1 small text-secondary bg-dark bg-opacity-25 d-flex justify-content-between">
            <span>Live iframe mode (switch to Reader if site blocks embedding)</span>
            <a href="${tab.url}" target="_blank" rel="noopener" style="color:var(--accent)">Open External Tab &nearr;</a>
          </div>
          <iframe class="browser-frame flex-1" src="${tab.url}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
        </div>`;
      return;
    }

    const d = tab.readerData;
    if (!d) {
      viewport.innerHTML = `<div class="p-4 text-secondary small">Loading...</div>`;
      return;
    }
    if (d.error) {
      viewport.innerHTML = `
        <div class="p-4">
          <div class="alert alert-warning small">${d.error}</div>
          <button class="cos-btn-primary btn-sm" id="wb-retry-frame">Try Live Iframe Instead</button>
        </div>`;
      viewport.querySelector("#wb-retry-frame").onclick = () => {
        tab.mode = "frame";
        renderViewport();
      };
      return;
    }

    viewport.innerHTML = `
      <div class="p-4 mx-auto" style="max-width:780px">
        <div class="d-flex justify-content-between align-items-start mb-3">
          <div>
            <h4 class="fw-bold mb-1">${d.title}</h4>
            <div class="small text-secondary">${d.url}</div>
          </div>
          <a href="${d.url}" target="_blank" rel="noopener" class="cos-btn-ghost text-decoration-none">Open Original &nearr;</a>
        </div>
        <div class="settings-group" style="line-height:1.65">
          ${(d.paragraphs || []).map((p) => `<p class="mb-2 small">${p}</p>`).join("") || `<pre class="small">${d.excerpt || "No readable text found."}</pre>`}
        </div>
        ${
          d.links && d.links.length
            ? `<div class="settings-group">
                <div class="fw-bold small mb-2">Extracted Links</div>
                <div class="d-flex flex-wrap gap-2">
                  ${d.links.map((l) => `<button class="cos-btn-ghost" style="font-size:0.74rem" data-rlink="${l.url}">${l.text}</button>`).join("")}
                </div>
              </div>`
            : ""
        }
      </div>
    `;
    viewport.querySelectorAll("[data-rlink]").forEach((b) => {
      b.onclick = () => navigate(b.dataset.rlink);
    });
  }

  container.querySelector("#wb-engine-sel").onchange = (e) => {
    searchEngine = e.target.value;
  };
  container.querySelector("#wb-url-form").onsubmit = (e) => {
    e.preventDefault();
    navigate(urlInput.value);
  };
  container.querySelector("#wb-home").onclick = () => navigate("connect://home");
  container.querySelector("#wb-apk-btn").onclick = () => launchApp("apk-installer");
  container.querySelector("#wb-reload").onclick = () => {
    const tab = activeTab();
    if (tab.mode === "reader") fetchReader(tab);
    else if (tab.mode === "search") runSearch(tab, urlInput.value);
    else renderViewport();
  };
  container.querySelector("#wb-back").onclick = () => {
    const tab = activeTab();
    if (tab.hIdx > 0) {
      tab.hIdx--;
      const prev = tab.history[tab.hIdx];
      if (prev.startsWith("search://")) {
        navigate(decodeURIComponent(prev.split("?q=")[1] || ""), false);
      } else {
        navigate(prev, false);
      }
    }
  };
  container.querySelector("#wb-fwd").onclick = () => {
    const tab = activeTab();
    if (tab.hIdx < tab.history.length - 1) {
      tab.hIdx++;
      const next = tab.history[tab.hIdx];
      if (next.startsWith("search://")) {
        navigate(decodeURIComponent(next.split("?q=")[1] || ""), false);
      } else {
        navigate(next, false);
      }
    }
  };
  modeBtn.onclick = () => {
    const tab = activeTab();
    if (tab.url === "connect://home" || tab.mode === "search") return;
    tab.mode = tab.mode === "frame" ? "reader" : "frame";
    if (tab.mode === "reader" && !tab.readerData) fetchReader(tab);
    else renderViewport();
  };
  container.querySelector("#wb-bookmark-btn").onclick = async () => {
    const tab = activeTab();
    if (tab.url === "connect://home" || tab.url.startsWith("search://")) return;
    const res = await apiRequest("/api/browser/bookmarks", {
      method: "POST",
      body: JSON.stringify({ title: tab.title, url: tab.url }),
    });
    bookmarks = res.bookmarks || bookmarks;
    renderBookmarks();
    pushNotification({ title: "Bookmark Added", body: tab.title, app: "Connect Surf" });
  };

  renderTabs();
  loadBrowserMeta();
}

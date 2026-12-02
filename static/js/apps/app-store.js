/**
 * CONNECT OS — Mac-Style App Store (Runnable Free-API Apps + Apple iTunes Mac Software Live Discovery)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { launchApp, getAppDef } from "./registry.js";
import { closeAppsByAppId } from "../window-manager.js";
import { SF } from "../sf-icons.js";

export function mountAppStore(container) {
  let catalog = [];
  let macDiscover = [];
  let category = "All";
  let query = "";
  let discoverTerm = "productivity";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">App Store</div>
        <button class="app-nav-btn active" data-cat="All">${SF.sparkles(15)} <span>Discover</span></button>
        <button class="app-nav-btn" data-cat="Games">${SF.play(15)} <span>Games (Free API)</span></button>
        <button class="app-nav-btn" data-cat="Utilities">${SF.sun(15)} <span>Utilities</span></button>
        <button class="app-nav-btn" data-cat="News">${SF.news(15)} <span>News</span></button>
        <button class="app-nav-btn" data-cat="Reference">${SF.book(15)} <span>Reference</span></button>
        <button class="app-nav-btn" data-cat="Finance">${SF.currency(15)} <span>Finance</span></button>
        <button class="app-nav-btn" data-cat="Developer">${SF.code(15)} <span>Developer</span></button>
        <button class="app-nav-btn" data-cat="Productivity">${SF.layers(15)} <span>Productivity</span></button>
        <div class="app-sidebar-title">Library</div>
        <button class="app-nav-btn" data-cat="Installed">${SF.download(15)} <span>Installed</span></button>
        <button class="app-nav-btn" data-cat="MacDirectory">${SF.globe(15)} <span>Mac Directory API</span></button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <span class="fw-bold small">App Store &mdash; Free API &amp; Cloud Apps</span>
          <input type="search" id="store-search" class="form-control form-control-sm cos-input" style="width:210px;padding:4px 10px" placeholder="Search apps or Mac catalog..." />
        </div>
        <div class="app-body-scroll" id="store-body"></div>
      </div>
    </div>
  `;

  const body = container.querySelector("#store-body");

  async function loadCatalog() {
    try {
      const res = await apiRequest("/api/store/apps");
      catalog = res.apps || [];
    } catch {
      catalog = [];
    }
    render();
  }

  async function loadMacDirectory(term) {
    body.innerHTML = `<div class="p-3 small text-secondary">Searching Apple iTunes Mac Software API for "${term}"...</div>`;
    try {
      const res = await apiRequest(`/api/store/discover?q=${encodeURIComponent(term)}`);
      macDiscover = res.apps || [];
    } catch {
      macDiscover = [];
    }
    renderMacDirectory();
  }

  function renderMacDirectory() {
    body.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div>
          <h5 class="fw-bold m-0">Mac App Store Live Directory</h5>
          <div class="small text-secondary">Powered by Apple's free public iTunes Search API</div>
        </div>
        <form id="mac-dir-form" class="d-flex gap-2">
          <input type="text" id="mac-dir-q" class="form-control form-control-sm cos-input" value="${discoverTerm}" placeholder="Search macOS apps..." />
          <button class="cos-btn-primary btn-sm">Search API</button>
        </form>
      </div>
      <div class="row g-3">
        ${
          macDiscover.length === 0
            ? `<div class="col-12 small text-secondary">No results found.</div>`
            : macDiscover
                .map(
                  (m) => `
            <div class="col-12 col-md-6">
              <div class="settings-group h-100 mb-0 d-flex flex-column justify-content-between">
                <div class="d-flex gap-3 mb-2">
                  <img src="${m.icon}" alt="${m.name}" width="54" height="54" class="rounded-3 flex-shrink-0" style="box-shadow:0 4px 12px rgba(0,0,0,0.25)" />
                  <div class="min-w-0">
                    <div class="fw-bold text-truncate">${m.name}</div>
                    <div class="small text-secondary text-truncate">${m.developer}</div>
                    <div class="small text-secondary">${m.category} &bull; ${m.price} &bull; ★ ${m.rating}</div>
                  </div>
                </div>
                <p class="small text-secondary mb-3">${m.description}...</p>
                <div class="d-flex gap-2">
                  <button class="cos-btn-ghost w-100" data-mac-open="${m.url}">View in Connect Surf</button>
                </div>
              </div>
            </div>`
                )
                .join("")
        }
      </div>
    `;
    body.querySelector("#mac-dir-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      discoverTerm = body.querySelector("#mac-dir-q").value.trim() || "productivity";
      loadMacDirectory(discoverTerm);
    });
    body.querySelectorAll("[data-mac-open]").forEach((b) => {
      b.onclick = () => launchApp("web-browser", { url: b.dataset.macOpen });
    });
  }

  function render() {
    if (category === "MacDirectory") {
      loadMacDirectory(query || discoverTerm);
      return;
    }

    const filtered = catalog.filter((a) => {
      if (category === "Installed" && !a.installed) return false;
      if (category !== "All" && category !== "Installed" && a.category !== category) return false;
      if (query && !a.name.toLowerCase().includes(query) && !a.description.toLowerCase().includes(query)) return false;
      return true;
    });

    body.innerHTML = `
      <div class="p-4 rounded-4 mb-4 text-white" style="background:linear-gradient(135deg,#0284c7,#4f46e5)">
        <div class="small text-uppercase opacity-75 fw-bold">Featured &bull; Free Public APIs</div>
        <h4 class="fw-bold mb-1">Install Live Apps onto Your Dock</h4>
        <div class="small opacity-85">All store apps run natively in CONNECT OS using free public APIs (Open-Meteo, Hacker News, Dictionary, Wikipedia, Frankfurter, CoinGecko, GitHub).</div>
      </div>
      <div class="row g-3">
        ${
          filtered.length === 0
            ? `<div class="col-12 text-secondary small">No apps match this filter.</div>`
            : filtered
                .map((a) => {
                  const def = getAppDef(a.id);
                  return `
            <div class="col-12 col-md-6">
              <div class="settings-group h-100 mb-0 d-flex flex-column justify-content-between">
                <div>
                  <div class="d-flex align-items-center gap-3 mb-2">
                    <div style="width:48px;height:48px;flex-shrink:0">${def ? def.iconSvg : ""}</div>
                    <div class="min-w-0">
                      <div class="fw-bold text-truncate">${a.name}</div>
                      <div class="small text-secondary">${a.category} &bull; ${a.api_source || "Built-in"}</div>
                    </div>
                  </div>
                  <p class="small text-secondary mb-3">${a.description}</p>
                </div>
                <div class="d-flex gap-2">
                  ${
                    a.installed
                      ? `<button class="cos-btn-primary btn-sm flex-1 rounded-pill" style="flex:1" data-open-app="${a.id}">Open</button>
                         <button class="cos-btn-ghost text-danger rounded-pill" data-uninst-app="${a.id}">Remove</button>`
                      : `<button class="cos-btn-primary btn-sm w-100 rounded-pill" data-inst-app="${a.id}">Get &bull; Free</button>`
                  }
                </div>
              </div>
            </div>`;
                })
                .join("")
        }
      </div>
    `;

    body.querySelectorAll("[data-inst-app]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.instApp;
        const res = await apiRequest(`/api/store/apps/${id}/install`, { method: "POST" });
        osState.preferences.installed_apps = res.installed_apps || [];
        emit("preferences:changed", osState.preferences);
        pushNotification({ title: "App Installed", body: `${id} was added to your Dock & Launchpad.`, app: "App Store" });
        loadCatalog();
      };
    });

    body.querySelectorAll("[data-uninst-app]").forEach((btn) => {
      btn.onclick = async () => {
        const id = btn.dataset.uninstApp;
        closeAppsByAppId(id);
        const res = await apiRequest(`/api/store/apps/${id}/uninstall`, { method: "POST" });
        osState.preferences.installed_apps = res.installed_apps || [];
        emit("preferences:changed", osState.preferences);
        loadCatalog();
      };
    });

    body.querySelectorAll("[data-open-app]").forEach((btn) => {
      btn.onclick = () => launchApp(btn.dataset.openApp);
    });
  }

  container.querySelectorAll("[data-cat]").forEach((b) => {
    b.onclick = () => {
      container.querySelectorAll("[data-cat]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      category = b.dataset.cat;
      render();
    };
  });
  container.querySelector("#store-search").oninput = (e) => {
    query = e.target.value.toLowerCase().trim();
    render();
  };

  loadCatalog();
}

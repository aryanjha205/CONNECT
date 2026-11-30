/**
 * CONNECT OS — App Store (Real Installable & Uninstallable Mini-Apps Synced to MongoDB)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { launchApp } from "./registry.js";
import { closeAppsByAppId } from "../window-manager.js";

export function mountAppStore(container) {
  let catalog = [];
  let category = "All";
  let query = "";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">Connect Store</div>
        <button class="app-nav-btn active" data-cat="All">🌟 Discover</button>
        <button class="app-nav-btn" data-cat="Productivity">📋 Productivity</button>
        <button class="app-nav-btn" data-cat="Creativity">🎨 Creativity</button>
        <button class="app-nav-btn" data-cat="Utilities">🌤️ Utilities</button>
        <button class="app-nav-btn" data-cat="Developer">🧩 Developer</button>
        <button class="app-nav-btn" data-cat="Installed">✅ Installed</button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <span class="fw-bold small">CONNECT OS App Store</span>
          <input type="search" id="store-search" class="form-control form-control-sm cos-input" style="width:200px;padding:4px 8px" placeholder="Search apps..." />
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

  function render() {
    const filtered = catalog.filter((a) => {
      if (category === "Installed" && !a.installed) return false;
      if (category !== "All" && category !== "Installed" && a.category !== category) return false;
      if (query && !a.name.toLowerCase().includes(query) && !a.description.toLowerCase().includes(query)) return false;
      return true;
    });

    body.innerHTML = `
      <div class="p-4 rounded-4 mb-4 text-white" style="background:linear-gradient(135deg,#1d4ed8,#7c3aed)">
        <div class="small text-uppercase opacity-75 fw-bold">Featured Apps</div>
        <h4 class="fw-bold mb-1">Extend CONNECT OS Instantly</h4>
        <div class="small opacity-85">Install productivity boards, drawing studio, live weather, and developer tools directly onto your Dock.</div>
      </div>
      <div class="row g-3">
        ${
          filtered.length === 0
            ? `<div class="col-12 text-secondary small">No apps match this filter.</div>`
            : filtered
                .map(
                  (a) => `
            <div class="col-12 col-md-6">
              <div class="settings-group h-100 mb-0 d-flex flex-column justify-content-between">
                <div>
                  <div class="d-flex justify-content-between align-items-start mb-2">
                    <div class="d-flex align-items-center gap-2">
                      <div class="rounded-3 d-flex align-items-center justify-content-center fw-bold text-white" style="width:44px;height:44px;background:${a.accent}">${a.name.slice(0, 2)}</div>
                      <div>
                        <div class="fw-bold">${a.name}</div>
                        <div class="small text-secondary">${a.category} &bull; v${a.version} &bull; ★ ${a.rating}</div>
                      </div>
                    </div>
                  </div>
                  <p class="small text-secondary mb-3">${a.description}</p>
                </div>
                <div class="d-flex gap-2">
                  ${
                    a.installed
                      ? `<button class="cos-btn-primary btn-sm flex-1" style="flex:1" data-open-app="${a.id}">Open</button>
                         <button class="cos-btn-ghost text-danger" data-uninst-app="${a.id}">Uninstall</button>`
                      : `<button class="cos-btn-primary btn-sm w-100" data-inst-app="${a.id}">Get / Install (${a.size})</button>`
                  }
                </div>
              </div>
            </div>`
                )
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
        pushNotification({ title: "App Installed", body: `${id} was added to your Dock & Spotlight.`, app: "App Store" });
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

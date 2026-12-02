/**
 * CONNECT OS — macOS App Store (Apps, Games, Free No-Key Android APK APIs & Local .apk Sideload)
 */
import { apiRequest } from "../api.js";
import { osState, emit, on, pushNotification } from "../state.js";
import { launchApp, getAppDef } from "./registry.js";
import { closeAppsByAppId } from "../window-manager.js";
import { SF } from "../sf-icons.js";

const APK_CATEGORIES = [
  { id: "games", label: "Games", query: "games" },
  { id: "social", label: "Social", query: "messenger chat" },
  { id: "music", label: "Music & Video", query: "music player" },
  { id: "tools", label: "Tools", query: "file manager" },
  { id: "productivity", label: "Productivity", query: "notes calendar" },
  { id: "fdroid", label: "Open Source (F-Droid)", query: "open source" },
];

function fmtBytes(bytes) {
  const n = Number(bytes || 0);
  if (!n) return "Auto";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function apkIconMarkup(item, size = 52) {
  const src = item.icon || item.icon_data_url || item.icon_url;
  if (src) {
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.name || item.app_name)}" class="as-app-icon" style="width:${size}px;height:${size}px" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" />
            <div class="as-app-icon align-items-center justify-content-center text-white fw-bold" style="display:none;width:${size}px;height:${size}px;background:linear-gradient(135deg,#22c55e,#15803d)">APK</div>`;
  }
  return `<div class="as-app-icon d-flex align-items-center justify-content-center text-white fw-bold" style="width:${size}px;height:${size}px;background:linear-gradient(135deg,#22c55e,#15803d)">APK</div>`;
}

export function mountAppStore(container) {
  let catalog = [];
  let apkResults = [];
  let macDiscover = [];
  let category = "Discover";
  let query = "";
  let apkQuery = "games";
  let apkSource = "all";
  let discoverTerm = "productivity";
  let detailApk = null;
  let inspectedLocalApk = null;
  let pendingLocalFile = null;
  let pendingFinderId = null;
  let apkLoading = false;

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="px-1 mb-2">
          <input type="search" id="store-search" class="form-control form-control-sm cos-input" style="padding:5px 10px" placeholder="Search Apps &amp; APKs" />
        </div>
        <button class="app-nav-btn active" data-cat="Discover">${SF.sparkles(15)} <span>Discover</span></button>
        <button class="app-nav-btn" data-cat="AndroidAPKs">${SF.download(15)} <span>Android APKs</span></button>
        <button class="app-nav-btn" data-cat="InstallAPK">${SF.upload(15)} <span>Install .apk File</span></button>
        <button class="app-nav-btn" data-cat="Games">${SF.play(15)} <span>Arcade &amp; Games</span></button>
        <div class="app-sidebar-title">Categories</div>
        <button class="app-nav-btn" data-cat="Productivity">${SF.layers(15)} <span>Work &amp; Productivity</span></button>
        <button class="app-nav-btn" data-cat="Utilities">${SF.sun(15)} <span>Utilities</span></button>
        <button class="app-nav-btn" data-cat="Developer">${SF.code(15)} <span>Develop</span></button>
        <button class="app-nav-btn" data-cat="News">${SF.news(15)} <span>News &amp; Media</span></button>
        <button class="app-nav-btn" data-cat="MacDirectory">${SF.globe(15)} <span>Mac Directory</span></button>
        <div class="app-sidebar-title">Account</div>
        <button class="app-nav-btn" data-cat="Installed">${SF.download(15)} <span>Installed (<span id="store-inst-count">0</span>)</span></button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="d-flex align-items-center gap-2">
            <button class="cos-btn-ghost btn-sm hidden" id="store-back-btn">${SF.back(13)} Back</button>
            <span class="fw-bold small" id="store-header-title">Discover</span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary d-none d-md-inline">Free Public APIs &bull; Zero API Keys</span>
            <button class="cos-btn-ghost btn-sm" id="store-refresh-btn" title="Refresh">${SF.refresh(13)}</button>
          </div>
        </div>
        <div class="app-body-scroll" id="store-body"></div>
      </div>
    </div>
  `;

  const body = container.querySelector("#store-body");
  const backBtn = container.querySelector("#store-back-btn");
  const headerTitle = container.querySelector("#store-header-title");
  const instCountEl = container.querySelector("#store-inst-count");

  function findInstalledApk(pkgName) {
    return (osState.installedApks || []).find((x) => x.package_name === pkgName);
  }

  function updateInstalledCount() {
    const storeCount = catalog.filter((a) => a.installed).length;
    const apkCount = (osState.installedApks || []).length;
    instCountEl.textContent = String(storeCount + apkCount);
  }

  async function syncInstalledApks() {
    try {
      const res = await apiRequest("/api/apk/installed");
      osState.installedApks = res.apks || [];
      emit("apks:changed");
      updateInstalledCount();
    } catch {}
  }

  async function loadCatalog() {
    try {
      const res = await apiRequest("/api/store/apps");
      catalog = res.apps || [];
    } catch {
      catalog = [];
    }
    updateInstalledCount();
    render();
  }

  async function loadApkDiscover(q = apkQuery, source = apkSource, shouldRender = true) {
    apkLoading = true;
    if (shouldRender && (category === "AndroidAPKs" || category === "Discover")) render();
    try {
      const res = await apiRequest(
        `/api/apk/discover?q=${encodeURIComponent(q)}&source=${encodeURIComponent(source)}`
      );
      apkResults = res.apps || [];
    } catch {
      apkResults = [];
    }
    apkLoading = false;
    if (shouldRender) render();
  }

  async function loadMacDirectory(term) {
    body.innerHTML = `<div class="p-3 small text-secondary">Searching Apple iTunes Mac Software API for "${escapeHtml(term)}"...</div>`;
    try {
      const res = await apiRequest(`/api/store/discover?q=${encodeURIComponent(term)}`);
      macDiscover = res.apps || [];
    } catch {
      macDiscover = [];
    }
    renderMacDirectory();
  }

  async function installRemoteApk(item, btnEl) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "GETTING...";
    }
    try {
      const res = await apiRequest("/api/apk/install-remote", {
        method: "POST",
        body: JSON.stringify({
          apk_url: item.apk_url,
          package_name: item.package_name,
          app_name: item.name,
          icon_url: item.icon || "",
          version: item.version || "1.0",
          size: item.size || 0,
          source: item.source || "APK Store",
          summary: item.summary || "",
          page_url: item.page_url || "",
        }),
      });
      await syncInstalledApks();
      pushNotification({
        title: "App Installed",
        body: `${res.apk?.app_name || item.name} installed via ${item.source} APK API.`,
        app: "App Store",
      });
      render();
    } catch (err) {
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = "GET";
      }
      pushNotification({ title: "APK Install Failed", body: err.message, app: "App Store" });
    }
  }

  async function installStoreApp(appId, btnEl) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "...";
    }
    const res = await apiRequest(`/api/store/apps/${appId}/install`, { method: "POST" });
    osState.preferences.installed_apps = res.installed_apps || [];
    emit("preferences:changed", osState.preferences);
    pushNotification({ title: "App Installed", body: `${appId} added to Dock & Launchpad.`, app: "App Store" });
    await loadCatalog();
  }

  async function uninstallStoreApp(appId) {
    closeAppsByAppId(appId);
    const res = await apiRequest(`/api/store/apps/${appId}/uninstall`, { method: "POST" });
    osState.preferences.installed_apps = res.installed_apps || [];
    emit("preferences:changed", osState.preferences);
    await loadCatalog();
  }

  async function uninstallApkById(apkId, appName) {
    closeAppsByAppId(`apk_${apkId}`);
    await apiRequest(`/api/apk/${apkId}`, { method: "DELETE" });
    await syncInstalledApks();
    pushNotification({ title: "App Removed", body: `${appName || "APK"} uninstalled.`, app: "App Store" });
    if (detailApk) {
      render();
    } else {
      render();
    }
  }

  function wireStoreRowActions() {
    body.querySelectorAll("[data-inst-app]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        installStoreApp(btn.dataset.instApp, btn);
      };
    });
    body.querySelectorAll("[data-open-app]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        launchApp(btn.dataset.openApp);
      };
    });
    body.querySelectorAll("[data-uninst-app]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        uninstallStoreApp(btn.dataset.uninstApp);
      };
    });
    body.querySelectorAll("[data-apk-get]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pkg = btn.dataset.apkGet;
        const item = apkResults.find((x) => x.package_name === pkg) || (detailApk?.package_name === pkg ? detailApk : null);
        if (item) installRemoteApk(item, btn);
      };
    });
    body.querySelectorAll("[data-apk-open]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        launchApp(`apk_${btn.dataset.apkOpen}`);
      };
    });
    body.querySelectorAll("[data-apk-card]").forEach((card) => {
      card.onclick = () => {
        const pkg = card.dataset.apkCard;
        const found = apkResults.find((x) => x.package_name === pkg);
        if (found) {
          detailApk = found;
          render();
        }
      };
    });
  }

  function apkRowMarkup(item) {
    const installed = findInstalledApk(item.package_name);
    return `
      <div class="col-12 col-md-6">
        <div class="as-row-card" data-apk-card="${escapeHtml(item.package_name)}">
          ${apkIconMarkup(item, 52)}
          <div class="flex-grow-1 min-w-0">
            <div class="fw-semibold small text-truncate">${escapeHtml(item.name)}</div>
            <div class="text-secondary text-truncate" style="font-size:0.72rem">${escapeHtml(item.developer)} &bull; ${escapeHtml(item.source)}</div>
            <div class="text-secondary" style="font-size:0.68rem">&#9733; ${item.rating || 4.6} &bull; v${escapeHtml(item.version)} &bull; ${fmtBytes(item.size)}</div>
          </div>
          ${
            installed
              ? `<button class="as-pill-open" data-apk-open="${installed.id}">OPEN</button>`
              : `<button class="as-pill-get" data-apk-get="${escapeHtml(item.package_name)}">GET</button>`
          }
        </div>
      </div>`;
  }

  function storeAppRowMarkup(a) {
    const def = getAppDef(a.id);
    return `
      <div class="col-12 col-md-6">
        <div class="as-row-card">
          <div style="width:50px;height:50px;flex-shrink:0">${def ? def.iconSvg : ""}</div>
          <div class="flex-grow-1 min-w-0">
            <div class="fw-semibold small text-truncate">${escapeHtml(a.name)}</div>
            <div class="text-secondary text-truncate" style="font-size:0.72rem">${escapeHtml(a.category)} &bull; ${escapeHtml(a.api_source || "Built-in")}</div>
            <div class="text-secondary text-truncate" style="font-size:0.68rem">&#9733; ${a.rating || 4.8} &bull; ${escapeHtml(a.tagline || a.description)}</div>
          </div>
          ${
            a.installed
              ? `<button class="as-pill-open" data-open-app="${a.id}">OPEN</button>`
              : `<button class="as-pill-get" data-inst-app="${a.id}">GET</button>`
          }
        </div>
      </div>`;
  }

  function renderApkDetail(item) {
    backBtn.classList.remove("hidden");
    headerTitle.textContent = item.name;
    const installed = findInstalledApk(item.package_name);
    const directDownload = item.apk_url && item.apk_url.startsWith("http") ? item.apk_url : "";
    body.innerHTML = `
      <div class="settings-group p-3">
        <div class="d-flex align-items-center gap-3 flex-wrap">
          ${apkIconMarkup(item, 84)}
          <div class="flex-grow-1 min-w-0">
            <h4 class="fw-bold mb-1">${escapeHtml(item.name)}</h4>
            <div class="small text-secondary mb-2">${escapeHtml(item.developer)} &bull; <code>${escapeHtml(item.package_name)}</code></div>
            <div class="d-flex gap-2 flex-wrap">
              ${
                installed
                  ? `<button class="cos-btn-primary btn-sm rounded-pill px-4" id="as-det-open">Open App</button>
                     <button class="cos-btn-ghost btn-sm text-danger rounded-pill" id="as-det-remove">Uninstall</button>`
                  : `<button class="cos-btn-primary btn-sm rounded-pill px-4" id="as-det-get">Get &bull; Install APK</button>`
              }
              ${
                directDownload
                  ? `<a class="cos-btn-ghost btn-sm rounded-pill text-decoration-none" href="${escapeHtml(directDownload)}" target="_blank" rel="noopener">Download .apk</a>`
                  : ""
              }
              ${
                item.page_url
                  ? `<button class="cos-btn-ghost btn-sm rounded-pill" id="as-det-safari">View Source Page</button>`
                  : ""
              }
            </div>
          </div>
        </div>
        <div class="as-stat-strip">
          <div class="as-stat-cell">
            <div class="text-secondary" style="font-size:0.68rem">RATINGS</div>
            <div class="fw-bold">${item.rating || 4.6} &#9733;</div>
          </div>
          <div class="as-stat-cell">
            <div class="text-secondary" style="font-size:0.68rem">SOURCE API</div>
            <div class="fw-bold">${escapeHtml(item.source)}</div>
          </div>
          <div class="as-stat-cell">
            <div class="text-secondary" style="font-size:0.68rem">VERSION</div>
            <div class="fw-bold text-truncate">${escapeHtml(item.version)}</div>
          </div>
          <div class="as-stat-cell">
            <div class="text-secondary" style="font-size:0.68rem">SIZE</div>
            <div class="fw-bold">${fmtBytes(item.size)}</div>
          </div>
        </div>
        ${item.banner ? `<img src="${escapeHtml(item.banner)}" alt="${escapeHtml(item.name)} banner" class="w-100 rounded-3 mb-3" style="max-height:220px;object-fit:cover" />` : ""}
        <div class="fw-bold small mb-1">About This Android Package</div>
        <p class="small text-secondary mb-0">${escapeHtml(item.summary || "Android APK fetched live from public free repository API with zero API keys required.")}</p>
      </div>
    `;
    body.querySelector("#as-det-get")?.addEventListener("click", (e) => installRemoteApk(item, e.currentTarget));
    body.querySelector("#as-det-open")?.addEventListener("click", () => launchApp(`apk_${installed.id}`));
    body.querySelector("#as-det-remove")?.addEventListener("click", () => uninstallApkById(installed.id, item.name));
    body.querySelector("#as-det-safari")?.addEventListener("click", () => launchApp("web-browser", { url: item.page_url }));
  }

  function renderLocalApkInstaller() {
    const cloudApks = (osState.filesCache || []).filter((f) => !f.is_trashed && f.name.toLowerCase().endsWith(".apk"));
    if (inspectedLocalApk) {
      const a = inspectedLocalApk;
      body.innerHTML = `
        <div class="settings-group">
          <div class="d-flex align-items-center gap-3 mb-3">
            ${apkIconMarkup(a, 64)}
            <div class="min-w-0">
              <h5 class="fw-bold m-0">${escapeHtml(a.app_name)}</h5>
              <div class="small text-secondary">${escapeHtml(a.package_name)}</div>
              <div class="small text-secondary">${fmtBytes(a.size)} &bull; ${a.entry_count} archive entries &bull; ${a.has_manifest ? "AndroidManifest.xml verified" : "Manifest not found"}</div>
            </div>
          </div>
          <div class="d-flex gap-2">
            <button class="cos-btn-primary px-4 rounded-pill" id="as-local-confirm">Install to Mac App Store &amp; Dock</button>
            <button class="cos-btn-ghost rounded-pill" id="as-local-reset">Choose Another .apk</button>
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-bold small mb-2">Permissions (${(a.permissions || []).length})</div>
          <div class="d-flex flex-wrap gap-1">
            ${a.permissions?.length ? a.permissions.map((p) => `<span class="badge bg-primary bg-opacity-75">${escapeHtml(p)}</span>`).join("") : `<span class="small text-secondary">No explicit permissions detected</span>`}
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-bold small mb-2">Archive Contents</div>
          <pre class="small mb-0" style="max-height:150px;overflow:auto">${escapeHtml((a.sample_entries || []).join("\n"))}</pre>
        </div>
      `;
      body.querySelector("#as-local-reset").onclick = () => {
        inspectedLocalApk = null;
        render();
      };
      body.querySelector("#as-local-confirm").onclick = async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = "Installing...";
        try {
          if (pendingLocalFile) {
            const fd = new FormData();
            fd.append("file", pendingLocalFile);
            await apiRequest("/api/apk/install", { method: "POST", body: fd });
          } else if (pendingFinderId) {
            await apiRequest("/api/apk/install", { method: "POST", body: JSON.stringify({ file_id: pendingFinderId }) });
          } else {
            await apiRequest("/api/apk/install", { method: "POST", body: JSON.stringify({ apk_meta: a }) });
          }
          await syncInstalledApks();
          pushNotification({ title: "APK Installed", body: `${a.app_name} added to Dock & Launchpad.`, app: "App Store" });
          inspectedLocalApk = null;
          category = "Installed";
          syncNavButtons();
          render();
        } catch (err) {
          btn.disabled = false;
          btn.textContent = "Install to Mac App Store & Dock";
          pushNotification({ title: "APK Install Failed", body: err.message, app: "App Store" });
        }
      };
      return;
    }

    body.innerHTML = `
      <div id="as-apk-dz" class="settings-group text-center py-4" style="border:1.5px dashed var(--border-glass)">
        <div class="as-app-icon d-inline-flex align-items-center justify-content-center text-white fw-bold mb-2" style="width:58px;height:58px;background:linear-gradient(135deg,#22c55e,#15803d)">APK</div>
        <h5 class="fw-bold mb-1">Install Any Android .apk File</h5>
        <p class="small text-secondary mb-3">Drop a <code>.apk</code> package, select one from your computer or Finder, or paste a direct <code>.apk</code> link.</p>
        <div class="d-flex justify-content-center gap-2 flex-wrap">
          <label class="cos-btn-primary rounded-pill px-4" style="cursor:pointer">
            Select .apk File
            <input type="file" id="as-apk-file" accept=".apk,application/vnd.android.package-archive,*/*" class="d-none" />
          </label>
          <button class="cos-btn-ghost rounded-pill" id="as-apk-sample">Try Sample .apk</button>
        </div>
      </div>
      <div class="settings-group">
        <div class="fw-bold small mb-2">Install Directly from .apk URL</div>
        <form id="as-apk-url-form" class="d-flex gap-2">
          <input type="url" id="as-apk-url" class="form-control form-control-sm cos-input" placeholder="https://example.com/app.apk" required />
          <button type="submit" class="cos-btn-primary btn-sm">Inspect &amp; Install</button>
        </form>
      </div>
      ${
        cloudApks.length
          ? `<div class="settings-group">
              <div class="fw-bold small mb-2">APK Files in Finder</div>
              ${cloudApks
                .map(
                  (f) => `
                <div class="mac-set-row small">
                  <span>${escapeHtml(f.name)}</span>
                  <button class="as-pill-get" data-store-finder-apk="${f.id}">Inspect</button>
                </div>`
                )
                .join("")}
            </div>`
          : ""
      }
    `;

    const inspectFile = async (file) => {
      pendingLocalFile = file;
      pendingFinderId = null;
      body.innerHTML = `<div class="p-3 small text-secondary">Inspecting ${escapeHtml(file.name)}...</div>`;
      const fd = new FormData();
      fd.append("file", file);
      try {
        const res = await apiRequest("/api/apk/inspect", { method: "POST", body: fd });
        inspectedLocalApk = res.apk;
        render();
      } catch (err) {
        pushNotification({ title: "APK Inspect Error", body: err.message, app: "App Store" });
        render();
      }
    };

    const dz = body.querySelector("#as-apk-dz");
    dz.ondragover = (e) => {
      e.preventDefault();
      dz.style.borderColor = "var(--accent)";
    };
    dz.ondragleave = () => {
      dz.style.borderColor = "var(--border-glass)";
    };
    dz.ondrop = (e) => {
      e.preventDefault();
      dz.style.borderColor = "var(--border-glass)";
      if (e.dataTransfer?.files?.[0]) inspectFile(e.dataTransfer.files[0]);
    };
    body.querySelector("#as-apk-file").onchange = (e) => {
      if (e.target.files?.[0]) inspectFile(e.target.files[0]);
    };
    body.querySelector("#as-apk-sample").onclick = async () => {
      pendingLocalFile = null;
      pendingFinderId = null;
      const res = await apiRequest("/api/apk/sample", { method: "POST" });
      inspectedLocalApk = res.apk;
      render();
    };
    body.querySelector("#as-apk-url-form").onsubmit = async (e) => {
      e.preventDefault();
      const url = body.querySelector("#as-apk-url").value.trim();
      pendingLocalFile = null;
      pendingFinderId = null;
      body.innerHTML = `<div class="p-3 small text-secondary">Downloading &amp; inspecting APK from URL...</div>`;
      try {
        const res = await apiRequest("/api/apk/fetch-url", {
          method: "POST",
          body: JSON.stringify({ url }),
        });
        inspectedLocalApk = res.apk;
        render();
      } catch (err) {
        pushNotification({ title: "APK URL Error", body: err.message, app: "App Store" });
        render();
      }
    };
    body.querySelectorAll("[data-store-finder-apk]").forEach((btn) => {
      btn.onclick = async () => {
        pendingLocalFile = null;
        pendingFinderId = btn.dataset.storeFinderApk;
        const res = await apiRequest("/api/apk/inspect", {
          method: "POST",
          body: JSON.stringify({ file_id: pendingFinderId }),
        });
        inspectedLocalApk = res.apk;
        render();
      };
    });
  }

  function renderAndroidStore() {
    body.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h5 class="fw-bold m-0">Android APK Store</h5>
          <div class="small text-secondary">Live APKs powered by Aptoide Public API v7 &amp; F-Droid Open API (No API Key)</div>
        </div>
        <form id="as-apk-search-form" class="d-flex gap-2">
          <input type="text" id="as-apk-q" class="form-control form-control-sm cos-input" value="${escapeHtml(apkQuery)}" placeholder="Search APKs (e.g. vlc, chess)..." />
          <select id="as-apk-src" class="form-select form-select-sm cos-input" style="width:120px">
            <option value="all" ${apkSource === "all" ? "selected" : ""}>All APIs</option>
            <option value="aptoide" ${apkSource === "aptoide" ? "selected" : ""}>Aptoide API</option>
            <option value="fdroid" ${apkSource === "fdroid" ? "selected" : ""}>F-Droid API</option>
          </select>
          <button type="submit" class="cos-btn-primary btn-sm">Search</button>
        </form>
      </div>
      <div class="d-flex gap-2 flex-wrap mb-3">
        ${APK_CATEGORIES.map(
          (c) => `<button type="button" class="as-chip ${apkQuery === c.query ? "active" : ""}" data-apk-chip="${c.query}" data-apk-chip-src="${c.id === "fdroid" ? "fdroid" : "all"}">${c.label}</button>`
        ).join("")}
      </div>
      <div class="row g-2">
        ${
          apkLoading
            ? `<div class="col-12 small text-secondary py-4 text-center">Fetching live Android APK packages from API...</div>`
            : apkResults.length === 0
              ? `<div class="col-12 small text-secondary py-4 text-center">No APKs returned. Try another search term or click Refresh.</div>`
              : apkResults.map(apkRowMarkup).join("")
        }
      </div>
    `;
    body.querySelector("#as-apk-search-form").onsubmit = (e) => {
      e.preventDefault();
      apkQuery = body.querySelector("#as-apk-q").value.trim() || "games";
      apkSource = body.querySelector("#as-apk-src").value;
      loadApkDiscover(apkQuery, apkSource);
    };
    body.querySelectorAll("[data-apk-chip]").forEach((chip) => {
      chip.onclick = () => {
        apkQuery = chip.dataset.apkChip;
        apkSource = chip.dataset.apkChipSrc || "all";
        loadApkDiscover(apkQuery, apkSource);
      };
    });
    wireStoreRowActions();
  }

  function renderMacDirectory() {
    body.innerHTML = `
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h5 class="fw-bold m-0">Mac Software Directory</h5>
          <div class="small text-secondary">Live macOS App Store listings via Apple's free iTunes Search API</div>
        </div>
        <form id="mac-dir-form" class="d-flex gap-2">
          <input type="text" id="mac-dir-q" class="form-control form-control-sm cos-input" value="${escapeHtml(discoverTerm)}" placeholder="Search macOS apps..." />
          <button class="cos-btn-primary btn-sm">Search</button>
        </form>
      </div>
      <div class="row g-2">
        ${
          macDiscover.length === 0
            ? `<div class="col-12 small text-secondary">No results found.</div>`
            : macDiscover
                .map(
                  (m) => `
            <div class="col-12 col-md-6">
              <div class="as-row-card">
                <img src="${escapeHtml(m.icon)}" alt="${escapeHtml(m.name)}" class="as-app-icon" />
                <div class="flex-grow-1 min-w-0">
                  <div class="fw-semibold small text-truncate">${escapeHtml(m.name)}</div>
                  <div class="text-secondary text-truncate" style="font-size:0.72rem">${escapeHtml(m.developer)}</div>
                  <div class="text-secondary" style="font-size:0.68rem">${escapeHtml(m.category)} &bull; ${escapeHtml(m.price)} &bull; &#9733; ${m.rating}</div>
                </div>
                <button class="as-pill-get" data-mac-open="${escapeHtml(m.url)}">VIEW</button>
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

  function renderInstalled() {
    const installedBuiltIn = catalog.filter((a) => a.installed);
    const apks = osState.installedApks || [];
    body.innerHTML = `
      <div class="as-section-head">
        <span class="fw-bold small">Installed Android APK Packages (${apks.length})</span>
        <button class="cos-btn-ghost btn-sm" id="as-go-apk-install">+ Install .apk</button>
      </div>
      ${
        apks.length === 0
          ? `<div class="settings-group small text-secondary mb-3">No Android APK apps installed yet. Browse Android APKs or drop any .apk file to install.</div>`
          : `<div class="row g-2 mb-4">
              ${apks
                .map(
                  (a) => `
                <div class="col-12 col-md-6">
                  <div class="as-row-card">
                    ${apkIconMarkup(a, 50)}
                    <div class="flex-grow-1 min-w-0">
                      <div class="fw-semibold small text-truncate">${escapeHtml(a.app_name)}</div>
                      <div class="text-secondary text-truncate" style="font-size:0.72rem">${escapeHtml(a.package_name)}</div>
                      <div class="text-secondary" style="font-size:0.68rem">${escapeHtml(a.source || "APK")} &bull; v${escapeHtml(a.version || "1.0")} &bull; ${fmtBytes(a.size)}</div>
                    </div>
                    <div class="d-flex gap-1">
                      <button class="as-pill-open" data-apk-open="${a.id}">OPEN</button>
                      <button class="cos-btn-ghost py-1 px-2 text-danger" data-inst-apk-del="${a.id}" title="Uninstall">${SF.trash(13)}</button>
                    </div>
                  </div>
                </div>`
                )
                .join("")}
            </div>`
      }
      <div class="as-section-head">
        <span class="fw-bold small">Installed Store Apps (${installedBuiltIn.length})</span>
      </div>
      <div class="row g-2">
        ${
          installedBuiltIn.length === 0
            ? `<div class="col-12 small text-secondary">No extra store apps installed yet.</div>`
            : installedBuiltIn
                .map((a) => {
                  const def = getAppDef(a.id);
                  return `
                <div class="col-12 col-md-6">
                  <div class="as-row-card">
                    <div style="width:48px;height:48px;flex-shrink:0">${def ? def.iconSvg : ""}</div>
                    <div class="flex-grow-1 min-w-0">
                      <div class="fw-semibold small text-truncate">${escapeHtml(a.name)}</div>
                      <div class="text-secondary text-truncate" style="font-size:0.72rem">${escapeHtml(a.category)}</div>
                    </div>
                    <div class="d-flex gap-1">
                      <button class="as-pill-open" data-open-app="${a.id}">OPEN</button>
                      <button class="cos-btn-ghost py-1 px-2 text-danger" data-uninst-app="${a.id}" title="Remove">${SF.trash(13)}</button>
                    </div>
                  </div>
                </div>`;
                })
                .join("")
        }
      </div>
    `;
    body.querySelector("#as-go-apk-install").onclick = () => {
      category = "InstallAPK";
      syncNavButtons();
      render();
    };
    body.querySelectorAll("[data-inst-apk-del]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        uninstallApkById(btn.dataset.instApkDel);
      };
    });
    wireStoreRowActions();
  }

  function syncNavButtons() {
    container.querySelectorAll("[data-cat]").forEach((x) => x.classList.toggle("active", x.dataset.cat === category));
  }

  function render() {
    backBtn.classList.add("hidden");
    if (detailApk) {
      renderApkDetail(detailApk);
      return;
    }

    const titles = {
      Discover: "Discover",
      AndroidAPKs: "Android APKs (Free API)",
      InstallAPK: "Install .apk Package",
      Games: "Arcade & Games",
      Productivity: "Work & Productivity",
      Utilities: "Utilities",
      Developer: "Developer Tools",
      News: "News & Media",
      MacDirectory: "Mac Directory API",
      Installed: "Installed Apps & APKs",
    };
    headerTitle.textContent = titles[category] || category;

    if (category === "AndroidAPKs") {
      renderAndroidStore();
      return;
    }
    if (category === "InstallAPK") {
      renderLocalApkInstaller();
      return;
    }
    if (category === "MacDirectory") {
      loadMacDirectory(query || discoverTerm);
      return;
    }
    if (category === "Installed") {
      renderInstalled();
      return;
    }

    const filteredApps = catalog.filter((a) => {
      if (category !== "Discover" && a.category !== category) return false;
      if (query && !`${a.name} ${a.description} ${a.category}`.toLowerCase().includes(query)) return false;
      return true;
    });

    if (category === "Discover") {
      const topStore = filteredApps.slice(0, 6);
      const topApks = apkResults.slice(0, 6);
      body.innerHTML = `
        <div class="as-hero mb-4">
          <div class="as-hero-sub">App Store &bull; Android + Mac</div>
          <h4 class="fw-bold mt-1 mb-1">Apps, Games &amp; Real Android APKs</h4>
          <p class="small opacity-90 mb-3">One-click install from free Aptoide &amp; F-Droid public APIs, or drop any local <code>.apk</code> file.</p>
          <div class="d-flex gap-2 flex-wrap">
            <button class="btn btn-light btn-sm fw-semibold rounded-pill px-3" id="as-hero-browse-apk">Browse Android APKs</button>
            <button class="btn btn-outline-light btn-sm fw-semibold rounded-pill px-3" id="as-hero-upload-apk">Install Local .apk</button>
          </div>
        </div>
        <div class="as-section-head">
          <span class="fw-bold">Essential Mac Store Apps</span>
          <button class="cos-btn-ghost btn-sm" id="as-see-all-games">Arcade &amp; Games</button>
        </div>
        <div class="row g-2 mb-4">${topStore.map(storeAppRowMarkup).join("")}</div>
        <div class="as-section-head">
          <span class="fw-bold">Trending Android APKs (Aptoide + F-Droid API)</span>
          <button class="cos-btn-ghost btn-sm" id="as-see-all-apk">See All</button>
        </div>
        <div class="row g-2">
          ${
            apkLoading
              ? `<div class="col-12 small text-secondary">Loading live Android APKs...</div>`
              : topApks.length
                ? topApks.map(apkRowMarkup).join("")
                : `<div class="col-12 small text-secondary">No APKs loaded yet. Open Android APKs tab to search.</div>`
          }
        </div>
      `;
      body.querySelector("#as-hero-browse-apk").onclick = () => {
        category = "AndroidAPKs";
        syncNavButtons();
        render();
      };
      body.querySelector("#as-hero-upload-apk").onclick = () => {
        category = "InstallAPK";
        syncNavButtons();
        render();
      };
      body.querySelector("#as-see-all-games").onclick = () => {
        category = "Games";
        syncNavButtons();
        render();
      };
      body.querySelector("#as-see-all-apk").onclick = () => {
        category = "AndroidAPKs";
        syncNavButtons();
        render();
      };
      wireStoreRowActions();
      return;
    }

    body.innerHTML = `
      <div class="as-section-head">
        <span class="fw-bold">${escapeHtml(titles[category] || category)}</span>
        <span class="small text-secondary">${filteredApps.length} app(s)</span>
      </div>
      <div class="row g-2 mb-4">
        ${filteredApps.length ? filteredApps.map(storeAppRowMarkup).join("") : `<div class="col-12 small text-secondary">No built-in apps match this filter.</div>`}
      </div>
      ${
        category === "Games" && apkResults.length
          ? `<div class="as-section-head">
               <span class="fw-bold">Android Game APKs</span>
               <button class="cos-btn-ghost btn-sm" id="as-games-more-apk">Browse More</button>
             </div>
             <div class="row g-2">${apkResults.slice(0, 6).map(apkRowMarkup).join("")}</div>`
          : ""
      }
    `;
    body.querySelector("#as-games-more-apk")?.addEventListener("click", () => {
      category = "AndroidAPKs";
      apkQuery = "games";
      syncNavButtons();
      loadApkDiscover("games", "all");
    });
    wireStoreRowActions();
  }

  backBtn.onclick = () => {
    detailApk = null;
    render();
  };

  container.querySelector("#store-refresh-btn").onclick = () => {
    if (category === "AndroidAPKs" || category === "Discover") loadApkDiscover(apkQuery, apkSource);
    loadCatalog();
    syncInstalledApks();
  };

  container.querySelectorAll("[data-cat]").forEach((b) => {
    b.onclick = () => {
      detailApk = null;
      category = b.dataset.cat;
      syncNavButtons();
      render();
    };
  });

  let searchTimer = null;
  container.querySelector("#store-search").oninput = (e) => {
    query = e.target.value.toLowerCase().trim();
    if (category === "AndroidAPKs" && query.length >= 2) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        apkQuery = query;
        loadApkDiscover(apkQuery, apkSource);
      }, 360);
    } else {
      render();
    }
  };

  container.querySelector("#store-search").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && query) {
      e.preventDefault();
      detailApk = null;
      category = "AndroidAPKs";
      apkQuery = query;
      syncNavButtons();
      loadApkDiscover(apkQuery, apkSource);
    }
  });

  const unsubApk = on("apks:changed", () => {
    updateInstalledCount();
  });

  loadCatalog();
  syncInstalledApks();
  loadApkDiscover("games", "all");

  return () => unsubApk();
}

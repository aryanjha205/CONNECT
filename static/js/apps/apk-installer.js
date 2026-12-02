/**
 * CONNECT OS — APK Installer & Android Package Manager (Upload, Drag-Drop, URL, Finder & Sample APK)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { launchApp } from "./registry.js";
import { SF } from "../sf-icons.js";

export function mountApkInstaller(container, winObj, launchArgs = {}) {
  let inspectedApk = null;
  let pendingFileObj = null;
  let pendingFileId = launchArgs.fileId || null;
  let selectedApkId = launchArgs.apkId || null;
  let installedApks = osState.installedApks || [];

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">APK Manager</div>
        <button class="app-nav-btn active" id="apk-tab-install">${SF.download(15)} <span>Install APK</span></button>
        <button class="app-nav-btn" id="apk-tab-installed">${SF.layers(15)} <span>Installed (${installedApks.length})</span></button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <span class="fw-bold small">Android Package (.apk) Installer</span>
          <div class="d-flex gap-2">
            <button class="cos-btn-ghost" id="apk-sample-btn">Try Sample .apk</button>
            <label class="cos-btn-primary btn-sm m-0" style="cursor:pointer">
              Select .apk File
              <input type="file" id="apk-file-input" accept=".apk,application/vnd.android.package-archive,*/*" class="d-none" />
            </label>
          </div>
        </div>
        <div class="app-body-scroll" id="apk-body"></div>
      </div>
    </div>
  `;

  const body = container.querySelector("#apk-body");
  const tabInstallBtn = container.querySelector("#apk-tab-install");
  const tabInstalledBtn = container.querySelector("#apk-tab-installed");
  let mode = launchArgs.apkId ? "installed" : "install";

  async function refreshInstalled() {
    try {
      const res = await apiRequest("/api/apk/installed");
      installedApks = res.apks || [];
      osState.installedApks = installedApks;
      tabInstalledBtn.querySelector("span").textContent = `Installed (${installedApks.length})`;
      emit("apks:changed");
    } catch {}
  }

  async function inspectFromFile(file) {
    pendingFileObj = file;
    pendingFileId = null;
    body.innerHTML = `<div class="p-3 small text-secondary">Inspecting ${file.name} archive &amp; AndroidManifest.xml...</div>`;
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await apiRequest("/api/apk/inspect", { method: "POST", body: fd });
      inspectedApk = res.apk;
      mode = "install";
      render();
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger small">${err.message}</div>`;
    }
  }

  async function inspectFromCloudId(fileId) {
    pendingFileObj = null;
    pendingFileId = fileId;
    body.innerHTML = `<div class="p-3 small text-secondary">Inspecting APK from Finder...</div>`;
    try {
      const res = await apiRequest("/api/apk/inspect", {
        method: "POST",
        body: JSON.stringify({ file_id: fileId }),
      });
      inspectedApk = res.apk;
      mode = "install";
      render();
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger small">${err.message}</div>`;
    }
  }

  async function inspectFromUrl(url) {
    pendingFileObj = null;
    pendingFileId = null;
    body.innerHTML = `<div class="p-3 small text-secondary">Downloading &amp; inspecting APK from ${url}...</div>`;
    try {
      const res = await apiRequest("/api/apk/fetch-url", {
        method: "POST",
        body: JSON.stringify({ url }),
      });
      inspectedApk = res.apk;
      mode = "install";
      render();
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger small">${err.message}</div>`;
    }
  }

  function render() {
    tabInstallBtn.classList.toggle("active", mode === "install");
    tabInstalledBtn.classList.toggle("active", mode === "installed");

    if (mode === "installed") {
      if (selectedApkId) {
        const app = installedApks.find((x) => x.id === selectedApkId);
        if (app) {
          const iconSrc = app.icon_data_url || app.icon_url || "";
          body.innerHTML = `
            <div class="d-flex justify-content-between align-items-center mb-3">
              <button class="cos-btn-ghost btn-sm" id="apk-back-list">${SF.back(13)} All Installed APKs</button>
              <button class="cos-btn-ghost btn-sm" id="apk-open-store">Browse App Store APKs</button>
            </div>
            <div class="settings-group">
              <div class="d-flex align-items-center gap-3 flex-wrap mb-3">
                ${
                  iconSrc
                    ? `<img src="${iconSrc}" width="68" height="68" class="rounded-4" style="object-fit:cover;box-shadow:0 6px 16px rgba(0,0,0,0.3)" alt="${app.app_name}" />`
                    : `<div class="rounded-4 d-flex align-items-center justify-content-center text-white fw-bold" style="width:68px;height:68px;background:linear-gradient(135deg,#22c55e,#16a34a)">APK</div>`
                }
                <div class="flex-grow-1 min-w-0">
                  <h5 class="fw-bold mb-1">${app.app_name}</h5>
                  <div class="small text-secondary">${app.package_name} &bull; v${app.version || "1.0"}</div>
                  <div class="small text-secondary">${app.source || "Local APK"} &bull; ${((app.size || 0) / (1024 * 1024) >= 1 ? `${(app.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round((app.size || 0) / 1024))} KB`)}</div>
                </div>
              </div>
              ${app.summary ? `<p class="small text-secondary mb-3">${app.summary}</p>` : ""}
              <div class="d-flex gap-2 flex-wrap">
                ${app.apk_url && app.apk_url.startsWith("http") ? `<a class="cos-btn-primary btn-sm text-decoration-none" href="${app.apk_url}" target="_blank" rel="noopener">Download .apk File</a>` : ""}
                ${app.page_url ? `<button class="cos-btn-ghost btn-sm" id="apk-open-web">Open in Safari</button>` : ""}
                <button class="cos-btn-ghost btn-sm text-danger" id="apk-detail-del">Uninstall Package</button>
              </div>
            </div>
            <div class="settings-group">
              <div class="fw-bold small mb-2">Android Permissions (${(app.permissions || []).length})</div>
              <div class="d-flex flex-wrap gap-1">
                ${(app.permissions || []).length ? app.permissions.map((p) => `<span class="badge bg-primary bg-opacity-75">${p}</span>`).join("") : `<span class="small text-secondary">No permissions declared</span>`}
              </div>
            </div>
            <div class="settings-group">
              <div class="fw-bold small mb-2">Manifest &amp; Archive Contents</div>
              <pre class="small mb-0" style="max-height:150px;overflow:auto">${(app.sample_entries || []).join("\n")}</pre>
            </div>
          `;
          body.querySelector("#apk-back-list").onclick = () => {
            selectedApkId = null;
            render();
          };
          body.querySelector("#apk-open-store").onclick = () => launchApp("app-store");
          body.querySelector("#apk-open-web")?.addEventListener("click", () => launchApp("web-browser", { url: app.page_url }));
          body.querySelector("#apk-detail-del").onclick = async () => {
            await apiRequest(`/api/apk/${app.id}`, { method: "DELETE" });
            selectedApkId = null;
            await refreshInstalled();
            render();
          };
          return;
        }
      }
      if (installedApks.length === 0) {
        body.innerHTML = `<div class="text-center text-secondary py-5 small">No APK packages installed yet. Open <strong>App Store &rarr; Android APKs</strong>, upload a .apk file, paste an .apk URL, or click "Try Sample .apk".</div>`;
        return;
      }
      body.innerHTML = installedApks
        .map(
          (a) => {
            const iconSrc = a.icon_data_url || a.icon_url || "";
            return `
        <div class="settings-group mb-2">
          <div class="d-flex justify-content-between align-items-center gap-3">
            <div class="d-flex align-items-center gap-3 min-w-0">
              ${
                iconSrc
                  ? `<img src="${iconSrc}" width="46" height="46" class="rounded-3" style="object-fit:cover" alt="${a.app_name}" />`
                  : `<div class="rounded-3 d-flex align-items-center justify-content-center text-white fw-bold" style="width:46px;height:46px;background:linear-gradient(135deg,#22c55e,#16a34a)">APK</div>`
              }
              <div class="min-w-0">
                <div class="fw-bold text-truncate">${a.app_name}</div>
                <div class="small text-secondary text-truncate">${a.package_name} &bull; ${a.source || "APK"} &bull; v${a.version || "1.0"}</div>
              </div>
            </div>
            <div class="d-flex gap-2 flex-shrink-0">
              <button class="cos-btn-ghost" data-apk-open-detail="${a.id}">Inspect</button>
              <button class="cos-btn-ghost text-danger" data-apk-del="${a.id}">Uninstall</button>
            </div>
          </div>
          ${
            a.permissions?.length
              ? `<div class="mt-2 d-flex flex-wrap gap-1">${a.permissions.slice(0, 8).map((p) => `<span class="badge bg-secondary bg-opacity-50">${p}</span>`).join("")}</div>`
              : ""
          }
        </div>`;
          }
        )
        .join("");

      body.querySelectorAll("[data-apk-open-detail]").forEach((btn) => {
        btn.onclick = () => {
          selectedApkId = btn.dataset.apkOpenDetail;
          render();
        };
      });
      body.querySelectorAll("[data-apk-del]").forEach((btn) => {
        btn.onclick = async () => {
          await apiRequest(`/api/apk/${btn.dataset.apkDel}`, { method: "DELETE" });
          await refreshInstalled();
          render();
        };
      });
      return;
    }

    const cloudApks = osState.filesCache.filter((f) => !f.is_trashed && f.name.toLowerCase().endsWith(".apk"));
    if (!inspectedApk) {
      body.innerHTML = `
        <div id="apk-dropzone" class="settings-group text-center py-4" style="border:1.5px dashed var(--border-glass)">
          <div class="d-inline-flex align-items-center justify-content-center rounded-4 text-white mb-2" style="width:56px;height:56px;background:linear-gradient(135deg,#22c55e,#15803d);font-weight:700">APK</div>
          <h5 class="fw-bold mb-1">Drop or Select Android Package (.apk)</h5>
          <p class="small text-secondary mb-3">Inspect <code>AndroidManifest.xml</code>, permissions, and icon, then install directly to your Dock &amp; Launchpad.</p>
          <div class="d-flex justify-content-center gap-2 flex-wrap">
            <label class="cos-btn-primary px-4" style="cursor:pointer">
              Choose .apk File
              <input type="file" id="apk-drop-input" accept=".apk,application/vnd.android.package-archive,*/*" class="d-none" />
            </label>
            <button class="cos-btn-ghost" id="apk-inline-sample">Try Sample Android APK</button>
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-bold small mb-2">Install APK from Direct URL</div>
          <form id="apk-url-form" class="d-flex gap-2">
            <input type="url" id="apk-url-input" class="form-control form-control-sm cos-input" placeholder="https://example.com/app.apk" required />
            <button type="submit" class="cos-btn-primary btn-sm">Fetch &amp; Inspect</button>
          </form>
        </div>
        ${
          cloudApks.length
            ? `<div class="settings-group">
                <div class="fw-bold small mb-2">APK Files in Finder</div>
                ${cloudApks
                  .map(
                    (f) => `
                  <div class="d-flex justify-content-between align-items-center py-1 small">
                    <span>${f.name}</span>
                    <button class="cos-btn-ghost" data-cloud-apk="${f.id}">Inspect &amp; Install</button>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }
      `;

      const dz = body.querySelector("#apk-dropzone");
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
        if (e.dataTransfer?.files?.[0]) inspectFromFile(e.dataTransfer.files[0]);
      };

      body.querySelector("#apk-drop-input")?.addEventListener("change", (e) => {
        if (e.target.files?.[0]) inspectFromFile(e.target.files[0]);
      });
      body.querySelector("#apk-inline-sample")?.addEventListener("click", async () => {
        const res = await apiRequest("/api/apk/sample", { method: "POST" });
        inspectedApk = res.apk;
        pendingFileObj = null;
        pendingFileId = null;
        render();
      });
      body.querySelector("#apk-url-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        inspectFromUrl(body.querySelector("#apk-url-input").value.trim());
      });
      body.querySelectorAll("[data-cloud-apk]").forEach((b) => {
        b.onclick = () => inspectFromCloudId(b.dataset.cloudApk);
      });
      return;
    }

    const a = inspectedApk;
    body.innerHTML = `
      <div class="settings-group">
        <div class="d-flex align-items-center gap-3 mb-3">
          ${
            a.icon_data_url
              ? `<img src="${a.icon_data_url}" width="58" height="58" class="rounded-3" alt="${a.app_name}" />`
              : `<div class="rounded-3 d-flex align-items-center justify-content-center text-white fw-bold" style="width:58px;height:58px;background:linear-gradient(135deg,#22c55e,#16a34a)">APK</div>`
          }
          <div>
            <h5 class="fw-bold m-0">${a.app_name}</h5>
            <div class="small text-secondary">${a.package_name}</div>
            <div class="small text-secondary">${(a.size / 1024).toFixed(1)} KB &bull; ${a.entry_count} archive entries &bull; ${a.has_manifest ? "AndroidManifest.xml verified" : "Manifest not found"}</div>
          </div>
        </div>
        <div class="d-flex gap-2">
          <button class="cos-btn-primary px-4" id="apk-confirm-install">Install to Mac Dock &amp; Launchpad</button>
          <button class="cos-btn-ghost" id="apk-reset-btn">Choose Another</button>
        </div>
      </div>
      <div class="settings-group">
        <div class="fw-bold small mb-2">Detected Permissions (${a.permissions.length})</div>
        <div class="d-flex flex-wrap gap-1">
          ${a.permissions.length ? a.permissions.map((p) => `<span class="badge bg-primary bg-opacity-75">${p}</span>`).join("") : `<span class="small text-secondary">No explicit permissions detected</span>`}
        </div>
      </div>
      <div class="settings-group">
        <div class="fw-bold small mb-2">Package Contents</div>
        <pre class="small mb-0" style="max-height:140px;overflow:auto">${(a.sample_entries || []).join("\n")}</pre>
      </div>
    `;

    body.querySelector("#apk-reset-btn").onclick = () => {
      inspectedApk = null;
      render();
    };
    body.querySelector("#apk-confirm-install").onclick = async () => {
      const btn = body.querySelector("#apk-confirm-install");
      btn.disabled = true;
      btn.textContent = "Installing...";
      try {
        if (pendingFileObj) {
          const fd = new FormData();
          fd.append("file", pendingFileObj);
          await apiRequest("/api/apk/install", { method: "POST", body: fd });
        } else if (pendingFileId) {
          await apiRequest("/api/apk/install", { method: "POST", body: JSON.stringify({ file_id: pendingFileId }) });
        } else {
          await apiRequest("/api/apk/install", { method: "POST", body: JSON.stringify({ apk_meta: inspectedApk }) });
        }
        await refreshInstalled();
        pushNotification({ title: "APK Installed", body: `${a.app_name} added to Dock & Launchpad.`, app: "APK Installer" });
        inspectedApk = null;
        mode = "installed";
        render();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Install to Mac Dock & Launchpad";
        pushNotification({ title: "Install Failed", body: err.message, app: "APK Installer" });
      }
    };
  }

  container.querySelector("#apk-file-input").onchange = (e) => {
    if (e.target.files?.[0]) inspectFromFile(e.target.files[0]);
  };
  container.querySelector("#apk-sample-btn").onclick = async () => {
    const res = await apiRequest("/api/apk/sample", { method: "POST" });
    inspectedApk = res.apk;
    pendingFileObj = null;
    pendingFileId = null;
    mode = "install";
    render();
  };
  tabInstallBtn.onclick = () => {
    mode = "install";
    render();
  };
  tabInstalledBtn.onclick = () => {
    selectedApkId = null;
    mode = "installed";
    render();
  };

  winObj.onLaunchArgs = (args) => {
    if (args.apkId) {
      selectedApkId = args.apkId;
      mode = "installed";
      refreshInstalled().then(render);
    } else if (args.fileId) inspectFromCloudId(args.fileId);
    else if (args.apkUrl) inspectFromUrl(args.apkUrl);
  };

  refreshInstalled().then(() => {
    if (launchArgs.fileId) inspectFromCloudId(launchArgs.fileId);
    else if (launchArgs.apkUrl) inspectFromUrl(launchArgs.apkUrl);
    else render();
  });
}

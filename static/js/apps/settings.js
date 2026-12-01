/**
 * CONNECT OS — System Settings (Profile, Appearance, Wallpaper, Dock, Display, Offline/PWA, About)
 */
import { apiRequest, flushOfflineQueue } from "../api.js";
import { idbClearAll } from "../storage.js";
import { osState, pushNotification } from "../state.js";
import { WALLPAPERS, updatePreference, showShortcutsModal } from "../desktop.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

const ACCENTS = ["#0A84FF", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#06B6D4", "#EF4444"];

export function mountSettings(container, _winObj, launchArgs = {}) {
  let activeTab = launchArgs.tab || "appearance";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">System Settings</div>
        <button class="app-nav-btn ${activeTab === "profile" ? "active" : ""}" data-stab="profile">${SF.user(15)} <span>CONNECT ID</span></button>
        <button class="app-nav-btn ${activeTab === "appearance" ? "active" : ""}" data-stab="appearance">${SF.sun(15)} <span>Appearance</span></button>
        <button class="app-nav-btn ${activeTab === "wallpaper" ? "active" : ""}" data-stab="wallpaper">${SF.photo(15)} <span>Wallpaper</span></button>
        <button class="app-nav-btn ${activeTab === "dock" ? "active" : ""}" data-stab="dock">${SF.layers(15)} <span>Desktop &amp; Dock</span></button>
        <button class="app-nav-btn ${activeTab === "display" ? "active" : ""}" data-stab="display">${SF.volume(15)} <span>Sound &amp; Display</span></button>
        <button class="app-nav-btn ${activeTab === "offline" ? "active" : ""}" data-stab="offline">${SF.cloud(15)} <span>Sync &amp; Offline</span></button>
        <button class="app-nav-btn ${activeTab === "about" ? "active" : ""}" data-stab="about">${SF.info(15)} <span>About</span></button>
      </aside>
      <div class="app-main">
        <div class="app-body-scroll" id="set-body"></div>
      </div>
    </div>
  `;

  const body = container.querySelector("#set-body");

  async function renderTab() {
    const p = osState.preferences;
    const u = osState.user || {};

    if (activeTab === "profile") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Profile &amp; Account Security</h5>
        <div class="settings-group">
          <div class="mb-3">
            <label class="cos-label">Display Name</label>
            <div class="d-flex gap-2">
              <input type="text" id="set-display-name" class="form-control cos-input" value="${u.display_name || ""}" />
              <button class="cos-btn-primary" id="set-save-profile">Update</button>
            </div>
          </div>
          <div class="small text-secondary">Username: <strong>${u.username}</strong> &bull; Email: <strong>${u.email}</strong></div>
        </div>
        <div class="settings-group">
          <h6 class="fw-bold mb-2">Change Password</h6>
          <form id="set-pw-form" class="d-flex flex-column gap-2" style="max-width:360px">
            <input type="password" id="set-cur-pw" class="form-control cos-input" placeholder="Current password" required />
            <input type="password" id="set-new-pw" class="form-control cos-input" placeholder="New password (min 6 chars)" minlength="6" required />
            <button type="submit" class="cos-btn-primary">Update Password</button>
          </form>
        </div>
      `;
      body.querySelector("#set-save-profile").onclick = async () => {
        const display_name = body.querySelector("#set-display-name").value.trim();
        const res = await apiRequest("/api/auth/profile", {
          method: "PUT",
          body: JSON.stringify({ display_name }),
        });
        osState.user = res.user;
        pushNotification({ title: "Profile Updated", body: "Your display name has been saved.", app: "Settings" });
      };
      body.querySelector("#set-pw-form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          await apiRequest("/api/auth/change-password", {
            method: "POST",
            body: JSON.stringify({
              current_password: body.querySelector("#set-cur-pw").value,
              new_password: body.querySelector("#set-new-pw").value,
            }),
          });
          e.target.reset();
          pushNotification({ title: "Password Changed", body: "Your password was updated securely with bcrypt.", app: "Settings" });
        } catch (err) {
          pushNotification({ title: "Password Error", body: err.message, app: "Settings" });
        }
      };
    } else if (activeTab === "appearance") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Appearance &amp; Personalization</h5>
        <div class="settings-group">
          <div class="fw-semibold small mb-2">Theme Mode</div>
          <div class="d-flex gap-2">
            <button class="cos-btn-ghost d-inline-flex align-items-center gap-1 ${p.theme === "dark" ? "active" : ""}" id="set-theme-dark">${SF.moon(14)} Dark</button>
            <button class="cos-btn-ghost d-inline-flex align-items-center gap-1 ${p.theme === "light" ? "active" : ""}" id="set-theme-light">${SF.sun(14)} Light</button>
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-semibold small mb-2">Accent Color</div>
          <div class="d-flex gap-2 flex-wrap">
            ${ACCENTS.map((c) => `<button class="accent-dot ${p.accent_color === c ? "active" : ""}" style="background:${c}" data-accent="${c}"></button>`).join("")}
          </div>
        </div>
        <div class="settings-group d-flex justify-content-between align-items-center">
          <div>
            <div class="fw-semibold small">Reduce Motion</div>
            <div class="small text-secondary">Minimize window and dock animations</div>
          </div>
          <input type="checkbox" class="form-check-input" id="set-reduced-motion" ${p.reduced_motion ? "checked" : ""}>
        </div>
      `;
      body.querySelector("#set-theme-dark").onclick = () => updatePreference({ theme: "dark" }).then(renderTab);
      body.querySelector("#set-theme-light").onclick = () => updatePreference({ theme: "light" }).then(renderTab);
      body.querySelectorAll("[data-accent]").forEach((d) => {
        d.onclick = () => updatePreference({ accent_color: d.dataset.accent }).then(renderTab);
      });
      body.querySelector("#set-reduced-motion").onchange = (e) => updatePreference({ reduced_motion: e.target.checked });
    } else if (activeTab === "wallpaper") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Desktop Wallpaper</h5>
        <div class="row g-2 mb-3">
          ${WALLPAPERS.map(
            (w) => `
            <div class="col-6 col-md-4">
              <div class="wallpaper-swatch ${w.className} ${p.wallpaper === w.id ? "active" : ""}" data-wp="${w.id}">${w.name}</div>
            </div>`
          ).join("")}
        </div>
        <div class="settings-group">
          <div class="fw-semibold small mb-2">Custom Wallpaper URL or Local Image</div>
          <div class="d-flex gap-2 mb-2">
            <input type="url" id="set-wp-url" class="form-control cos-input" placeholder="https://example.com/wallpaper.jpg" value="${p.custom_wallpaper && p.custom_wallpaper.startsWith("http") ? p.custom_wallpaper : ""}" />
            <button class="cos-btn-primary" id="set-wp-apply-url">Apply</button>
          </div>
          <label class="cos-btn-ghost" style="cursor:pointer">
            Upload Custom Image
            <input type="file" id="set-wp-upload" accept="image/*" class="d-none" />
          </label>
        </div>
      `;
      body.querySelectorAll("[data-wp]").forEach((el) => {
        el.onclick = () => updatePreference({ wallpaper: el.dataset.wp }).then(renderTab);
      });
      body.querySelector("#set-wp-apply-url").onclick = () => {
        const url = body.querySelector("#set-wp-url").value.trim();
        if (url) updatePreference({ wallpaper: "custom", custom_wallpaper: url }).then(renderTab);
      };
      body.querySelector("#set-wp-upload").onchange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => updatePreference({ wallpaper: "custom", custom_wallpaper: reader.result }).then(renderTab);
        reader.readAsDataURL(file);
      };
    } else if (activeTab === "dock") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Dock, Desktop &amp; Widgets</h5>
        <div class="settings-group">
          <div class="cc-slider-label"><span>Dock Icon Size</span><span>${p.dock_size || 52}px</span></div>
          <input type="range" min="38" max="68" value="${p.dock_size || 52}" id="set-dock-size" class="cc-range" />
        </div>
        <div class="settings-group d-flex justify-content-between align-items-center">
          <span class="small fw-semibold">Dock Hover Magnification</span>
          <input type="checkbox" class="form-check-input" id="set-dock-mag" ${p.dock_magnification !== false ? "checked" : ""}>
        </div>
        <div class="settings-group d-flex justify-content-between align-items-center">
          <span class="small fw-semibold">Show Desktop Widgets</span>
          <input type="checkbox" class="form-check-input" id="set-show-widgets" ${p.show_desktop_widgets !== false ? "checked" : ""}>
        </div>
        <div class="settings-group d-flex justify-content-between align-items-center">
          <span class="small fw-semibold">Show Desktop Icons</span>
          <input type="checkbox" class="form-check-input" id="set-show-icons" ${p.show_desktop_icons !== false ? "checked" : ""}>
        </div>
        <button class="cos-btn-ghost" id="set-open-shortcuts">View Keyboard Shortcuts</button>
      `;
      body.querySelector("#set-dock-size").oninput = (e) => updatePreference({ dock_size: Number(e.target.value) });
      body.querySelector("#set-dock-mag").onchange = (e) => updatePreference({ dock_magnification: e.target.checked });
      body.querySelector("#set-show-widgets").onchange = (e) => updatePreference({ show_desktop_widgets: e.target.checked });
      body.querySelector("#set-show-icons").onchange = (e) => updatePreference({ show_desktop_icons: e.target.checked });
      body.querySelector("#set-open-shortcuts").onclick = showShortcutsModal;
    } else if (activeTab === "display") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Sound &amp; Display</h5>
        <div class="settings-group">
          <div class="cc-slider-label"><span>Display Brightness</span><span>${p.brightness ?? 100}%</span></div>
          <input type="range" min="35" max="100" value="${p.brightness ?? 100}" id="set-brightness" class="cc-range" />
        </div>
        <div class="settings-group">
          <div class="cc-slider-label"><span>Master Volume</span><span>${p.volume ?? 75}%</span></div>
          <input type="range" min="0" max="100" value="${p.volume ?? 75}" id="set-volume" class="cc-range" />
        </div>
        <div class="settings-group d-flex justify-content-between align-items-center">
          <span class="small fw-semibold">System UI &amp; Notification Sound Effects</span>
          <input type="checkbox" class="form-check-input" id="set-sfx" ${p.sound_effects !== false ? "checked" : ""}>
        </div>
      `;
      body.querySelector("#set-brightness").oninput = (e) => updatePreference({ brightness: Number(e.target.value) });
      body.querySelector("#set-volume").oninput = (e) => {
        const v = Number(e.target.value);
        audioFX.setVolume(v);
        updatePreference({ volume: v });
      };
      body.querySelector("#set-sfx").onchange = (e) => {
        audioFX.setSoundEffects(e.target.checked);
        updatePreference({ sound_effects: e.target.checked });
      };
    } else if (activeTab === "offline") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Cloud Sync, IndexedDB &amp; PWA</h5>
        <div class="settings-group small">
          <div>Connection Status: <strong class="${navigator.onLine ? "text-success" : "text-warning"}">${navigator.onLine ? "Online — MongoDB Atlas Active" : "Offline — IndexedDB Cache Active"}</strong></div>
          <div class="mt-1">Service Worker: <strong>${"serviceWorker" in navigator ? "Supported &amp; Registered" : "Unsupported"}</strong></div>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button class="cos-btn-primary" id="set-sync-now">Sync Offline Queue Now</button>
          <button class="cos-btn-ghost text-danger" id="set-clear-idb">Clear IndexedDB Local Cache</button>
          ${window.deferredPWAPrompt ? `<button class="cos-btn-ghost" id="set-install-pwa">Install CONNECT OS App (PWA)</button>` : ""}
        </div>
      `;
      body.querySelector("#set-sync-now").onclick = async () => {
        const count = await flushOfflineQueue();
        pushNotification({ title: "Cloud Sync", body: `Synced ${count} pending offline operation(s).`, app: "Settings" });
      };
      body.querySelector("#set-clear-idb").onclick = async () => {
        await idbClearAll();
        pushNotification({ title: "Cache Cleared", body: "Local IndexedDB cache cleared.", app: "Settings" });
      };
      body.querySelector("#set-install-pwa")?.addEventListener("click", async () => {
        window.deferredPWAPrompt.prompt();
        window.deferredPWAPrompt = null;
      });
    } else if (activeTab === "about") {
      let stats = { storage_bytes: 0, active_files: 0, folders: 0, notes_count: 0, events_count: 0 };
      try {
        stats = await apiRequest("/api/system/stats");
      } catch {}
      body.innerHTML = `
        <div class="text-center mb-3">
          <img src="/static/icons/connect-logo.svg" alt="CONNECT OS" width="64" height="64" class="mb-2" />
          <h4 class="fw-bold m-0">CONNECT OS 2.4.0</h4>
          <div class="small text-secondary">Horizon Web Desktop Edition</div>
        </div>
        <div class="settings-group small">
          <div class="d-flex justify-content-between py-1"><span>MongoDB Storage Used</span><strong>${(stats.storage_bytes / 1024).toFixed(1)} KB / 100 MB</strong></div>
          <div class="d-flex justify-content-between py-1"><span>Cloud Files &amp; Folders</span><strong>${stats.active_files} files, ${stats.folders} folders</strong></div>
          <div class="d-flex justify-content-between py-1"><span>Notes &amp; Events</span><strong>${stats.notes_count} notes, ${stats.events_count} events</strong></div>
        </div>
      `;
    }
  }

  container.querySelectorAll("[data-stab]").forEach((btn) => {
    btn.onclick = () => {
      container.querySelectorAll("[data-stab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeTab = btn.dataset.stab;
      renderTab();
    };
  });

  renderTab();
}

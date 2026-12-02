/**
 * CONNECT OS — macOS-Style System Settings (Ventura / Sonoma / Sequoia Layout)
 */
import { apiRequest, flushOfflineQueue } from "../api.js";
import { idbClearAll } from "../storage.js";
import { osState, pushNotification } from "../state.js";
import { WALLPAPERS, updatePreference, showShortcutsModal, startScreensaver } from "../desktop.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

const ACCENTS = ["#0A84FF", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#06B6D4", "#EF4444"];

const SETTINGS_NAV = [
  { id: "wifi", label: "Wi-Fi", color: "#0A84FF", icon: SF.wifi(13) },
  { id: "bluetooth", label: "Bluetooth", color: "#0A84FF", icon: SF.bluetooth(13) },
  { id: "offline", label: "Network & Sync", color: "#0A84FF", icon: SF.cloud(13) },
  { divider: true },
  { id: "notifications", label: "Notifications", color: "#EF4444", icon: SF.bellOff(13) },
  { id: "sound", label: "Sound", color: "#EC4899", icon: SF.volume(13) },
  { divider: true },
  { id: "general", label: "General", color: "#64748B", icon: SF.settings(13) },
  { id: "appearance", label: "Appearance", color: "#6366F1", icon: SF.sun(13) },
  { id: "accessibility", label: "Accessibility", color: "#007AFF", icon: SF.sparkles(13) },
  { id: "dock", label: "Desktop & Dock", color: "#0EA5E9", icon: SF.layers(13) },
  { id: "displays", label: "Displays", color: "#3B82F6", icon: SF.desktop(13) },
  { id: "wallpaper", label: "Wallpaper", color: "#06B6D4", icon: SF.photo(13) },
  { divider: true },
  { id: "profile", label: "Users & Password", color: "#475569", icon: SF.user(13) },
  { id: "privacy", label: "Privacy & Security", color: "#2563EB", icon: SF.info(13) },
];

export function mountSettings(container, _winObj, launchArgs = {}) {
  let activeTab = launchArgs.tab || "wallpaper";
  let navFilter = "";

  const uInit = osState.user || {};
  const initial = (uInit.display_name || uInit.username || "U")[0].toUpperCase();

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar" style="width:224px">
        <input type="search" id="set-nav-search" class="form-control form-control-sm cos-input mb-2" style="padding:4px 10px" placeholder="Search" />
        <div class="mac-set-profile-card ${activeTab === "profile" ? "active" : ""}" id="set-appleid-card">
          <div class="mac-set-avatar">${initial}</div>
          <div class="min-w-0">
            <div class="fw-bold small text-truncate">${uInit.display_name || uInit.username || "Mac User"}</div>
            <div class="text-secondary" style="font-size:0.7rem">Apple ID</div>
          </div>
        </div>
        <div id="set-nav-list" class="d-flex flex-column gap-1"></div>
      </aside>
      <div class="app-main">
        <div class="app-body-scroll" id="set-body"></div>
      </div>
    </div>
  `;

  const navList = container.querySelector("#set-nav-list");
  const body = container.querySelector("#set-body");
  const appleCard = container.querySelector("#set-appleid-card");

  function renderNav() {
    appleCard.classList.toggle("active", activeTab === "profile");
    navList.innerHTML = SETTINGS_NAV.filter((item) => item.divider || !navFilter || item.label.toLowerCase().includes(navFilter))
      .map((item) => {
        if (item.divider) return navFilter ? "" : `<div class="os-menu-divider my-1"></div>`;
        return `
          <button class="app-nav-btn ${activeTab === item.id ? "active" : ""}" data-stab="${item.id}">
            <span class="mac-set-badge" style="background:${item.color}">${item.icon}</span>
            <span>${item.label}</span>
          </button>`;
      })
      .join("");

    navList.querySelectorAll("[data-stab]").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.stab;
        renderNav();
        renderTab();
      };
    });
  }

  async function renderTab() {
    const p = osState.preferences;
    const u = osState.user || {};

    if (activeTab === "wifi") {
      const online = navigator.onLine && p.wifi_enabled !== false;
      const conn = navigator.connection || {};
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Wi-Fi</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <div>
              <div class="fw-semibold small">Wi-Fi</div>
              <div class="small text-secondary">${online ? "Connected to Cloud Network" : "Turned Off"}</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-wifi-sw" ${p.wifi_enabled !== false ? "checked" : ""}>
          </div>
          <div class="mac-set-row small">
            <span>Connection Speed</span>
            <span class="text-secondary">${conn.downlink ? conn.downlink + " Mbps" : "Broadband"} (${conn.effectiveType || "4g"})</span>
          </div>
          <div class="mac-set-row small">
            <span>Cloud Database</span>
            <span class="text-success fw-semibold">MongoDB Atlas Connected</span>
          </div>
        </div>
      `;
      body.querySelector("#set-wifi-sw").onchange = (e) => updatePreference({ wifi_enabled: e.target.checked }).then(renderTab);
    } else if (activeTab === "bluetooth") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Bluetooth</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <div>
              <div class="fw-semibold small">Bluetooth</div>
              <div class="small text-secondary">${p.bluetooth_enabled ? "Discoverable as Mac" : "Off"}</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-bt-sw" ${p.bluetooth_enabled ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <span class="small">Scan Nearby Devices (Web Bluetooth)</span>
            <button class="cos-btn-ghost" id="set-bt-scan">Scan...</button>
          </div>
        </div>
      `;
      body.querySelector("#set-bt-sw").onchange = (e) => updatePreference({ bluetooth_enabled: e.target.checked }).then(renderTab);
      body.querySelector("#set-bt-scan").onclick = async () => {
        if (!navigator.bluetooth) {
          pushNotification({ title: "Bluetooth", body: "Web Bluetooth API is not available in this browser.", app: "System Settings" });
          return;
        }
        try {
          const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
          pushNotification({ title: "Bluetooth Paired", body: `Connected to ${dev.name || "Device"}`, app: "System Settings" });
        } catch {}
      };
    } else if (activeTab === "notifications") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Notifications</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <div>
              <div class="fw-semibold small">Do Not Disturb</div>
              <div class="small text-secondary">Silence popup banners while logging alerts</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-dnd-sw" ${p.dnd_enabled ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <span class="small">Logged Notifications</span>
            <button class="cos-btn-ghost" id="set-clear-notifs">Clear (${osState.notifications.length})</button>
          </div>
        </div>
      `;
      body.querySelector("#set-dnd-sw").onchange = (e) => updatePreference({ dnd_enabled: e.target.checked });
      body.querySelector("#set-clear-notifs").onclick = () => {
        osState.notifications = [];
        renderTab();
      };
    } else if (activeTab === "sound") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Sound</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <span class="small fw-semibold">Output Volume</span>
            <div class="d-flex align-items-center gap-2" style="width:55%">
              <input type="range" min="0" max="100" value="${p.volume ?? 75}" id="set-volume" class="cc-range" />
              <span class="small text-secondary" style="width:38px">${p.volume ?? 75}%</span>
            </div>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Play user interface sound effects</span>
            <input type="checkbox" class="form-check-input" id="set-sfx" ${p.sound_effects !== false ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Alert Sound</span>
            <button class="cos-btn-ghost" id="set-test-chime">Test Chime</button>
          </div>
        </div>
      `;
      body.querySelector("#set-volume").oninput = (e) => {
        const v = Number(e.target.value);
        audioFX.setVolume(v);
        updatePreference({ volume: v });
      };
      body.querySelector("#set-sfx").onchange = (e) => {
        audioFX.setSoundEffects(e.target.checked);
        updatePreference({ sound_effects: e.target.checked });
      };
      body.querySelector("#set-test-chime").onclick = () => audioFX.playNotify();
    } else if (activeTab === "general") {
      let stats = { storage_bytes: 0, active_files: 0, folders: 0, notes_count: 0, events_count: 0 };
      try {
        stats = await apiRequest("/api/system/stats");
      } catch {}
      const pct = Math.min(100, Math.max(2, Math.round((stats.storage_bytes / (100 * 1024 * 1024)) * 100)));
      body.innerHTML = `
        <h5 class="fw-bold mb-3">General</h5>
        <div class="settings-group text-center">
          <img src="/static/icons/connect-logo.svg" alt="macOS" width="54" height="54" class="mb-2" />
          <div class="fw-bold">macOS 15.2</div>
          <div class="small text-secondary">WebCore M-Series &bull; Up to Date</div>
        </div>
        <div class="settings-group">
          <div class="d-flex justify-content-between small fw-semibold mb-1">
            <span>Macintosh HD (MongoDB Atlas)</span>
            <span>${(stats.storage_bytes / 1024).toFixed(1)} KB of 100 MB</span>
          </div>
          <div class="progress mb-2" style="height:8px;background:var(--surface-hover)">
            <div class="progress-bar" style="width:${pct}%;background:var(--accent)"></div>
          </div>
          <div class="small text-secondary">${stats.active_files} files &bull; ${stats.folders} folders &bull; ${stats.notes_count} notes &bull; ${stats.events_count} events</div>
        </div>
        <div class="settings-group">
          <div class="mac-set-row">
            <span class="small fw-semibold">Keyboard Shortcuts</span>
            <button class="cos-btn-ghost" id="set-gen-keys">View Shortcuts</button>
          </div>
        </div>
      `;
      body.querySelector("#set-gen-keys").onclick = showShortcutsModal;
    } else if (activeTab === "profile") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Users &amp; Password</h5>
        <div class="settings-group">
          <div class="mb-3">
            <label class="cos-label">Full Name</label>
            <div class="d-flex gap-2">
              <input type="text" id="set-display-name" class="form-control cos-input" value="${u.display_name || ""}" />
              <button class="cos-btn-primary" id="set-save-profile">Update</button>
            </div>
          </div>
          <div class="small text-secondary">Account Name: <strong>${u.username}</strong> &bull; Apple ID: <strong>${u.email}</strong></div>
        </div>
        <div class="settings-group">
          <h6 class="fw-bold mb-2">Change Password</h6>
          <form id="set-pw-form" class="d-flex flex-column gap-2" style="max-width:360px">
            <input type="password" id="set-cur-pw" class="form-control cos-input" placeholder="Current password" required />
            <input type="password" id="set-new-pw" class="form-control cos-input" placeholder="New password (min 6 chars)" minlength="6" required />
            <button type="submit" class="cos-btn-primary">Change Password</button>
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
        pushNotification({ title: "Profile Updated", body: "Your display name has been saved.", app: "System Settings" });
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
          pushNotification({ title: "Password Changed", body: "Password updated securely with bcrypt.", app: "System Settings" });
        } catch (err) {
          pushNotification({ title: "Password Error", body: err.message, app: "System Settings" });
        }
      };
    } else if (activeTab === "appearance") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Appearance</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <span class="small fw-semibold">Appearance Mode</span>
            <div class="mac-segmented">
              <button class="mac-seg-btn ${p.theme === "dark" ? "active" : ""}" id="set-theme-dark">${SF.moon(13)} Dark</button>
              <button class="mac-seg-btn ${p.theme === "light" ? "active" : ""}" id="set-theme-light">${SF.sun(13)} Light</button>
            </div>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Accent Color</span>
            <div class="d-flex gap-2 flex-wrap">
              ${ACCENTS.map((c) => `<button class="accent-dot ${p.accent_color === c ? "active" : ""}" style="background:${c}" data-accent="${c}"></button>`).join("")}
            </div>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Reduce Motion</span>
            <input type="checkbox" class="form-check-input" id="set-reduced-motion" ${p.reduced_motion ? "checked" : ""}>
          </div>
        </div>
      `;
      body.querySelector("#set-theme-dark").onclick = () => updatePreference({ theme: "dark" }).then(renderTab);
      body.querySelector("#set-theme-light").onclick = () => updatePreference({ theme: "light" }).then(renderTab);
      body.querySelectorAll("[data-accent]").forEach((d) => {
        d.onclick = () => updatePreference({ accent_color: d.dataset.accent }).then(renderTab);
      });
      body.querySelector("#set-reduced-motion").onchange = (e) => updatePreference({ reduced_motion: e.target.checked });
    } else if (activeTab === "accessibility") {
      const fontScale = Number(p.font_scale ?? 100);
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Accessibility</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Display Text Scale (${fontScale}%)</div>
              <div class="small text-secondary">Adjusts overall UI text sizing across macOS</div>
            </div>
            <input type="range" min="90" max="125" step="5" value="${fontScale}" id="set-font-scale" class="cc-range" style="width:45%" />
          </div>
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Reduce Transparency</div>
              <div class="small text-secondary">Improves legibility on windows, menus, and Dock</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-reduce-trans" ${p.reduce_transparency ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Increase Contrast</div>
              <div class="small text-secondary">Stronger borders and sharper element separation</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-high-contrast" ${p.high_contrast ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Reduce Motion</div>
              <div class="small text-secondary">Minimizes window &amp; dock animations</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-a11y-motion" ${p.reduced_motion ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Spoken Content Preview</div>
              <div class="small text-secondary">Test Web Speech voice output</div>
            </div>
            <button class="cos-btn-ghost btn-sm" id="set-speak-test">Speak Sample</button>
          </div>
        </div>
      `;
      body.querySelector("#set-font-scale").oninput = (e) =>
        updatePreference({ font_scale: Number(e.target.value) }).then(renderTab);
      body.querySelector("#set-reduce-trans").onchange = (e) =>
        updatePreference({ reduce_transparency: e.target.checked });
      body.querySelector("#set-high-contrast").onchange = (e) =>
        updatePreference({ high_contrast: e.target.checked });
      body.querySelector("#set-a11y-motion").onchange = (e) =>
        updatePreference({ reduced_motion: e.target.checked });
      body.querySelector("#set-speak-test").onclick = () => {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(new SpeechSynthesisUtterance("macOS Accessibility speech synthesis is active."));
        } else {
          pushNotification({ title: "Accessibility", body: "Speech synthesis unavailable in this browser.", app: "System Settings" });
        }
      };
    } else if (activeTab === "wallpaper") {
      const curWp = WALLPAPERS.find((w) => w.id === p.wallpaper);
      const heroCls = p.wallpaper === "custom" ? "" : (curWp?.className || "wp-big-sur");
      const heroStyle = p.wallpaper === "custom" && p.custom_wallpaper ? `background-image:url('${p.custom_wallpaper}')` : "";
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Wallpaper</h5>
        <div class="mac-wp-hero ${heroCls} mb-3" style="${heroStyle}">
          <div>
            <div class="fw-bold">${p.wallpaper === "custom" ? "Custom Wallpaper" : (curWp?.name || "Big Sur Waves")}</div>
            <div style="font-size:0.72rem;opacity:0.85">Active Desktop Wallpaper</div>
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-semibold small mb-2">macOS Dynamic &amp; Curated Wallpapers (${WALLPAPERS.length})</div>
          <div class="row g-2">
            ${WALLPAPERS.map(
              (w) => `
              <div class="col-6 col-md-4">
                <div class="wallpaper-swatch ${w.className} ${p.wallpaper === w.id ? "active" : ""}" data-wp="${w.id}">${w.name}</div>
              </div>`
            ).join("")}
          </div>
        </div>
        <div class="settings-group">
          <div class="fw-semibold small mb-2">Custom Wallpaper URL or Image</div>
          <div class="d-flex gap-2 mb-2">
            <input type="url" id="set-wp-url" class="form-control cos-input" placeholder="https://example.com/wallpaper.jpg" value="${p.custom_wallpaper && p.custom_wallpaper.startsWith("http") ? p.custom_wallpaper : ""}" />
            <button class="cos-btn-primary" id="set-wp-apply-url">Apply</button>
          </div>
          <label class="cos-btn-ghost" style="cursor:pointer">
            Add Photo from Computer...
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
        <h5 class="fw-bold mb-3">Desktop &amp; Dock</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <span class="small fw-semibold">Dock Size (${p.dock_size || 48}px)</span>
            <input type="range" min="36" max="66" value="${p.dock_size || 48}" id="set-dock-size" class="cc-range" style="width:52%" />
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Magnification</span>
            <input type="checkbox" class="form-check-input" id="set-dock-mag" ${p.dock_magnification !== false ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Show Desktop Widgets</span>
            <input type="checkbox" class="form-check-input" id="set-show-widgets" ${p.show_desktop_widgets ? "checked" : ""}>
          </div>
          <div class="mac-set-row">
            <span class="small fw-semibold">Show Macintosh HD &amp; Icons on Desktop</span>
            <input type="checkbox" class="form-check-input" id="set-show-icons" ${p.show_desktop_icons !== false ? "checked" : ""}>
          </div>
        </div>
      `;
      body.querySelector("#set-dock-size").oninput = (e) => updatePreference({ dock_size: Number(e.target.value) });
      body.querySelector("#set-dock-mag").onchange = (e) => updatePreference({ dock_magnification: e.target.checked });
      body.querySelector("#set-show-widgets").onchange = (e) => updatePreference({ show_desktop_widgets: e.target.checked });
      body.querySelector("#set-show-icons").onchange = (e) => updatePreference({ show_desktop_icons: e.target.checked });
    } else if (activeTab === "displays") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Displays</h5>
        <div class="settings-group">
          <div class="mac-set-row">
            <span class="small fw-semibold">Brightness (${p.brightness ?? 100}%)</span>
            <input type="range" min="35" max="100" value="${p.brightness ?? 100}" id="set-brightness" class="cc-range" style="width:52%" />
          </div>
          <div class="mac-set-row">
            <div>
              <div class="small fw-semibold">Night Shift</div>
              <div class="small text-secondary">Shifts display colors to warmer spectrum</div>
            </div>
            <input type="checkbox" class="form-check-input" id="set-night-shift" ${p.night_shift ? "checked" : ""}>
          </div>
          <div class="mac-set-row small">
            <span>Resolution</span>
            <span class="text-secondary">${window.innerWidth} &times; ${window.innerHeight} (Retina WebCore)</span>
          </div>
        </div>
      `;
      body.querySelector("#set-brightness").oninput = (e) => updatePreference({ brightness: Number(e.target.value) });
      body.querySelector("#set-night-shift").onchange = (e) => updatePreference({ night_shift: e.target.checked });
    } else if (activeTab === "offline") {
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Network &amp; Offline Sync</h5>
        <div class="settings-group small">
          <div class="mac-set-row">
            <span>Cloud Status</span>
            <strong class="${navigator.onLine ? "text-success" : "text-warning"}">${navigator.onLine ? "Online — MongoDB Atlas" : "Offline — IndexedDB"}</strong>
          </div>
          <div class="mac-set-row">
            <span>Service Worker PWA</span>
            <strong>${"serviceWorker" in navigator ? "Active" : "Unsupported"}</strong>
          </div>
        </div>
        <div class="d-flex gap-2 flex-wrap">
          <button class="cos-btn-primary" id="set-sync-now">Sync Offline Queue</button>
          <button class="cos-btn-ghost text-danger" id="set-clear-idb">Clear Local Cache</button>
          ${window.deferredPWAPrompt ? `<button class="cos-btn-ghost" id="set-install-pwa">Install Mac Web App (PWA)</button>` : ""}
        </div>
      `;
      body.querySelector("#set-sync-now").onclick = async () => {
        const count = await flushOfflineQueue();
        pushNotification({ title: "Cloud Sync", body: `Synced ${count} pending operation(s).`, app: "System Settings" });
      };
      body.querySelector("#set-clear-idb").onclick = async () => {
        await idbClearAll();
        pushNotification({ title: "Cache Cleared", body: "Local IndexedDB cache cleared.", app: "System Settings" });
      };
      body.querySelector("#set-install-pwa")?.addEventListener("click", async () => {
        window.deferredPWAPrompt.prompt();
        window.deferredPWAPrompt = null;
      });
    } else if (activeTab === "privacy") {
      const apks = osState.installedApks || [];
      const autoLock = Number(p.auto_lock_minutes ?? 0);
      body.innerHTML = `
        <h5 class="fw-bold mb-3">Privacy &amp; Security</h5>
        <div class="settings-group small">
          <div class="mac-set-row"><span>Password Hashing</span><strong>bcrypt (12 rounds)</strong></div>
          <div class="mac-set-row"><span>Session Token</span><strong>Signed HS256 JWT + Revocation List</strong></div>
          <div class="mac-set-row"><span>Installed APK Packages</span><strong>${apks.length} package(s)</strong></div>
          <div class="mac-set-row">
            <span>Auto-Lock After Inactivity</span>
            <select id="set-auto-lock" class="form-select form-select-sm cos-input" style="width:auto">
              <option value="0" ${autoLock === 0 ? "selected" : ""}>Never</option>
              <option value="2" ${autoLock === 2 ? "selected" : ""}>2 Minutes</option>
              <option value="5" ${autoLock === 5 ? "selected" : ""}>5 Minutes</option>
              <option value="15" ${autoLock === 15 ? "selected" : ""}>15 Minutes</option>
              <option value="30" ${autoLock === 30 ? "selected" : ""}>30 Minutes</option>
            </select>
          </div>
          <div class="mac-set-row">
            <span>Screen Saver</span>
            <button class="cos-btn-ghost btn-sm" id="set-start-ss">Start Screen Saver</button>
          </div>
        </div>
      `;
      body.querySelector("#set-auto-lock").onchange = (e) =>
        updatePreference({ auto_lock_minutes: Number(e.target.value) });
      body.querySelector("#set-start-ss").onclick = () => startScreensaver();
    }
  }

  container.querySelector("#set-nav-search").oninput = (e) => {
    navFilter = e.target.value.toLowerCase().trim();
    renderNav();
  };
  appleCard.onclick = () => {
    activeTab = "profile";
    renderNav();
    renderTab();
  };

  renderNav();
  renderTab();
}

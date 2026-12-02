/**
 * CONNECT OS — Top Menu Bar, App Menus, Control Center, Notification Center & Toasts
 */
import { osState, on, pushNotification } from "./state.js";
import { audioFX } from "./audio-fx.js";
import { launchApp, getAppDef } from "./apps/registry.js";
import {
  getActiveWindow,
  closeWindow,
  minimizeWindow,
  toggleMaximize,
  snapWindow,
  toggleShowDesktop,
  cascadeWindows,
  tileAllWindows,
} from "./window-manager.js";
import {
  updatePreference,
  toggleSpacesOverlay,
  showAboutModal,
  showShortcutsModal,
  showMissionControl,
  showForceQuitModal,
  captureDesktopScreenshot,
  showClipboardModal,
  startScreensaver,
} from "./desktop.js";
import { openSpotlight } from "./spotlight.js";
import { SF } from "./sf-icons.js";

let activeMenuDropdown = null;

export function initMenuBar({ onLock, onLogout, onReplayBoot }) {
  const connectBtn = document.getElementById("connect-menu-btn");
  const connectDrop = document.getElementById("connect-menu-dropdown");

  connectBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = !connectDrop.classList.contains("hidden");
    closeAllPopovers();
    if (!isOpen) {
      _renderConnectMenu(connectDrop, { onLock, onLogout, onReplayBoot });
      connectDrop.classList.remove("hidden");
      activeMenuDropdown = connectDrop;
    }
  });

  document.getElementById("spotlight-trigger-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllPopovers();
    openSpotlight();
  });

  document.getElementById("siri-tray-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllPopovers();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      try {
        const rec = new SR();
        rec.lang = "en-US";
        pushNotification({ title: "Siri Listening...", body: "Speak a command or question.", app: "Siri" });
        rec.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript;
          if (transcript) launchApp("ai-assistant", { prompt: transcript });
        };
        rec.onerror = () => launchApp("ai-assistant");
        rec.start();
        return;
      } catch {}
    }
    launchApp("ai-assistant");
  });

  document.getElementById("spaces-indicator-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeAllPopovers();
    toggleSpacesOverlay();
  });

  document.getElementById("wifi-tray-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    _toggleTrayPopover("wifi-popover", _renderWifiPopover);
  });

  document.getElementById("battery-tray-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    _toggleTrayPopover("battery-popover", _renderBatteryPopover);
  });

  document.getElementById("control-center-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const cc = document.getElementById("control-center");
    const open = cc.classList.contains("hidden");
    closeAllPopovers();
    if (open) {
      renderControlCenter();
      cc.classList.remove("hidden");
    }
  });

  document.getElementById("notification-center-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const nc = document.getElementById("notification-center");
    const open = nc.classList.contains("hidden");
    closeAllPopovers();
    if (open) {
      document.getElementById("notif-badge-dot")?.classList.add("hidden");
      renderNotificationCenter();
      nc.classList.remove("hidden");
    }
  });

  document.addEventListener("click", (e) => {
    if (
      !e.target.closest(".menu-dropdown-wrap") &&
      !e.target.closest(".tray-popover-wrap") &&
      !e.target.closest("#control-center") &&
      !e.target.closest("#notification-center") &&
      !e.target.closest("#spaces-overlay")
    ) {
      closeAllPopovers();
    }
  });

  on("window:focused", updateActiveAppMenus);
  on("space:changed", (space) => {
    const el = document.getElementById("spaces-indicator-text");
    if (el) el.textContent = `${space}`;
  });
  on("notifications:changed", () => {
    const nc = document.getElementById("notification-center");
    if (nc && nc.classList.contains("hidden")) {
      document.getElementById("notif-badge-dot")?.classList.remove("hidden");
    } else {
      renderNotificationCenter();
    }
  });
  on("toast:show", showToast);
  on("preferences:changed", () => {
    const cc = document.getElementById("control-center");
    if (cc && !cc.classList.contains("hidden")) renderControlCenter();
  });

  _initClock();
  _initBatteryMonitor();
  updateActiveAppMenus(null);
}

export function closeAllPopovers() {
  document.querySelectorAll(".os-dropdown-menu, .tray-popover").forEach((el) => el.classList.add("hidden"));
  document.getElementById("control-center")?.classList.add("hidden");
  document.getElementById("notification-center")?.classList.add("hidden");
  document.getElementById("spaces-overlay")?.classList.add("hidden");
  activeMenuDropdown = null;
}

function _renderConnectMenu(drop, { onLock, onLogout, onReplayBoot }) {
  drop.innerHTML = "";
  const items = [
    { label: "About This Mac", action: showAboutModal },
    { divider: true },
    { label: "System Settings...", action: () => launchApp("settings") },
    { label: "App Store...", action: () => launchApp("app-store") },
    { label: "APK Installer...", action: () => launchApp("apk-installer") },
    { label: "Activity Monitor...", action: () => launchApp("task-manager") },
    { divider: true },
    { label: "Mission Control", action: showMissionControl },
    { label: "Virtual Desktops", action: toggleSpacesOverlay },
    { label: "Take Screenshot", action: captureDesktopScreenshot },
    { label: "Clipboard History", action: showClipboardModal },
    { divider: true },
    { label: "Force Quit Applications...", action: showForceQuitModal },
    { label: "Start Screen Saver", action: startScreensaver },
    { label: "Restart...", action: onReplayBoot },
    { label: "Lock Screen", shortcut: "Alt+L", action: onLock },
    { label: `Log Out ${osState.user?.username || ""}...`, action: onLogout },
  ];
  _populateDropdown(drop, items);
}

function _populateDropdown(drop, items) {
  drop.innerHTML = "";
  items.forEach((item) => {
    if (item.divider) {
      const div = document.createElement("div");
      div.className = "os-menu-divider";
      drop.appendChild(div);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "os-menu-action";
    btn.innerHTML = `<span>${item.label}</span>${item.shortcut ? `<span class="menu-shortcut">${item.shortcut}</span>` : ""}`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllPopovers();
      item.action?.();
    });
    drop.appendChild(btn);
  });
}

export function updateActiveAppMenus(win) {
  const label = document.getElementById("active-app-label");
  const container = document.getElementById("app-menus-container");
  if (!label || !container) return;

  const appDef = win ? getAppDef(win.appId) : null;
  label.textContent = appDef ? appDef.name : "Finder";

  const menus = [
    {
      name: "File",
      items: [
        { label: "New Finder Window", action: () => launchApp("file-manager", { forceNew: true }) },
        { label: "New Note", action: () => launchApp("notes", { createNew: true }) },
        { label: "New Text File", action: () => launchApp("text-editor", { forceNew: true }) },
        { divider: true },
        ...(win ? [{ label: "Close Window", shortcut: "Alt+W", action: () => closeWindow(win.id) }] : []),
      ],
    },
    {
      name: "Edit",
      items: [
        { label: "Copy", shortcut: "Ctrl+C", action: () => document.execCommand?.("copy") },
        { label: "Select All", shortcut: "Ctrl+A", action: () => document.execCommand?.("selectAll") },
        { divider: true },
        { label: "Spotlight Search...", shortcut: "Alt+Space", action: openSpotlight },
      ],
    },
    {
      name: "View",
      items: [
        { label: "Toggle Dark / Light Mode", action: () => updatePreference({ theme: osState.preferences.theme === "dark" ? "light" : "dark" }) },
        { label: osState.preferences.show_desktop_widgets ? "Hide Desktop Widgets" : "Show Desktop Widgets", action: () => updatePreference({ show_desktop_widgets: !osState.preferences.show_desktop_widgets }) },
        { label: "Show Virtual Desktops", action: toggleSpacesOverlay },
      ],
    },
    {
      name: "Go",
      items: [
        { label: "Finder", action: () => launchApp("file-manager") },
        { label: "Launchpad", action: () => launchApp("launchpad") },
        { label: "Terminal", action: () => launchApp("terminal") },
        { label: "Connect AI", action: () => launchApp("ai-assistant") },
      ],
    },
    {
      name: "Window",
      items: [
        ...(win
          ? [
              { label: "Minimize", shortcut: "Alt+M", action: () => minimizeWindow(win.id) },
              { label: "Zoom", action: () => toggleMaximize(win.id) },
              { label: "Tile Window to Left", shortcut: "Alt+Left", action: () => snapWindow(win.id, "left") },
              { label: "Tile Window to Right", shortcut: "Alt+Right", action: () => snapWindow(win.id, "right") },
              { divider: true },
            ]
          : []),
        { label: "Cascade Windows", action: cascadeWindows },
        { label: "Tile All Windows", action: tileAllWindows },
        { label: "Show Desktop", shortcut: "Alt+D", action: toggleShowDesktop },
        { label: "Activity Monitor", action: () => launchApp("task-manager") },
      ],
    },
    {
      name: "Help",
      items: [
        { label: "Keyboard Shortcuts", action: showShortcutsModal },
        { label: "Ask Connect AI", action: () => launchApp("ai-assistant") },
      ],
    },
  ];

  container.innerHTML = "";
  menus.forEach((m) => {
    const wrap = document.createElement("div");
    wrap.className = "menu-dropdown-wrap";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "menu-item";
    btn.textContent = m.name;
    const drop = document.createElement("div");
    drop.className = "os-dropdown-menu hidden";
    _populateDropdown(drop, m.items);

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasOpen = !drop.classList.contains("hidden");
      closeAllPopovers();
      if (!wasOpen) {
        drop.classList.remove("hidden");
        activeMenuDropdown = drop;
      }
    });

    wrap.appendChild(btn);
    wrap.appendChild(drop);
    container.appendChild(wrap);
  });
}

function _toggleTrayPopover(id, renderFn) {
  const pop = document.getElementById(id);
  if (!pop) return;
  const open = pop.classList.contains("hidden");
  closeAllPopovers();
  if (open) {
    renderFn(pop);
    pop.classList.remove("hidden");
  }
}

function _renderWifiPopover(pop) {
  const online = navigator.onLine && osState.preferences.wifi_enabled !== false;
  const conn = navigator.connection || {};
  pop.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-2">
      <strong>Wi-Fi Network</strong>
      <div class="form-check form-switch m-0">
        <input class="form-check-input" type="checkbox" id="pop-wifi-toggle" ${osState.preferences.wifi_enabled ? "checked" : ""}>
      </div>
    </div>
    <div class="small text-secondary mb-1">Status: <strong class="${online ? "text-success" : "text-warning"}">${online ? "Connected (Cloud Sync Active)" : "Offline Mode"}</strong></div>
    <div class="small text-secondary">Type: ${conn.effectiveType || "Broadband"} &bull; Downlink: ${conn.downlink ? conn.downlink + " Mbps" : "High Speed"}</div>
  `;
  pop.querySelector("#pop-wifi-toggle")?.addEventListener("change", (e) => {
    updatePreference({ wifi_enabled: e.target.checked });
    _renderWifiPopover(pop);
  });
}

let batteryInfo = { level: 1, charging: true, supported: false };

function _initBatteryMonitor() {
  if ("getBattery" in navigator) {
    navigator.getBattery().then((bat) => {
      const syncBat = () => {
        batteryInfo = { level: bat.level, charging: bat.charging, supported: true };
        const pct = Math.round(bat.level * 100);
        const label = document.getElementById("battery-pct-label");
        const fill = document.getElementById("battery-fill-rect");
        if (label) label.textContent = `${pct}%`;
        if (fill) fill.setAttribute("width", String(Math.max(2, (pct / 100) * 17)));
      };
      syncBat();
      bat.addEventListener("levelchange", syncBat);
      bat.addEventListener("chargingchange", syncBat);
    }).catch(() => {});
  }
}

function _renderBatteryPopover(pop) {
  const pct = Math.round(batteryInfo.level * 100);
  pop.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-1">
      <strong>Power &amp; Battery</strong>
      <span class="badge bg-primary">${pct}%</span>
    </div>
    <div class="small text-secondary">${batteryInfo.supported ? (batteryInfo.charging ? "Charging / AC Power" : "Running on Battery") : "AC Power Connected"}</div>
    <button type="button" id="pop-power-tm" class="cos-btn-ghost w-100 mt-2">Open Activity Monitor</button>
  `;
  pop.querySelector("#pop-power-tm")?.addEventListener("click", () => {
    closeAllPopovers();
    launchApp("task-manager");
  });
}

export function renderControlCenter() {
  const cc = document.getElementById("control-center");
  if (!cc) return;
  const p = osState.preferences;

  cc.innerHTML = `
    <div class="cc-grid">
      <div class="cc-tile ${p.wifi_enabled ? "active" : ""}" id="cc-wifi">
        <div class="cc-tile-icon">${SF.wifi(15)}</div>
        <div><div class="cc-tile-title">Wi-Fi</div><div class="cc-tile-sub">${p.wifi_enabled && navigator.onLine ? "Connected" : "Off"}</div></div>
      </div>
      <div class="cc-tile ${p.bluetooth_enabled ? "active" : ""}" id="cc-bt">
        <div class="cc-tile-icon">${SF.bluetooth(15)}</div>
        <div><div class="cc-tile-title">Bluetooth</div><div class="cc-tile-sub">${p.bluetooth_enabled ? "On" : "Off"}</div></div>
      </div>
      <div class="cc-tile ${p.theme === "dark" ? "active" : ""}" id="cc-theme">
        <div class="cc-tile-icon">${p.theme === "dark" ? SF.moon(15) : SF.sun(15)}</div>
        <div><div class="cc-tile-title">Appearance</div><div class="cc-tile-sub">${p.theme === "dark" ? "Dark" : "Light"}</div></div>
      </div>
      <div class="cc-tile ${p.dnd_enabled ? "active" : ""}" id="cc-dnd">
        <div class="cc-tile-icon">${SF.bellOff(15)}</div>
        <div><div class="cc-tile-title">Focus</div><div class="cc-tile-sub">${p.dnd_enabled ? "Do Not Disturb" : "Active"}</div></div>
      </div>
    </div>

    <div class="cc-slider-card">
      <div class="cc-slider-label"><span>Display Brightness</span><span>${p.brightness ?? 100}%</span></div>
      <input type="range" min="35" max="100" value="${p.brightness ?? 100}" class="cc-range" id="cc-brightness-range" />
    </div>

    <div class="cc-slider-card">
      <div class="cc-slider-label"><span>Master Volume</span><span>${p.volume ?? 75}%</span></div>
      <input type="range" min="0" max="100" value="${p.volume ?? 75}" class="cc-range" id="cc-volume-range" />
    </div>

    <div class="cc-slider-card d-flex justify-content-between align-items-center">
      <div>
        <div class="cc-tile-title">Night Shift</div>
        <div class="cc-tile-sub">${p.night_shift ? "Warm display filter active" : "Off"}</div>
      </div>
      <input type="checkbox" class="form-check-input" id="cc-night-shift" ${p.night_shift ? "checked" : ""}>
    </div>

    <div class="cc-slider-card d-flex justify-content-between align-items-center" style="cursor:pointer" id="cc-now-playing">
      <div>
        <div class="cc-tile-title">${osState.nowPlaying.title}</div>
        <div class="cc-tile-sub">${osState.nowPlaying.artist}</div>
      </div>
      <span class="badge bg-secondary">${osState.nowPlaying.playing ? "Playing" : "Open Music"}</span>
    </div>
  `;

  cc.querySelector("#cc-wifi").onclick = () => updatePreference({ wifi_enabled: !p.wifi_enabled });
  cc.querySelector("#cc-bt").onclick = async () => {
    const next = !p.bluetooth_enabled;
    await updatePreference({ bluetooth_enabled: next });
    if (next && navigator.bluetooth) {
      pushNotification({ title: "Bluetooth Enabled", body: "Web Bluetooth ready for pairing in Settings.", app: "System" });
    }
  };
  cc.querySelector("#cc-theme").onclick = () => updatePreference({ theme: p.theme === "dark" ? "light" : "dark" });
  cc.querySelector("#cc-dnd").onclick = () => updatePreference({ dnd_enabled: !p.dnd_enabled });
  cc.querySelector("#cc-night-shift").onchange = (e) => updatePreference({ night_shift: e.target.checked });

  cc.querySelector("#cc-brightness-range").oninput = (e) => updatePreference({ brightness: Number(e.target.value) });
  cc.querySelector("#cc-volume-range").oninput = (e) => {
    const vol = Number(e.target.value);
    audioFX.setVolume(vol);
    updatePreference({ volume: vol });
  };
  cc.querySelector("#cc-now-playing").onclick = () => {
    closeAllPopovers();
    launchApp("music-player");
  };
}

export function renderNotificationCenter() {
  const nc = document.getElementById("notification-center");
  if (!nc) return;
  const now = new Date();
  nc.innerHTML = `
    <div class="d-flex justify-content-between align-items-center">
      <div>
        <div class="fw-bold">${now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</div>
        <div class="small text-secondary">${osState.notifications.length} Notification${osState.notifications.length === 1 ? "" : "s"}</div>
      </div>
      <button type="button" id="nc-clear-btn" class="cos-btn-ghost">Clear All</button>
    </div>
    <div class="nc-item d-flex justify-content-between align-items-center">
      <span class="small fw-semibold">Do Not Disturb</span>
      <input type="checkbox" class="form-check-input" id="nc-dnd-toggle" ${osState.preferences.dnd_enabled ? "checked" : ""}>
    </div>
    <div class="d-flex flex-column gap-2" id="nc-list">
      ${
        osState.notifications.length === 0
          ? `<div class="text-center text-secondary small py-4">No new notifications</div>`
          : osState.notifications
              .map(
                (n) => `
          <div class="nc-item">
            <div class="d-flex justify-content-between small mb-1">
              <strong style="color:var(--accent)">${n.app}</strong>
              <span class="text-secondary">${n.time}</span>
            </div>
            <div class="fw-semibold small">${n.title}</div>
            <div class="small text-secondary">${n.body}</div>
          </div>`
              )
              .join("")
      }
    </div>
  `;
  nc.querySelector("#nc-clear-btn")?.addEventListener("click", () => {
    osState.notifications = [];
    renderNotificationCenter();
  });
  nc.querySelector("#nc-dnd-toggle")?.addEventListener("change", (e) => {
    updatePreference({ dnd_enabled: e.target.checked });
  });
}

function showToast(notif) {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const el = document.createElement("div");
  el.className = "cos-toast";
  el.innerHTML = `
    <div class="d-flex justify-content-between small mb-1">
      <strong style="color:var(--accent)">${notif.app}</strong>
      <span class="text-secondary">${notif.time}</span>
    </div>
    <div class="fw-semibold small">${notif.title}</div>
    <div class="small text-secondary">${notif.body}</div>
  `;
  container.appendChild(el);
  audioFX.playNotify();
  setTimeout(() => el.remove(), 4200);
}

function _initClock() {
  const update = () => {
    const el = document.getElementById("menubar-datetime");
    if (!el) return;
    const now = new Date();
    const wk = now.toLocaleDateString([], { weekday: "short" });
    const mo = now.toLocaleDateString([], { month: "short" });
    const dy = String(now.getDate()).padStart(2, "0");
    const yr = now.getFullYear();
    const t = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    el.innerHTML = `${wk} ${mo} ${dy} ${yr} &nbsp;&nbsp;${t}`;
  };
  update();
  setInterval(update, 1000);
}

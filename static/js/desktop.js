/**
 * CONNECT OS — Desktop Layer (Wallpapers, Icons, Widgets, Context Menu, Spaces, System Modals)
 */
import { osState, on, emit, pushNotification } from "./state.js";
import { apiRequest } from "./api.js";
import { launchApp, getAllApps } from "./apps/registry.js";
import { switchSpace, moveWindowToSpace, getActiveWindow, closeWindow, focusWindow, restoreWindow } from "./window-manager.js";
import { SF } from "./sf-icons.js";

export const WALLPAPERS = [
  { id: "aurora-connect", name: "Big Sur Waves", className: "wp-aurora-connect" },
  { id: "sonoma", name: "Sonoma Horizon", className: "wp-sonoma" },
  { id: "sequoia", name: "Sequoia Forest", className: "wp-sequoia" },
  { id: "ventura", name: "Ventura Bloom", className: "wp-ventura" },
  { id: "monterey", name: "Monterey Dusk", className: "wp-monterey" },
  { id: "catalina", name: "Catalina Coast", className: "wp-catalina" },
  { id: "mojave", name: "Mojave Night", className: "wp-mojave" },
  { id: "sierra-peaks", name: "Sierra Sunset", className: "wp-sierra-peaks" },
  { id: "midnight-nebula", name: "Midnight Studio", className: "wp-midnight-nebula" },
  { id: "ocean-glass", name: "Ocean Glass", className: "wp-ocean-glass" },
  { id: "solar-horizon", name: "Solar Horizon", className: "wp-solar-horizon" },
  { id: "emerald-prism", name: "Emerald Prism", className: "wp-emerald-prism" },
];

export function applyPreferencesToDOM() {
  const p = osState.preferences;
  const html = document.documentElement;
  html.setAttribute("data-theme", p.theme || "dark");
  document.body.classList.toggle("theme-light", p.theme === "light");
  document.body.classList.toggle("theme-dark", p.theme !== "light");
  document.body.classList.toggle("reduced-motion", Boolean(p.reduced_motion));
  document.body.classList.toggle("reduce-transparency", Boolean(p.reduce_transparency));
  document.body.classList.toggle("high-contrast", Boolean(p.high_contrast));
  html.style.fontSize = `${Math.max(85, Math.min(130, Number(p.font_scale ?? 100)))}%`;

  const accent = p.accent_color || "#0A84FF";
  html.style.setProperty("--accent", accent);
  html.style.setProperty("--accent-soft", `${accent}36`);

  const brightness = Math.max(30, Math.min(100, Number(p.brightness ?? 100)));
  const dimmer = document.getElementById("brightness-overlay");
  if (dimmer) dimmer.style.opacity = ((100 - brightness) / 100) * 0.72;

  const nightOverlay = document.getElementById("night-shift-overlay");
  if (nightOverlay) nightOverlay.classList.toggle("hidden", !p.night_shift);

  const wpLayer = document.getElementById("wallpaper-layer");
  if (wpLayer) {
    WALLPAPERS.forEach((w) => wpLayer.classList.remove(w.className));
    if (p.wallpaper === "custom" && p.custom_wallpaper) {
      wpLayer.style.backgroundImage = `url("${p.custom_wallpaper}")`;
    } else {
      wpLayer.style.backgroundImage = "";
      const found = WALLPAPERS.find((w) => w.id === p.wallpaper) || WALLPAPERS[0];
      wpLayer.classList.add(found.className);
    }
  }

  renderDesktopIcons();
  renderDesktopWidgets();
}

export async function updatePreference(patch) {
  Object.assign(osState.preferences, patch);
  applyPreferencesToDOM();
  emit("preferences:changed", osState.preferences);
  try {
    await apiRequest("/api/preferences", {
      method: "PUT",
      body: JSON.stringify(patch),
      queueOffline: true,
    });
  } catch {
    // Saved locally even if offline
  }
}

export function initDesktop() {
  applyPreferencesToDOM();
  on("preferences:changed", applyPreferencesToDOM);
  on("files:changed", renderDesktopIcons);
  on("music:changed", renderDesktopWidgets);

  const stage = document.getElementById("desktop-stage");

  const openQuickMenu = (x, y) => {
    showContextMenu(x, y, [
      { label: "New Folder", action: () => createDesktopFolder() },
      { label: "New File", action: () => createDesktopFile() },
      { label: "Open Finder", action: () => launchApp("file-manager") },
      { label: "Open Launchpad", action: () => toggleLaunchpad() },
      { label: "Mission Control", action: () => showMissionControl() },
      { divider: true },
      { label: "Open Terminal", action: () => launchApp("terminal") },
      { label: "Install APK...", action: () => launchApp("apk-installer") },
      { label: "Take Screenshot", action: () => captureDesktopScreenshot() },
      { label: "Clipboard History", action: () => showClipboardModal() },
      { divider: true },
      { label: "Change Wallpaper...", action: () => launchApp("settings", { tab: "wallpaper" }) },
      {
        label: osState.preferences.show_desktop_widgets ? "Hide Widgets" : "Show Widgets",
        action: () => updatePreference({ show_desktop_widgets: !osState.preferences.show_desktop_widgets }),
      },
      {
        label: osState.preferences.theme === "dark" ? "Light Mode" : "Dark Mode",
        action: () => updatePreference({ theme: osState.preferences.theme === "dark" ? "light" : "dark" }),
      },
      { divider: true },
      { label: "System Settings...", action: () => launchApp("settings") },
    ]);
  };

  stage?.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".os-window") || e.target.closest(".cos-widget") || e.target.closest(".desktop-icon")) return;
    e.preventDefault();
    openQuickMenu(e.clientX, e.clientY);
  });

  // Double-click or double-tap empty desktop to open the OS Quick Actions Menu
  let lastTapTime = 0;
  stage?.addEventListener("dblclick", (e) => {
    if (e.target.closest(".os-window") || e.target.closest(".cos-widget") || e.target.closest(".desktop-icon")) return;
    e.preventDefault();
    e.stopPropagation();
    openQuickMenu(e.clientX, e.clientY);
  });
  stage?.addEventListener("touchend", (e) => {
    if (e.target.closest(".os-window") || e.target.closest(".cos-widget") || e.target.closest(".desktop-icon")) return;
    const now = Date.now();
    if (now - lastTapTime < 340 && e.changedTouches?.[0]) {
      e.preventDefault();
      openQuickMenu(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }
    lastTapTime = now;
  });

  // Global OS Clipboard History Tracker
  document.addEventListener("copy", () => {
    const text = (window.getSelection()?.toString() || "").trim();
    if (!text) return;
    osState.clipboardHistory = [
      { text: text.slice(0, 600), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) },
      ...osState.clipboardHistory.filter((c) => c.text !== text),
    ].slice(0, 15);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#context-menu")) hideContextMenu();
  });

  setInterval(() => {
    const timeEl = document.getElementById("widget-clock-time");
    const dateEl = document.getElementById("widget-clock-date");
    const now = new Date();
    if (timeEl) timeEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (dateEl) dateEl.textContent = now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  }, 1000);
}

async function createDesktopFolder() {
  const name = await promptOSModal("New Folder", "Folder name", "untitled folder");
  if (!name || !name.trim()) return;
  const desktopFolder = osState.filesCache.find((f) => f.system_key === "desktop");
  const parent_id = desktopFolder ? desktopFolder.id : "root";
  try {
    const res = await apiRequest("/api/files/folder", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), parent_id }),
    });
    if (res.file) {
      osState.filesCache.push(res.file);
      emit("files:changed");
      pushNotification({ title: "Folder Created", body: res.file.name, app: "Finder" });
    }
  } catch (err) {
    pushNotification({ title: "Folder Error", body: err.message, app: "Finder" });
  }
}

async function createDesktopFile() {
  const name = await promptOSModal("New File", "File name (e.g. notes.txt)", "untitled.txt");
  if (!name || !name.trim()) return;
  const desktopFolder = osState.filesCache.find((f) => f.system_key === "desktop");
  const parent_id = desktopFolder ? desktopFolder.id : "root";
  try {
    const res = await apiRequest("/api/files/file", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), parent_id, content: "" }),
    });
    if (res.file) {
      osState.filesCache.push(res.file);
      emit("files:changed");
      pushNotification({ title: "File Created", body: res.file.name, app: "Finder" });
    }
  } catch (err) {
    pushNotification({ title: "File Error", body: err.message, app: "Finder" });
  }
}

export function renderDesktopIcons() {
  const container = document.getElementById("desktop-icons");
  if (!container) return;
  if (osState.preferences.show_desktop_icons === false) {
    container.classList.add("hidden");
    return;
  }
  container.classList.remove("hidden");

  const shortcuts = [
    {
      label: "Macintosh HD",
      svg: `<svg viewBox="0 0 64 64" width="44" height="44"><defs><linearGradient id="hdG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs><rect x="10" y="14" width="44" height="36" rx="7" fill="url(#hdG)" stroke="rgba(255,255,255,0.6)" stroke-width="1.5"/><rect x="14" y="40" width="36" height="6" rx="2" fill="#475569"/><circle cx="44" cy="43" r="1.6" fill="#38bdf8"/></svg>`,
      onOpen: () => launchApp("file-manager"),
    },
  ];

  // Add user's desktop folder items if cached (excluding legacy Quick_Start.md)
  const desktopFolder = osState.filesCache.find((f) => f.system_key === "desktop");
  if (desktopFolder) {
    const items = osState.filesCache
      .filter((f) => f.parent_id === desktopFolder.id && !f.is_trashed && f.name !== "Quick_Start.md")
      .slice(0, 8);
    items.forEach((f) => {
      shortcuts.push({
        label: f.name,
        svg:
          f.type === "folder"
            ? SF.macFolder(44)
            : SF.macFile(40),
        onOpen: () => {
          if (f.type === "folder") launchApp("file-manager", { folderId: f.id });
          else launchApp("text-editor", { fileId: f.id });
        },
      });
    });
  }

  container.innerHTML = "";
  shortcuts.forEach((item) => {
    const el = document.createElement("div");
    el.className = "desktop-icon";
    el.tabIndex = 0;
    el.innerHTML = `
      <div class="desktop-icon-graphic">${item.svg}</div>
      <div class="desktop-icon-label">${item.label}</div>
    `;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      container.querySelectorAll(".desktop-icon").forEach((i) => i.classList.remove("selected"));
      el.classList.add("selected");
    });
    el.addEventListener("dblclick", () => item.onOpen());
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter") item.onOpen();
    });
    container.appendChild(el);
  });
}

export function renderDesktopWidgets() {
  const wrap = document.getElementById("desktop-widgets");
  if (!wrap) return;
  if (osState.preferences.show_desktop_widgets === false) {
    wrap.classList.add("hidden");
    return;
  }
  wrap.classList.remove("hidden");

  const now = new Date();
  const savedScratch = localStorage.getItem("connect_os_quick_note") || "";
  const activeWidgets = osState.preferences.widgets || ["clock", "weather", "quick-note", "music"];

  let html = "";
  if (activeWidgets.includes("clock")) {
    html += `
      <div class="cos-widget">
        <div class="widget-header"><span>Clock</span><span>Live</span></div>
        <div id="widget-clock-time" class="widget-clock-time">${now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        <div id="widget-clock-date" class="widget-clock-date">${now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}</div>
      </div>
    `;
  }
  if (activeWidgets.includes("weather")) {
    html += `
      <div class="cos-widget" style="cursor:pointer" data-widget-action="open-calendar">
        <div class="widget-header"><span>System &amp; Events</span><span>Space ${osState.currentSpace}</span></div>
        <div class="d-flex justify-content-between align-items-center">
          <div>
            <div style="font-size:1.15rem;font-weight:700">${osState.eventsCache.length} Scheduled</div>
            <div style="font-size:0.75rem;color:var(--text-secondary)">${osState.notesCache.length} Notes &bull; Cloud Synced</div>
          </div>
          <div style="color:#fbbf24">${SF.sun(24)}</div>
        </div>
      </div>
    `;
  }
  if (activeWidgets.includes("music")) {
    html += `
      <div class="cos-widget" style="cursor:pointer" data-widget-action="open-music">
        <div class="widget-header"><span>Now Playing</span><span>${osState.nowPlaying.playing ? "Playing" : "Paused"}</span></div>
        <div style="font-size:0.9rem;font-weight:600">${osState.nowPlaying.title}</div>
        <div style="font-size:0.75rem;color:var(--text-secondary)">${osState.nowPlaying.artist}</div>
      </div>
    `;
  }
  if (activeWidgets.includes("quick-note")) {
    html += `
      <div class="cos-widget">
        <div class="widget-header"><span>Quick Scratchpad</span><span>Local</span></div>
        <textarea id="widget-quick-note-input" class="widget-quick-note-area" placeholder="Jot down a quick thought...">${savedScratch}</textarea>
      </div>
    `;
  }

  wrap.innerHTML = html;
  wrap.querySelector('[data-widget-action="open-calendar"]')?.addEventListener("click", () => launchApp("calendar"));
  wrap.querySelector('[data-widget-action="open-music"]')?.addEventListener("click", () => launchApp("music-player"));
  const qNote = wrap.querySelector("#widget-quick-note-input");
  qNote?.addEventListener("input", (e) => {
    localStorage.setItem("connect_os_quick_note", e.target.value);
  });
}

export function showContextMenu(x, y, items) {
  const menu = document.getElementById("context-menu");
  if (!menu) return;
  menu.innerHTML = "";
  items.forEach((item) => {
    if (item.divider) {
      const div = document.createElement("div");
      div.className = "os-menu-divider";
      menu.appendChild(div);
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "os-menu-action";
    btn.innerHTML = `<span>${item.label}</span>${item.shortcut ? `<span class="menu-shortcut">${item.shortcut}</span>` : ""}`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      hideContextMenu();
      item.action?.();
    });
    menu.appendChild(btn);
  });

  menu.classList.remove("hidden");
  const rect = menu.getBoundingClientRect();
  const safeX = Math.min(x, window.innerWidth - rect.width - 10);
  const safeY = Math.min(y, window.innerHeight - rect.height - 10);
  menu.style.left = `${Math.max(8, safeX)}px`;
  menu.style.top = `${Math.max(36, safeY)}px`;
}

export function hideContextMenu() {
  document.getElementById("context-menu")?.classList.add("hidden");
}

export function toggleSpacesOverlay() {
  const el = document.getElementById("spaces-overlay");
  if (!el) return;
  const willShow = el.classList.contains("hidden");
  if (!willShow) {
    el.classList.add("hidden");
    return;
  }
  const count = osState.preferences.spaces_count || 3;
  const activeWin = getActiveWindow();
  el.innerHTML = "";
  for (let i = 1; i <= count; i++) {
    const winCount = osState.windows.filter((w) => w.space === i).length;
    const card = document.createElement("div");
    card.className = `space-card ${osState.currentSpace === i ? "active" : ""}`;
    card.innerHTML = `
      <div style="font-weight:700;font-size:0.85rem">Desktop ${i}</div>
      <div style="font-size:0.72rem;color:var(--text-secondary)">${winCount} window${winCount === 1 ? "" : "s"}</div>
      ${
        activeWin && activeWin.space !== i
          ? `<button type="button" class="cos-btn-ghost mt-1" style="padding:1px 6px;font-size:0.65rem" data-move="${i}">Move Active Here</button>`
          : ""
      }
    `;
    card.addEventListener("click", (e) => {
      if (e.target.dataset.move) {
        moveWindowToSpace(activeWin.id, Number(e.target.dataset.move));
      } else {
        switchSpace(i);
      }
      el.classList.add("hidden");
    });
    el.appendChild(card);
  }
  el.classList.remove("hidden");
}

export function promptOSModal(title, placeholder = "", defaultValue = "") {
  return new Promise((resolve) => {
    const backdrop = document.getElementById("os-modal-backdrop");
    const card = document.getElementById("os-modal-card");
    if (!backdrop || !card) return resolve(null);

    card.innerHTML = `
      <h6 class="fw-bold mb-3">${title}</h6>
      <form id="os-prompt-form">
        <input type="text" id="os-prompt-input" class="form-control cos-input mb-3" placeholder="${placeholder}" value="${defaultValue.replace(/"/g, "&quot;")}" autocomplete="off" required />
        <div class="d-flex justify-content-end gap-2">
          <button type="button" id="os-prompt-cancel" class="cos-btn-ghost px-3">Cancel</button>
          <button type="submit" class="cos-btn-primary px-4">Create</button>
        </div>
      </form>
    `;
    backdrop.classList.remove("hidden");
    const input = card.querySelector("#os-prompt-input");
    setTimeout(() => {
      input.focus();
      input.select();
    }, 20);

    const close = (val) => {
      backdrop.classList.add("hidden");
      resolve(val);
    };
    card.querySelector("#os-prompt-cancel").onclick = () => close(null);
    backdrop.onclick = (e) => {
      if (e.target === backdrop) close(null);
    };
    card.querySelector("#os-prompt-form").onsubmit = (e) => {
      e.preventDefault();
      close(input.value);
    };
  });
}

export function showSystemModal(title, bodyHtml) {
  const backdrop = document.getElementById("os-modal-backdrop");
  const card = document.getElementById("os-modal-card");
  if (!backdrop || !card) return;
  card.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h5 class="m-0 fw-bold">${title}</h5>
      <button type="button" id="os-modal-close-btn" class="cos-btn-ghost">&times; Close</button>
    </div>
    <div>${bodyHtml}</div>
  `;
  backdrop.classList.remove("hidden");
  card.querySelector("#os-modal-close-btn").addEventListener("click", () => backdrop.classList.add("hidden"));
  backdrop.onclick = (e) => {
    if (e.target === backdrop) backdrop.classList.add("hidden");
  };
}

export function showAboutModal() {
  showSystemModal(
    "About This Mac",
    `
      <div class="text-center mb-3">
        <img src="/static/icons/connect-logo.svg" alt="macOS" width="72" height="72" class="mb-2" />
        <h4 class="fw-bold mb-1">macOS</h4>
        <div class="text-secondary small">Version 15.2 (Mac WebCore)</div>
      </div>
      <div class="settings-group small">
        <div class="d-flex justify-content-between py-1"><span>Processor</span><span>WebCore M-Series</span></div>
        <div class="d-flex justify-content-between py-1"><span>Startup Disk</span><span>Macintosh HD</span></div>
        <div class="d-flex justify-content-between py-1"><span>Database</span><span>MongoDB Atlas Cloud</span></div>
        <div class="d-flex justify-content-between py-1"><span>Offline Engine</span><span>IndexedDB + Service Worker PWA</span></div>
        <div class="d-flex justify-content-between py-1"><span>Signed-in User</span><span>${osState.user?.display_name || "Explorer"}</span></div>
      </div>
    `
  );
}

export function showShortcutsModal() {
  showSystemModal(
    "Keyboard Shortcuts",
    `
      <div class="settings-group small">
        <div class="d-flex justify-content-between py-1"><span>Spotlight Universal Search</span><kbd>Alt + Space / Ctrl + K</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Lock Screen</span><kbd>Alt + L</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Close Active Window</span><kbd>Alt + W</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Minimize Active Window</span><kbd>Alt + M</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Cycle App Switcher</span><kbd>Alt + Tab</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Mission Control</span><kbd>Alt + &uarr;</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Finder Quick Look</span><kbd>Space</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Snap Window Left / Right</span><kbd>Alt + &larr; / &rarr;</kbd></div>
        <div class="d-flex justify-content-between py-1"><span>Switch Virtual Desktop</span><kbd>Alt + 1 / 2 / 3</kbd></div>
      </div>
    `
  );
}

export function toggleLaunchpad(forceClose = false) {
  const overlay = document.getElementById("launchpad-overlay");
  const grid = document.getElementById("launchpad-grid");
  const searchInput = document.getElementById("launchpad-search");
  if (!overlay || !grid || !searchInput) return;

  const isHidden = overlay.classList.contains("hidden");
  if (forceClose || !isHidden) {
    overlay.classList.add("hidden");
    return;
  }

  const renderGrid = (q = "") => {
    const apps = getAllApps(osState.preferences.installed_apps || []).filter(
      (a) => !q || a.name.toLowerCase().includes(q.toLowerCase())
    );
    grid.innerHTML = apps
      .map(
        (a) => `
      <button type="button" class="launchpad-item" data-lp-app="${a.id}">
        <div class="launchpad-icon">${a.iconSvg}</div>
        <span class="launchpad-label">${a.name}</span>
      </button>`
      )
      .join("");
    grid.querySelectorAll("[data-lp-app]").forEach((btn) => {
      btn.onclick = () => {
        overlay.classList.add("hidden");
        launchApp(btn.dataset.lpApp);
      };
    });
  };

  searchInput.value = "";
  renderGrid("");
  overlay.classList.remove("hidden");
  setTimeout(() => searchInput.focus(), 20);

  searchInput.oninput = () => renderGrid(searchInput.value.trim());
  searchInput.onkeydown = (e) => {
    if (e.key === "Escape") overlay.classList.add("hidden");
  };
  overlay.onclick = (e) => {
    if (e.target === overlay) overlay.classList.add("hidden");
  };
}

export function showMissionControl() {
  const el = document.getElementById("mission-control-overlay");
  if (!el) return;
  if (!el.classList.contains("hidden")) {
    el.classList.add("hidden");
    return;
  }
  const wins = osState.windows;
  el.innerHTML = `
    <div class="d-flex justify-content-between align-items-center text-white">
      <h4 class="fw-bold m-0">Mission Control &mdash; ${wins.length} Open Window${wins.length === 1 ? "" : "s"}</h4>
      <button type="button" class="cos-btn-ghost text-white" id="mc-close-btn">Done</button>
    </div>
    <div class="mc-grid">
      ${
        wins.length === 0
          ? `<div class="text-white-50">No open windows. Launch an app from the Dock or double-tap the desktop.</div>`
          : wins
              .map(
                (w) => `
          <div class="mc-win-card" data-mc-win="${w.id}">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <span class="fw-bold small text-truncate">${w.title}</span>
              <button type="button" class="cos-btn-ghost py-0 px-1 text-danger" data-mc-kill="${w.id}">&times;</button>
            </div>
            <div class="small text-secondary">Space ${w.space} &bull; ${w.minimized ? "Minimized" : "Active"}</div>
          </div>`
              )
              .join("")
      }
    </div>
  `;
  el.classList.remove("hidden");
  el.querySelector("#mc-close-btn").onclick = () => el.classList.add("hidden");
  el.onclick = (e) => {
    if (e.target === el) el.classList.add("hidden");
  };
  el.querySelectorAll("[data-mc-win]").forEach((card) => {
    card.onclick = (e) => {
      if (e.target.dataset.mcKill) return;
      const w = osState.windows.find((x) => x.id === card.dataset.mcWin);
      el.classList.add("hidden");
      if (w) {
        if (w.minimized) restoreWindow(w.id);
        else {
          if (w.space !== osState.currentSpace) switchSpace(w.space);
          focusWindow(w.id);
        }
      }
    };
  });
  el.querySelectorAll("[data-mc-kill]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      closeWindow(btn.dataset.mcKill);
      el.classList.add("hidden");
      showMissionControl();
    };
  });
}

export function showForceQuitModal() {
  const wins = osState.windows;
  showSystemModal(
    "Force Quit Applications",
    `
      <p class="small text-secondary mb-2">Select an open application window to force quit immediately:</p>
      <div class="settings-group">
        ${
          wins.length === 0
            ? `<div class="small text-secondary">No running application windows.</div>`
            : wins
                .map(
                  (w) => `
            <div class="mac-set-row">
              <span class="small fw-semibold">${w.title} (PID ${w.pid})</span>
              <button type="button" class="cos-btn-ghost text-danger py-1 px-2" data-fq-id="${w.id}">Force Quit</button>
            </div>`
                )
                .join("")
        }
      </div>
    `
  );
  document.querySelectorAll("[data-fq-id]").forEach((b) => {
    b.onclick = () => {
      closeWindow(b.dataset.fqId);
      document.getElementById("os-modal-backdrop")?.classList.add("hidden");
    };
  });
}

export async function captureDesktopScreenshot() {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, "#1d2152");
  grad.addColorStop(0.5, "#4b67c4");
  grad.addColorStop(1, "#992329");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  // Top menu bar snapshot
  ctx.fillStyle = "rgba(15,20,34,0.6)";
  ctx.fillRect(0, 0, 1280, 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 14px sans-serif";
  ctx.fillText(`macOS Snapshot — ${new Date().toLocaleString()}`, 24, 21);

  // Draw open windows layout
  osState.windows.filter((w) => !w.minimized).forEach((w, i) => {
    const x = 100 + i * 48;
    const y = 70 + i * 38;
    ctx.fillStyle = "rgba(24,28,42,0.88)";
    ctx.fillRect(x, y, 640, 380);
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.strokeRect(x, y, 640, 380);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 15px sans-serif";
    ctx.fillText(w.title, x + 20, y + 26);
  });

  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const pics = osState.filesCache.find((f) => f.system_key === "pictures");
  const filename = `Screenshot_${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.png`;
  try {
    const res = await apiRequest("/api/files/file", {
      method: "POST",
      body: JSON.stringify({
        name: filename,
        parent_id: pics ? pics.id : "root",
        content: base64,
        is_base64: true,
        mime_type: "image/png",
      }),
    });
    osState.filesCache.push(res.file);
    emit("files:changed");
    pushNotification({ title: "Screenshot Saved", body: `Saved ${filename} to Pictures.`, app: "Screenshot" });
  } catch (err) {
    pushNotification({ title: "Screenshot Error", body: err.message, app: "Screenshot" });
  }
}

export function showClipboardModal() {
  const hist = osState.clipboardHistory || [];
  showSystemModal(
    "Clipboard History",
    `
      <div class="settings-group">
        ${
          hist.length === 0
            ? `<div class="small text-secondary">Copy any text inside macOS to track recent clipboard items here.</div>`
            : hist
                .map(
                  (c, idx) => `
            <div class="mac-set-row gap-2">
              <div class="small text-truncate" style="max-width:340px">${c.text.replace(/</g, "&lt;")}</div>
              <button type="button" class="cos-btn-ghost py-0 px-2" data-cb-copy="${idx}">Copy (${c.time})</button>
            </div>`
                )
                .join("")
        }
      </div>
    `
  );
  document.querySelectorAll("[data-cb-copy]").forEach((b) => {
    b.onclick = async () => {
      const item = hist[Number(b.dataset.cbCopy)];
      if (item && navigator.clipboard) {
        await navigator.clipboard.writeText(item.text).catch(() => {});
        pushNotification({ title: "Clipboard", body: "Copied item back to clipboard.", app: "Clipboard" });
      }
    };
  });
}

export function startScreensaver() {
  const overlay = document.getElementById("screensaver-overlay");
  const canvas = document.getElementById("screensaver-canvas");
  const timeEl = document.getElementById("ss-time");
  const dateEl = document.getElementById("ss-date");
  if (!overlay || !canvas) return;

  overlay.classList.remove("hidden");
  const ctx = canvas.getContext("2d");
  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();

  const stars = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 0.8 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 0.45,
    vy: -0.25 - Math.random() * 0.55,
    hue: 195 + Math.random() * 90,
  }));

  let rafId = 0;
  let t = 0;
  const updateClock = () => {
    const now = new Date();
    if (timeEl) {
      timeEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    if (dateEl) {
      dateEl.textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    }
  };
  updateClock();
  const clockTimer = setInterval(updateClock, 1000);

  const draw = () => {
    t += 0.008;
    const g = ctx.createRadialGradient(
      canvas.width * (0.5 + 0.18 * Math.sin(t)),
      canvas.height * (0.42 + 0.12 * Math.cos(t * 0.8)),
      40,
      canvas.width * 0.5,
      canvas.height * 0.5,
      Math.max(canvas.width, canvas.height) * 0.85
    );
    g.addColorStop(0, "rgba(18, 44, 88, 0.96)");
    g.addColorStop(0.55, "rgba(10, 18, 42, 0.98)");
    g.addColorStop(1, "rgba(3, 6, 16, 1)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const s of stars) {
      s.x += s.vx;
      s.y += s.vy;
      if (s.y < -4) {
        s.y = canvas.height + 4;
        s.x = Math.random() * canvas.width;
      }
      if (s.x < -4) s.x = canvas.width + 4;
      if (s.x > canvas.width + 4) s.x = -4;
      const alpha = 0.4 + 0.55 * Math.sin(t * 3 + s.x * 0.01);
      ctx.fillStyle = `hsla(${s.hue}, 85%, 78%, ${Math.max(0.15, alpha)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    rafId = requestAnimationFrame(draw);
  };
  rafId = requestAnimationFrame(draw);

  const stop = () => {
    cancelAnimationFrame(rafId);
    clearInterval(clockTimer);
    window.removeEventListener("resize", resize);
    overlay.removeEventListener("click", stop);
    overlay.removeEventListener("mousemove", stop);
    document.removeEventListener("keydown", stop);
    overlay.classList.add("hidden");
  };

  window.addEventListener("resize", resize);
  setTimeout(() => {
    overlay.addEventListener("click", stop);
    overlay.addEventListener("mousemove", stop);
    document.addEventListener("keydown", stop);
  }, 450);
}

/**
 * CONNECT OS — Desktop Layer (Wallpapers, Icons, Widgets, Context Menu, Spaces, System Modals)
 */
import { osState, on, emit, pushNotification } from "./state.js";
import { apiRequest } from "./api.js";
import { launchApp, getAllApps } from "./apps/registry.js";
import { switchSpace, moveWindowToSpace, getActiveWindow } from "./window-manager.js";

export const WALLPAPERS = [
  { id: "aurora-connect", name: "Aurora Connect", className: "wp-aurora-connect" },
  { id: "midnight-nebula", name: "Midnight Nebula", className: "wp-midnight-nebula" },
  { id: "sierra-peaks", name: "Sierra Sunset", className: "wp-sierra-peaks" },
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

  const accent = p.accent_color || "#0A84FF";
  html.style.setProperty("--accent", accent);
  html.style.setProperty("--accent-soft", `${accent}36`);

  const brightness = Math.max(30, Math.min(100, Number(p.brightness ?? 100)));
  const dimmer = document.getElementById("brightness-overlay");
  if (dimmer) dimmer.style.opacity = ((100 - brightness) / 100) * 0.72;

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
  stage?.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".os-window") || e.target.closest(".cos-widget")) return;
    e.preventDefault();
    showContextMenu(e.clientX, e.clientY, [
      { label: "New Folder in Desktop", action: () => createDesktopFolder() },
      { label: "Open File Manager", action: () => launchApp("file-manager") },
      { label: "Open Terminal", action: () => launchApp("terminal") },
      { divider: true },
      { label: "Change Wallpaper...", action: () => launchApp("settings", { tab: "wallpaper" }) },
      {
        label: osState.preferences.show_desktop_widgets ? "Hide Desktop Widgets" : "Show Desktop Widgets",
        action: () => updatePreference({ show_desktop_widgets: !osState.preferences.show_desktop_widgets }),
      },
      {
        label: osState.preferences.theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode",
        action: () => updatePreference({ theme: osState.preferences.theme === "dark" ? "light" : "dark" }),
      },
      { divider: true },
      { label: "System Settings", action: () => launchApp("settings") },
    ]);
  });

  document.addEventListener("click", () => hideContextMenu());

  setInterval(() => {
    const timeEl = document.getElementById("widget-clock-time");
    const dateEl = document.getElementById("widget-clock-date");
    const now = new Date();
    if (timeEl) timeEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (dateEl) dateEl.textContent = now.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  }, 1000);
}

async function createDesktopFolder() {
  const name = window.prompt("New folder name:", "New Folder");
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
      pushNotification({ title: "Folder Created", body: `Created "${res.file.name}" on Desktop.`, app: "Finder" });
    }
  } catch (err) {
    pushNotification({ title: "Folder Error", body: err.message, app: "Finder" });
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

  // Add user's desktop folder items if cached
  const desktopFolder = osState.filesCache.find((f) => f.system_key === "desktop");
  if (desktopFolder) {
    const items = osState.filesCache.filter((f) => f.parent_id === desktopFolder.id && !f.is_trashed).slice(0, 6);
    items.forEach((f) => {
      shortcuts.push({
        label: f.name,
        svg:
          f.type === "folder"
            ? `<svg viewBox="0 0 48 48" width="42" height="42"><path d="M6 12a4 4 0 014-4h10l4 4h14a4 4 0 014 4v20a4 4 0 01-4 4H10a4 4 0 01-4-4V12z" fill="#38bdf8"/></svg>`
            : `<svg viewBox="0 0 48 48" width="42" height="42"><rect x="10" y="6" width="28" height="36" rx="4" fill="#e2e8f0"/><path d="M16 17h16M16 23h16M16 29h10" stroke="#475569" stroke-width="2" stroke-linecap="round"/></svg>`,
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
          <div style="font-size:1.6rem">☀️</div>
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
    "About CONNECT OS",
    `
      <div class="text-center mb-3">
        <img src="/static/icons/connect-logo.svg" alt="CONNECT OS" width="72" height="72" class="mb-2" />
        <h4 class="fw-bold mb-1">CONNECT OS</h4>
        <div class="text-secondary small">Version 2.4.0 (Horizon Build)</div>
      </div>
      <div class="settings-group small">
        <div class="d-flex justify-content-between py-1"><span>Kernel</span><span>CONNECT WebCore ES6+</span></div>
        <div class="d-flex justify-content-between py-1"><span>Backend</span><span>Python Flask + Gunicorn</span></div>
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
        <div class="d-flex justify-content-between py-1"><span>Cycle Open Windows</span><kbd>Alt + Tab</kbd></div>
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

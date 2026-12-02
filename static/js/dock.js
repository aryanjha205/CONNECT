/**
 * CONNECT OS — Floating Bottom Dock (macOS Parabolic Magnification, Indicators & Trash)
 */
import { osState, on } from "./state.js";
import { getDockApps, launchApp } from "./apps/registry.js";
import { restoreWindow, minimizeWindow, focusWindow, closeAppsByAppId } from "./window-manager.js";
import { showContextMenu } from "./desktop.js";

const ICON_TRASH = `<svg viewBox="0 0 64 64"><defs><linearGradient id="trB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="rgba(255,255,255,0.12)"/><path d="M18 18h28l-3 34a4 4 0 01-4 4H25a4 4 0 01-4-4z" fill="url(#trB)"/><ellipse cx="32" cy="18" rx="14" ry="3.5" fill="#cbd5e1"/><path d="M26 24l1 24M32 24v24M38 24l-1 24" stroke="#64748b" stroke-width="2" stroke-linecap="round"/></svg>`;

export function initDock() {
  renderDock();
  on("windows:changed", renderDock);
  on("preferences:changed", renderDock);
  on("window:focused", renderDock);
  on("apks:changed", renderDock);

  const dockBar = document.getElementById("dock-bar");
  if (!dockBar) return;

  dockBar.addEventListener("mousemove", (e) => {
    if (osState.preferences.dock_magnification === false) return;
    const items = dockBar.querySelectorAll(".dock-item");
    items.forEach((item) => {
      const rect = item.getBoundingClientRect();
      const center = rect.left + rect.width / 2;
      const dist = Math.abs(e.clientX - center);
      const maxDist = 115;
      if (dist < maxDist) {
        const factor = Math.cos((dist / maxDist) * (Math.PI / 2));
        const scale = 1 + factor * 0.34;
        const lift = -factor * 10;
        item.style.setProperty("--dock-scale", scale.toFixed(3));
        item.style.setProperty("--dock-lift", `${lift.toFixed(1)}px`);
      } else {
        item.style.setProperty("--dock-scale", "1");
        item.style.setProperty("--dock-lift", "0px");
      }
    });
  });

  dockBar.addEventListener("mouseleave", () => {
    dockBar.querySelectorAll(".dock-item").forEach((item) => {
      item.style.setProperty("--dock-scale", "1");
      item.style.setProperty("--dock-lift", "0px");
    });
  });
}

export function renderDock() {
  const dockBar = document.getElementById("dock-bar");
  if (!dockBar) return;

  const size = osState.preferences.dock_size || 48;
  dockBar.style.setProperty("--dock-size", `${size}px`);

  const pinnedApps = getDockApps(osState.preferences.installed_apps || []);
  const runningAppIds = new Set(osState.windows.map((w) => w.appId));

  dockBar.innerHTML = "";
  pinnedApps.forEach((app) => {
    const isRunning = runningAppIds.has(app.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `dock-item ${isRunning ? "running" : ""}`;
    btn.setAttribute("aria-label", app.name);
    btn.innerHTML = `
      <span class="dock-tooltip">${app.name}</span>
      <div class="dock-icon-box">${app.iconSvg}</div>
      <span class="dock-dot"></span>
    `;

    btn.addEventListener("click", () => {
      if (app.isLauncherOnly) {
        launchApp(app.id);
        return;
      }
      btn.classList.remove("bouncing");
      void btn.offsetWidth;
      btn.classList.add("bouncing");

      const matching = osState.windows.filter((w) => w.appId === app.id);
      if (matching.length === 0) {
        launchApp(app.id);
      } else {
        const activeMatch = matching.find((w) => w.id === osState.activeWindowId);
        if (activeMatch && !activeMatch.minimized) {
          minimizeWindow(activeMatch.id);
        } else {
          const target = matching.find((w) => w.minimized) || matching[matching.length - 1];
          if (target.minimized) restoreWindow(target.id);
          else focusWindow(target.id);
        }
      }
    });

    btn.addEventListener("contextmenu", (e) => {
      if (app.isLauncherOnly) return;
      e.preventDefault();
      e.stopPropagation();
      const matching = osState.windows.filter((w) => w.appId === app.id);
      const items = [{ label: `Open ${app.name}`, action: () => launchApp(app.id) }];
      if (matching.length > 0) {
        if (app.allowMultiple) {
          items.push({ label: "New Window", action: () => launchApp(app.id, { forceNew: true }) });
        }
        items.push({ divider: true });
        items.push({ label: `Quit ${app.name}`, action: () => closeAppsByAppId(app.id) });
      }
      showContextMenu(e.clientX, e.clientY - 20, items);
    });

    dockBar.appendChild(btn);
  });

  // Separator + Minimized Windows + Trash (macOS style)
  const sep = document.createElement("div");
  sep.className = "dock-separator";
  dockBar.appendChild(sep);

  const minimizedWins = osState.windows.filter((w) => w.minimized);
  minimizedWins.forEach((win) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dock-item running";
    btn.innerHTML = `
      <span class="dock-tooltip">${win.title} (Minimized)</span>
      <div class="dock-icon-box" style="opacity:0.9">${win.iconSvg}</div>
      <span class="dock-dot"></span>
    `;
    btn.addEventListener("click", () => restoreWindow(win.id));
    dockBar.appendChild(btn);
  });

  const trashBtn = document.createElement("button");
  trashBtn.type = "button";
  trashBtn.className = "dock-item";
  trashBtn.setAttribute("aria-label", "Trash");
  trashBtn.innerHTML = `
    <span class="dock-tooltip">Trash</span>
    <div class="dock-icon-box">${ICON_TRASH}</div>
    <span class="dock-dot"></span>
  `;
  trashBtn.addEventListener("click", () => launchApp("file-manager", { forceNew: true }));
  dockBar.appendChild(trashBtn);
}

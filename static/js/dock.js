/**
 * CONNECT OS — Floating Bottom Dock with Magnification, Running Indicators & Context Menu
 */
import { osState, on } from "./state.js";
import { getDockApps, launchApp } from "./apps/registry.js";
import { restoreWindow, minimizeWindow, focusWindow, closeAppsByAppId } from "./window-manager.js";
import { showContextMenu } from "./desktop.js";

export function initDock() {
  renderDock();
  on("windows:changed", renderDock);
  on("preferences:changed", renderDock);
  on("window:focused", renderDock);
}

export function renderDock() {
  const dockBar = document.getElementById("dock-bar");
  if (!dockBar) return;

  const size = osState.preferences.dock_size || 52;
  dockBar.style.setProperty("--dock-size", `${size}px`);
  dockBar.classList.toggle("magnify", osState.preferences.dock_magnification !== false);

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
      <div class="dock-icon-box" style="background: ${app.color}">${app.iconSvg}</div>
      <span class="dock-dot"></span>
    `;

    btn.addEventListener("click", () => {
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

  // Minimized windows section
  const minimizedWins = osState.windows.filter((w) => w.minimized);
  if (minimizedWins.length > 0) {
    const sep = document.createElement("div");
    sep.className = "dock-separator";
    dockBar.appendChild(sep);

    minimizedWins.forEach((win) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dock-item running";
      btn.innerHTML = `
        <span class="dock-tooltip">${win.title} (Minimized)</span>
        <div class="dock-icon-box" style="background: ${win.color}; opacity: 0.88">${win.iconSvg}</div>
        <span class="dock-dot"></span>
      `;
      btn.addEventListener("click", () => restoreWindow(win.id));
      dockBar.appendChild(btn);
    });
  }
}

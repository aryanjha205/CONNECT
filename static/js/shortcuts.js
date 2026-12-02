/**
 * CONNECT OS — Global Keyboard Shortcuts & macOS Alt+Tab App Switcher
 */
import { osState } from "./state.js";
import { openSpotlight } from "./spotlight.js";
import { showMissionControl } from "./desktop.js";
import {
  getActiveWindow,
  closeWindow,
  minimizeWindow,
  snapWindow,
  switchSpace,
  restoreWindow,
  focusWindow,
  toggleShowDesktop,
} from "./window-manager.js";

let switcherActive = false;
let switcherIdx = 0;

function renderSwitcher() {
  const overlay = document.getElementById("app-switcher-overlay");
  if (!overlay) return;
  const wins = osState.windows;
  if (!switcherActive || wins.length === 0) {
    overlay.classList.add("hidden");
    return;
  }
  overlay.innerHTML = `
    <div class="app-switcher-bar">
      ${wins
        .map(
          (w, idx) => `
        <div class="app-switcher-item ${idx === switcherIdx ? "active" : ""}" data-sw-idx="${idx}">
          <div class="app-switcher-icon">${w.iconSvg}</div>
          <div class="app-switcher-name">${w.title}</div>
        </div>`
        )
        .join("")}
    </div>
  `;
  overlay.classList.remove("hidden");
  overlay.querySelectorAll("[data-sw-idx]").forEach((el) => {
    el.onclick = () => {
      switcherIdx = Number(el.dataset.swIdx);
      commitSwitcher();
    };
  });
}

function commitSwitcher() {
  const target = osState.windows[switcherIdx];
  switcherActive = false;
  renderSwitcher();
  if (!target) return;
  if (target.space !== osState.currentSpace) switchSpace(target.space);
  if (target.minimized) restoreWindow(target.id);
  else focusWindow(target.id);
}

export function initShortcuts({ onLock }) {
  document.addEventListener("keydown", (e) => {
    if (!osState.user) return;

    // Spotlight: Alt+Space or Ctrl+K
    if ((e.altKey && e.code === "Space") || (e.ctrlKey && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      openSpotlight();
      return;
    }

    // Lock Screen: Alt+L
    if (e.altKey && e.key.toLowerCase() === "l") {
      e.preventDefault();
      onLock?.();
      return;
    }

    // Mission Control: Alt+ArrowUp
    if (e.altKey && e.key === "ArrowUp") {
      e.preventDefault();
      showMissionControl();
      return;
    }

    // Show Desktop: Alt+D
    if (e.altKey && e.key.toLowerCase() === "d") {
      e.preventDefault();
      toggleShowDesktop();
      return;
    }

    const active = getActiveWindow();

    // Close active window: Alt+W
    if (e.altKey && e.key.toLowerCase() === "w" && active) {
      e.preventDefault();
      closeWindow(active.id);
      return;
    }

    // Minimize active window: Alt+M
    if (e.altKey && e.key.toLowerCase() === "m" && active) {
      e.preventDefault();
      minimizeWindow(active.id);
      return;
    }

    // Snap left/right: Alt+ArrowLeft / Alt+ArrowRight
    if (e.altKey && e.key === "ArrowLeft" && active) {
      e.preventDefault();
      snapWindow(active.id, "left");
      return;
    }
    if (e.altKey && e.key === "ArrowRight" && active) {
      e.preventDefault();
      snapWindow(active.id, "right");
      return;
    }

    // Switch Virtual Desktop: Alt+1 / 2 / 3
    if (e.altKey && ["1", "2", "3"].includes(e.key)) {
      e.preventDefault();
      switchSpace(Number(e.key));
      return;
    }

    // Visual App Switcher: Alt+Tab
    if (e.altKey && e.key === "Tab" && osState.windows.length > 0) {
      e.preventDefault();
      if (!switcherActive) {
        switcherActive = true;
        const curIdx = osState.windows.findIndex((w) => w.id === osState.activeWindowId);
        switcherIdx = (curIdx + 1) % osState.windows.length;
      } else {
        switcherIdx = (switcherIdx + 1) % osState.windows.length;
      }
      renderSwitcher();
    }
  });

  document.addEventListener("keyup", (e) => {
    if (switcherActive && e.key === "Alt") {
      commitSwitcher();
    }
  });
}

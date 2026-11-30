/**
 * CONNECT OS — Global Keyboard Shortcuts
 */
import { osState } from "./state.js";
import { openSpotlight } from "./spotlight.js";
import {
  getActiveWindow,
  closeWindow,
  minimizeWindow,
  focusWindow,
  snapWindow,
  switchSpace,
  restoreWindow,
} from "./window-manager.js";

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

    // Cycle windows: Alt+Tab
    if (e.altKey && e.key === "Tab" && osState.windows.length > 0) {
      e.preventDefault();
      const idx = osState.windows.findIndex((w) => w.id === osState.activeWindowId);
      const next = osState.windows[(idx + 1) % osState.windows.length];
      if (next.minimized) restoreWindow(next.id);
      else focusWindow(next.id);
    }
  });
}

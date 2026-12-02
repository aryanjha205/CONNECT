/**
 * CONNECT OS — Window Manager (Drag, 8-Edge Resize, Edge Snapping, Spaces, Traffic Lights)
 */
import { osState, emit } from "./state.js";

let zCounter = 100;
let winSeq = 1;

const windowsLayer = () => document.getElementById("windows-layer");
const stageEl = () => document.getElementById("desktop-stage");
const snapPreview = () => document.getElementById("snap-preview-overlay");

export function getWindowById(id) {
  return osState.windows.find((w) => w.id === id) || null;
}

export function getActiveWindow() {
  return getWindowById(osState.activeWindowId);
}

export function openWindow(appDef, launchArgs = {}) {
  // Reuse existing window if single-instance app
  if (!appDef.allowMultiple) {
    const existing = osState.windows.find((w) => w.appId === appDef.id);
    if (existing) {
      if (existing.space !== osState.currentSpace) {
        switchSpace(existing.space);
      }
      if (existing.minimized) restoreWindow(existing.id);
      focusWindow(existing.id);
      if (typeof existing.onLaunchArgs === "function" && Object.keys(launchArgs).length > 0) {
        existing.onLaunchArgs(launchArgs);
      }
      return existing;
    }
  }

  const stageRect = stageEl().getBoundingClientRect();
  const wWidth = Math.min(appDef.defaultWidth || 820, Math.max(360, stageRect.width - 40));
  const wHeight = Math.min(appDef.defaultHeight || 540, Math.max(280, stageRect.height - 96));
  const cascade = (osState.windows.length % 7) * 24;
  const left = Math.max(16, Math.round((stageRect.width - wWidth) / 2) + cascade - 40);
  const top = Math.max(12, Math.round((stageRect.height - wHeight - 64) / 2) + cascade - 24);

  const winId = `win_${appDef.id}_${winSeq++}`;
  const winObj = {
    id: winId,
    appId: appDef.id,
    title: appDef.name,
    iconSvg: appDef.iconSvg,
    color: appDef.color,
    menus: appDef.menus || [],
    space: osState.currentSpace,
    left,
    top,
    width: wWidth,
    height: wHeight,
    minimized: false,
    maximized: false,
    prevRect: null,
    el: null,
    contentEl: null,
    cleanup: null,
    onLaunchArgs: null,
    pid: 1000 + winSeq * 13,
    startedAt: Date.now(),
  };

  const el = _createWindowElement(winObj);
  winObj.el = el;
  winObj.contentEl = el.querySelector(".win-content");
  windowsLayer().appendChild(el);
  osState.windows.push(winObj);

  try {
    const cleanup = appDef.mount(winObj.contentEl, winObj, launchArgs);
    if (typeof cleanup === "function") winObj.cleanup = cleanup;
  } catch (err) {
    winObj.contentEl.innerHTML = `<div class="p-4 text-danger">Failed to start ${appDef.name}: ${err.message}</div>`;
  }

  focusWindow(winId);
  emit("windows:changed");
  return winObj;
}

function _createWindowElement(winObj) {
  const el = document.createElement("section");
  el.className = "os-window";
  el.id = winObj.id;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", winObj.title);
  el.style.left = `${winObj.left}px`;
  el.style.top = `${winObj.top}px`;
  el.style.width = `${winObj.width}px`;
  el.style.height = `${winObj.height}px`;
  el.style.zIndex = ++zCounter;

  el.innerHTML = `
    <div class="win-titlebar">
      <div class="win-traffic-lights">
        <button type="button" class="traffic-btn traffic-close" title="Close (Alt+W)" aria-label="Close">&times;</button>
        <button type="button" class="traffic-btn traffic-min" title="Minimize (Alt+M)" aria-label="Minimize">&minus;</button>
        <div class="traffic-max-wrap">
          <button type="button" class="traffic-btn traffic-max" title="Maximize / Tile Options" aria-label="Maximize">+</button>
          <div class="os-dropdown-menu win-green-menu hidden">
            <button type="button" class="os-menu-action" data-gact="max">Enter Full Screen</button>
            <button type="button" class="os-menu-action" data-gact="left">Tile Window to Left</button>
            <button type="button" class="os-menu-action" data-gact="right">Tile Window to Right</button>
            <button type="button" class="os-menu-action" data-gact="center">Center Window</button>
            <div class="os-menu-divider"></div>
            <button type="button" class="os-menu-action" data-gact="space1">Move to Desktop 1</button>
            <button type="button" class="os-menu-action" data-gact="space2">Move to Desktop 2</button>
            <button type="button" class="os-menu-action" data-gact="space3">Move to Desktop 3</button>
          </div>
        </div>
      </div>
      <div class="win-title-center">
        <span class="win-title-text">${winObj.title}</span>
      </div>
      <div class="win-title-actions">
        <button type="button" class="win-snap-mini-btn" data-snap="left" title="Snap Left">&larr;</button>
        <button type="button" class="win-snap-mini-btn" data-snap="right" title="Snap Right">&rarr;</button>
      </div>
    </div>
    <div class="win-content"></div>
    <div class="win-resize-handle n" data-dir="n"></div>
    <div class="win-resize-handle s" data-dir="s"></div>
    <div class="win-resize-handle e" data-dir="e"></div>
    <div class="win-resize-handle w" data-dir="w"></div>
    <div class="win-resize-handle ne" data-dir="ne"></div>
    <div class="win-resize-handle nw" data-dir="nw"></div>
    <div class="win-resize-handle se" data-dir="se"></div>
    <div class="win-resize-handle sw" data-dir="sw"></div>
  `;

  el.addEventListener("mousedown", () => focusWindow(winObj.id));

  el.querySelector(".traffic-close").addEventListener("click", (e) => {
    e.stopPropagation();
    closeWindow(winObj.id);
  });
  el.querySelector(".traffic-min").addEventListener("click", (e) => {
    e.stopPropagation();
    minimizeWindow(winObj.id);
  });
  const maxWrap = el.querySelector(".traffic-max-wrap");
  const greenMenu = el.querySelector(".win-green-menu");
  let greenTimer = null;
  maxWrap.addEventListener("mouseenter", () => {
    greenTimer = setTimeout(() => greenMenu.classList.remove("hidden"), 240);
  });
  maxWrap.addEventListener("mouseleave", () => {
    clearTimeout(greenTimer);
    greenMenu.classList.add("hidden");
  });
  greenMenu.querySelectorAll("[data-gact]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      greenMenu.classList.add("hidden");
      const act = btn.dataset.gact;
      if (act === "max") toggleMaximize(winObj.id);
      else if (act === "left" || act === "right") snapWindow(winObj.id, act);
      else if (act === "center") centerWindow(winObj.id);
      else if (act.startsWith("space")) moveWindowToSpace(winObj.id, Number(act.replace("space", "")));
    });
  });

  el.querySelector(".traffic-max").addEventListener("click", (e) => {
    e.stopPropagation();
    greenMenu.classList.add("hidden");
    toggleMaximize(winObj.id);
  });
  el.querySelectorAll(".win-snap-mini-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      snapWindow(winObj.id, btn.dataset.snap);
    });
  });

  const titlebar = el.querySelector(".win-titlebar");
  titlebar.addEventListener("dblclick", () => toggleMaximize(winObj.id));
  _attachDrag(winObj, titlebar);
  _attachResize(winObj, el);

  return el;
}

export function setWindowTitle(winId, newTitle) {
  const win = getWindowById(winId);
  if (!win) return;
  win.title = newTitle;
  const label = win.el?.querySelector(".win-title-text");
  if (label) label.textContent = newTitle;
  if (osState.activeWindowId === winId) emit("window:focused", win);
}

export function focusWindow(winId) {
  const win = getWindowById(winId);
  if (!win) return;
  osState.windows.forEach((w) => w.el?.classList.remove("focused"));
  win.el.style.zIndex = ++zCounter;
  win.el.classList.add("focused");
  osState.activeWindowId = winId;
  emit("window:focused", win);
}

export function closeWindow(winId) {
  const idx = osState.windows.findIndex((w) => w.id === winId);
  if (idx === -1) return;
  const win = osState.windows[idx];
  if (typeof win.cleanup === "function") {
    try {
      win.cleanup();
    } catch {}
  }
  win.el.remove();
  osState.windows.splice(idx, 1);

  if (osState.activeWindowId === winId) {
    const sameSpace = osState.windows.filter((w) => w.space === osState.currentSpace && !w.minimized);
    const next = sameSpace[sameSpace.length - 1] || null;
    osState.activeWindowId = next ? next.id : null;
    emit("window:focused", next);
  }
  emit("windows:changed");
}

export function closeAppsByAppId(appId) {
  [...osState.windows].filter((w) => w.appId === appId).forEach((w) => closeWindow(w.id));
}

export function minimizeWindow(winId) {
  const win = getWindowById(winId);
  if (!win) return;
  win.minimized = true;
  win.el.classList.add("minimized");
  if (osState.activeWindowId === winId) {
    const visible = osState.windows.filter((w) => w.space === osState.currentSpace && !w.minimized);
    const next = visible[visible.length - 1] || null;
    osState.activeWindowId = next ? next.id : null;
    emit("window:focused", next);
  }
  emit("windows:changed");
}

export function restoreWindow(winId) {
  const win = getWindowById(winId);
  if (!win) return;
  win.minimized = false;
  win.el.classList.remove("minimized");
  if (win.space !== osState.currentSpace) switchSpace(win.space);
  focusWindow(winId);
  emit("windows:changed");
}

export function toggleMaximize(winId) {
  const win = getWindowById(winId);
  if (!win) return;
  const stage = stageEl().getBoundingClientRect();
  if (!win.maximized) {
    win.prevRect = { left: win.left, top: win.top, width: win.width, height: win.height };
    win.left = 0;
    win.top = 0;
    win.width = stage.width;
    win.height = stage.height - 76;
    win.maximized = true;
    win.el.classList.add("maximized");
  } else {
    const r = win.prevRect || { left: 80, top: 40, width: 820, height: 520 };
    win.left = r.left;
    win.top = r.top;
    win.width = r.width;
    win.height = r.height;
    win.maximized = false;
    win.el.classList.remove("maximized");
  }
  _applyRect(win);
}

export function snapWindow(winId, zone) {
  const win = getWindowById(winId);
  if (!win) return;
  const stage = stageEl().getBoundingClientRect();
  const availH = stage.height - 80;
  if (!win.maximized && !win.prevRect) {
    win.prevRect = { left: win.left, top: win.top, width: win.width, height: win.height };
  }
  win.maximized = zone === "top";
  win.el.classList.toggle("maximized", zone === "top");

  if (zone === "left") {
    win.left = 6;
    win.top = 6;
    win.width = Math.round(stage.width / 2) - 9;
    win.height = availH;
  } else if (zone === "right") {
    win.left = Math.round(stage.width / 2) + 3;
    win.top = 6;
    win.width = Math.round(stage.width / 2) - 9;
    win.height = availH;
  } else if (zone === "top") {
    win.left = 0;
    win.top = 0;
    win.width = stage.width;
    win.height = availH + 4;
  }
  _applyRect(win);
  focusWindow(winId);
}

export function centerWindow(winId) {
  const win = getWindowById(winId);
  if (!win) return;
  const stage = stageEl().getBoundingClientRect();
  win.maximized = false;
  win.el.classList.remove("maximized");
  win.left = Math.max(12, Math.round((stage.width - win.width) / 2));
  win.top = Math.max(8, Math.round((stage.height - win.height - 64) / 2));
  _applyRect(win);
  focusWindow(winId);
}

export function switchSpace(spaceNum) {
  const maxSpaces = osState.preferences.spaces_count || 3;
  const target = Math.max(1, Math.min(maxSpaces, spaceNum));
  osState.currentSpace = target;
  osState.windows.forEach((w) => {
    w.el.classList.toggle("space-hidden", w.space !== target);
  });
  const visible = osState.windows.filter((w) => w.space === target && !w.minimized);
  const topWin = visible[visible.length - 1] || null;
  osState.activeWindowId = topWin ? topWin.id : null;
  emit("window:focused", topWin);
  emit("space:changed", target);
}

export function moveWindowToSpace(winId, spaceNum) {
  const win = getWindowById(winId);
  if (!win) return;
  win.space = spaceNum;
  switchSpace(spaceNum);
  focusWindow(winId);
}

export function toggleShowDesktop() {
  const spaceWins = osState.windows.filter((w) => w.space === osState.currentSpace);
  const anyVisible = spaceWins.some((w) => !w.minimized);
  spaceWins.forEach((w) => {
    if (anyVisible) minimizeWindow(w.id);
    else restoreWindow(w.id);
  });
}

export function cascadeWindows() {
  const spaceWins = osState.windows.filter((w) => w.space === osState.currentSpace && !w.minimized);
  const stage = stageEl().getBoundingClientRect();
  spaceWins.forEach((w, idx) => {
    w.maximized = false;
    w.el.classList.remove("maximized");
    w.width = Math.min(780, stage.width - 80);
    w.height = Math.min(500, stage.height - 120);
    w.left = 24 + (idx % 7) * 30;
    w.top = 18 + (idx % 7) * 28;
    _applyRect(w);
    focusWindow(w.id);
  });
}

export function tileAllWindows() {
  const spaceWins = osState.windows.filter((w) => w.space === osState.currentSpace && !w.minimized);
  if (!spaceWins.length) return;
  const stage = stageEl().getBoundingClientRect();
  const cols = Math.ceil(Math.sqrt(spaceWins.length));
  const rows = Math.ceil(spaceWins.length / cols);
  const availH = stage.height - 82;
  const cellW = Math.floor((stage.width - 12) / cols);
  const cellH = Math.floor(availH / rows);
  spaceWins.forEach((w, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    w.maximized = false;
    w.el.classList.remove("maximized");
    w.left = 6 + c * cellW;
    w.top = 6 + r * cellH;
    w.width = Math.max(320, cellW - 8);
    w.height = Math.max(220, cellH - 8);
    _applyRect(w);
  });
}

function _applyRect(win) {
  win.el.style.left = `${win.left}px`;
  win.el.style.top = `${win.top}px`;
  win.el.style.width = `${win.width}px`;
  win.el.style.height = `${win.height}px`;
}

function _attachDrag(win, handle) {
  handle.addEventListener("mousedown", (e) => {
    if (e.target.closest("button")) return;
    e.preventDefault();
    focusWindow(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    let initLeft = win.left;
    let initTop = win.top;
    let snapZone = null;

    const onMove = (ev) => {
      if (win.maximized) {
        const stage = stageEl().getBoundingClientRect();
        const restoreW = win.prevRect?.width || 800;
        win.maximized = false;
        win.el.classList.remove("maximized");
        win.width = restoreW;
        win.height = win.prevRect?.height || 520;
        initLeft = Math.max(0, ev.clientX - stage.left - restoreW / 2);
        initTop = 4;
        win.el.style.width = `${win.width}px`;
        win.el.style.height = `${win.height}px`;
      }

      const stage = stageEl().getBoundingClientRect();
      win.left = initLeft + (ev.clientX - startX);
      win.top = Math.max(0, Math.min(stage.height - 44, initTop + (ev.clientY - startY)));
      win.el.style.left = `${win.left}px`;
      win.el.style.top = `${win.top}px`;

      // Edge snap detection
      const relX = ev.clientX - stage.left;
      const relY = ev.clientY - stage.top;
      const preview = snapPreview();
      if (relX < 18) {
        snapZone = "left";
        preview.style.left = "6px";
        preview.style.top = "6px";
        preview.style.width = `${Math.round(stage.width / 2) - 9}px`;
        preview.style.height = `${stage.height - 80}px`;
        preview.classList.remove("hidden");
      } else if (relX > stage.width - 18) {
        snapZone = "right";
        preview.style.left = `${Math.round(stage.width / 2) + 3}px`;
        preview.style.top = "6px";
        preview.style.width = `${Math.round(stage.width / 2) - 9}px`;
        preview.style.height = `${stage.height - 80}px`;
        preview.classList.remove("hidden");
      } else if (relY < 10) {
        snapZone = "top";
        preview.style.left = "6px";
        preview.style.top = "6px";
        preview.style.width = `${stage.width - 12}px`;
        preview.style.height = `${stage.height - 80}px`;
        preview.classList.remove("hidden");
      } else {
        snapZone = null;
        preview.classList.add("hidden");
      }
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      snapPreview().classList.add("hidden");
      if (snapZone) {
        snapWindow(win.id, snapZone);
      }
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  });
}

function _attachResize(win, el) {
  el.querySelectorAll(".win-resize-handle").forEach((handle) => {
    handle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      focusWindow(win.id);
      if (win.maximized) return;

      const dir = handle.dataset.dir;
      const startX = e.clientX;
      const startY = e.clientY;
      const startRect = { left: win.left, top: win.top, width: win.width, height: win.height };
      const minW = 340;
      const minH = 240;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (dir.includes("e")) win.width = Math.max(minW, startRect.width + dx);
        if (dir.includes("s")) win.height = Math.max(minH, startRect.height + dy);
        if (dir.includes("w")) {
          const nextW = Math.max(minW, startRect.width - dx);
          if (nextW > minW) {
            win.width = nextW;
            win.left = startRect.left + dx;
          }
        }
        if (dir.includes("n")) {
          const nextH = Math.max(minH, startRect.height - dy);
          if (nextH > minH && startRect.top + dy >= 0) {
            win.height = nextH;
            win.top = startRect.top + dy;
          }
        }
        _applyRect(win);
      };

      const onUp = () => {
        document.removeEventListener("mousemove", onMove);
        document.removeEventListener("mouseup", onUp);
      };

      document.addEventListener("mousemove", onMove);
      document.addEventListener("mouseup", onUp);
    });
  });
}

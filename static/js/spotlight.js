/**
 * CONNECT OS — Spotlight Universal Search (Apps, Files, Notes, Settings, Math)
 */
import { osState } from "./state.js";
import { getAllApps, launchApp } from "./apps/registry.js";

let selectedIdx = 0;
let currentResults = [];

export function initSpotlight() {
  const overlay = document.getElementById("spotlight-overlay");
  const input = document.getElementById("spotlight-input");
  if (!overlay || !input) return;

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeSpotlight();
  });

  input.addEventListener("input", () => {
    selectedIdx = 0;
    _renderResults(input.value.trim());
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSpotlight();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      selectedIdx = Math.min(currentResults.length - 1, selectedIdx + 1);
      _highlightRow();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      selectedIdx = Math.max(0, selectedIdx - 1);
      _highlightRow();
    } else if (e.key === "Enter" && currentResults[selectedIdx]) {
      e.preventDefault();
      const chosen = currentResults[selectedIdx];
      closeSpotlight();
      chosen.run();
    }
  });
}

export function openSpotlight() {
  const overlay = document.getElementById("spotlight-overlay");
  const input = document.getElementById("spotlight-input");
  if (!overlay || !input) return;
  overlay.classList.remove("hidden");
  input.value = "";
  selectedIdx = 0;
  _renderResults("");
  setTimeout(() => input.focus(), 20);
}

export function closeSpotlight() {
  document.getElementById("spotlight-overlay")?.classList.add("hidden");
}

function _tryEvalMath(expr) {
  const clean = expr.replace(/^=/, "").trim();
  if (!clean || !/^[0-9+\-*/().\s^%]+$/.test(clean) || !/[+\-*/^%]/.test(clean)) return null;
  try {
    const val = Function(`"use strict"; return (${clean.replace(/\^/g, "**")})`)();
    if (typeof val === "number" && Number.isFinite(val)) return val;
  } catch {
    return null;
  }
  return null;
}

function _renderResults(query) {
  const container = document.getElementById("spotlight-results");
  if (!container) return;
  const q = query.toLowerCase();
  const results = [];

  // Inline Calculator evaluation
  const mathAns = _tryEvalMath(query);
  if (mathAns !== null) {
    results.push({
      kind: "Calculator",
      title: `${query} = ${mathAns}`,
      sub: "Press Enter to open Calculator",
      run: () => launchApp("calculator"),
    });
  }

  // Apps
  getAllApps(osState.preferences.installed_apps || []).forEach((app) => {
    if (!q || app.name.toLowerCase().includes(q) || (app.keywords || "").includes(q)) {
      results.push({
        kind: "Application",
        title: app.name,
        sub: app.tagline || "Open application",
        run: () => launchApp(app.id),
      });
    }
  });

  // Files
  if (q) {
    osState.filesCache
      .filter((f) => !f.is_trashed && f.name.toLowerCase().includes(q))
      .slice(0, 6)
      .forEach((f) => {
        results.push({
          kind: f.type === "folder" ? "Folder" : "File",
          title: f.name,
          sub: f.mime_type,
          run: () => {
            if (f.type === "folder") launchApp("file-manager", { folderId: f.id });
            else if (f.mime_type?.startsWith("image/")) launchApp("image-gallery", { fileId: f.id });
            else launchApp("text-editor", { fileId: f.id });
          },
        });
      });

    // Notes
    osState.notesCache
      .filter((n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((n) => {
        results.push({
          kind: "Note",
          title: n.title,
          sub: n.folder || "General",
          run: () => launchApp("notes", { noteId: n.id }),
        });
      });

    // AI quick ask
    results.push({
      kind: "Connect AI",
      title: `Ask Connect AI: "${query}"`,
      sub: "Launch Connect AI with this prompt",
      run: () => launchApp("ai-assistant", { prompt: query }),
    });
  }

  currentResults = results.slice(0, 12);
  if (currentResults.length === 0) {
    container.innerHTML = `<div class="p-3 text-center text-secondary small">No results found.</div>`;
    return;
  }

  container.innerHTML = currentResults
    .map(
      (r, idx) => `
    <div class="spotlight-row ${idx === selectedIdx ? "active" : ""}" data-spot-idx="${idx}">
      <div>
        <div class="fw-semibold small">${r.title}</div>
        <div style="font-size:0.72rem;opacity:0.72">${r.sub}</div>
      </div>
      <span class="badge bg-secondary">${r.kind}</span>
    </div>`
    )
    .join("");

  container.querySelectorAll(".spotlight-row").forEach((row) => {
    row.addEventListener("click", () => {
      const idx = Number(row.dataset.spotIdx);
      closeSpotlight();
      currentResults[idx]?.run();
    });
  });
}

function _highlightRow() {
  const rows = document.querySelectorAll("#spotlight-results .spotlight-row");
  rows.forEach((r, idx) => r.classList.toggle("active", idx === selectedIdx));
  rows[selectedIdx]?.scrollIntoView({ block: "nearest" });
}

/**
 * macOS Console — Live OS Event Log Viewer & Log Export
 */
import { apiRequest } from "../api.js";
import { SF } from "../sf-icons.js";
import { osState, on, emit, pushNotification, logOSEvent } from "../state.js";

export function mountConsole(container) {
  let categoryFilter = "ALL";
  let query = "";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="sidebar-label">Sources</div>
        <div class="d-grid gap-1">
          <div class="sidebar-item active" data-con-cat="ALL">${SF.layers(14)} All Messages</div>
          <div class="sidebar-item" data-con-cat="System">${SF.settings(14)} System</div>
          <div class="sidebar-item" data-con-cat="Notification">${SF.info(14)} Notifications</div>
          <div class="sidebar-item" data-con-cat="Finder">${SF.macFolder(14)} Finder</div>
          <div class="sidebar-item" data-con-cat="Security">${SF.user(14)} Security</div>
        </div>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <input type="search" id="con-search" class="form-control form-control-sm cos-input" style="max-width:240px" placeholder="Filter logs..." />
          <div class="ms-auto d-flex gap-2">
            <button class="cos-btn-ghost btn-sm" id="con-export">Save .log to Documents</button>
            <button class="cos-btn-ghost btn-sm text-danger" id="con-clear">Clear</button>
          </div>
        </div>
        <div class="app-body-scroll p-2 font-monospace small" id="con-rows"></div>
      </div>
    </div>
  `;

  const rowsEl = container.querySelector("#con-rows");

  function render() {
    const logs = (osState.systemLogs || []).filter((entry) => {
      if (categoryFilter !== "ALL" && entry.category !== categoryFilter) return false;
      if (query && !`${entry.category} ${entry.message} ${entry.time}`.toLowerCase().includes(query)) return false;
      return true;
    });
    if (!logs.length) {
      rowsEl.innerHTML = `<div class="text-center text-secondary py-5">No matching log events.</div>`;
      return;
    }
    rowsEl.innerHTML = logs
      .map(
        (l) => `
      <div class="d-flex gap-2 py-1 px-2 border-bottom border-secondary border-opacity-10">
        <span class="text-secondary flex-shrink-0">${l.time}</span>
        <span class="badge bg-primary bg-opacity-25 text-info flex-shrink-0" style="min-width:84px">${l.category}</span>
        <span class="text-break">${String(l.message || "").replace(/</g, "&lt;")}</span>
      </div>`
      )
      .join("");
  }

  container.querySelectorAll("[data-con-cat]").forEach((el) => {
    el.onclick = () => {
      categoryFilter = el.dataset.conCat;
      container.querySelectorAll("[data-con-cat]").forEach((x) => x.classList.toggle("active", x === el));
      render();
    };
  });

  container.querySelector("#con-search").oninput = (e) => {
    query = e.target.value.toLowerCase().trim();
    render();
  };

  container.querySelector("#con-clear").onclick = () => {
    osState.systemLogs = [];
    logOSEvent("System", "Console log buffer cleared.");
    render();
  };

  container.querySelector("#con-export").onclick = async () => {
    const docsFolder = (osState.filesCache || []).find((f) => f.type === "folder" && f.name === "Documents");
    const content = (osState.systemLogs || [])
      .map((l) => `[${l.time}] [${l.category}] ${l.message}`)
      .join("\n");
    const fileName = `macos-console-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.log`;
    try {
      const res = await apiRequest("/api/files/file", {
        method: "POST",
        body: JSON.stringify({
          name: fileName,
          content,
          parent_id: docsFolder ? docsFolder.id : "root",
          mime_type: "text/plain",
        }),
      });
      if (res.file) {
        osState.filesCache.push(res.file);
        emit("files:changed");
      }
      pushNotification({ title: "Console", body: `Exported ${fileName} to Documents.`, app: "Console" });
    } catch (err) {
      pushNotification({ title: "Console Export Error", body: err.message, app: "Console" });
    }
  };

  const unsub = on("logs:changed", render);
  render();
  return () => unsub();
}

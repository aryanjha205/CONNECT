/**
 * CONNECT OS — Finder-Inspired File Manager
 */
import { apiRequest, getToken } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { setWindowTitle } from "../window-manager.js";
import { launchApp } from "./registry.js";

export function mountFileManager(container, winObj, launchArgs = {}) {
  let currentFolderId = launchArgs.folderId || "root";
  let navHistory = [currentFolderId];
  let navIndex = 0;
  let viewMode = "grid";
  let sortBy = "name";
  let sortOrder = "asc";
  let filterMode = "folder"; // folder | starred | trash | search
  let searchQuery = "";
  let selectedId = null;
  let items = [];

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">Favorites</div>
        <button class="app-nav-btn active" data-loc="root">🏠 Home</button>
        <button class="app-nav-btn" data-sys="desktop">🖥️ Desktop</button>
        <button class="app-nav-btn" data-sys="documents">📄 Documents</button>
        <button class="app-nav-btn" data-sys="downloads">⬇️ Downloads</button>
        <button class="app-nav-btn" data-sys="pictures">🖼️ Pictures</button>
        <button class="app-nav-btn" data-sys="music">🎵 Music</button>
        <button class="app-nav-btn" data-sys="videos">🎬 Videos</button>
        <div class="app-sidebar-title">Collections</div>
        <button class="app-nav-btn" data-mode="starred">⭐ Starred</button>
        <button class="app-nav-btn" data-mode="trash">🗑️ Trash</button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="d-flex align-items-center gap-1">
            <button class="cos-btn-ghost" id="fm-back-btn" title="Back">&larr;</button>
            <button class="cos-btn-ghost" id="fm-fwd-btn" title="Forward">&rarr;</button>
            <span class="ms-2 fw-semibold small" id="fm-path-label">Home</span>
          </div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <input type="search" id="fm-search" class="form-control form-control-sm cos-input" style="width:155px;padding:4px 8px" placeholder="Search files..." />
            <select id="fm-sort" class="form-select form-select-sm cos-input" style="width:115px;padding:4px 8px">
              <option value="name">Sort: Name</option>
              <option value="size">Sort: Size</option>
              <option value="updated_at">Sort: Date</option>
            </select>
            <button class="cos-btn-ghost" id="fm-view-toggle">List</button>
            <button class="cos-btn-ghost" id="fm-new-folder">+ Folder</button>
            <label class="cos-btn-primary m-0" style="padding:4px 10px;font-size:0.78rem;cursor:pointer">
              Upload
              <input type="file" id="fm-upload-input" class="d-none" multiple />
            </label>
          </div>
        </div>
        <div class="d-flex flex-1 min-h-0" style="flex:1;min-height:0">
          <div class="app-body-scroll" id="fm-listing"></div>
          <div class="fm-preview-pane" id="fm-preview">
            <div class="text-secondary small text-center mt-4">Select a file or folder to inspect &amp; preview.</div>
          </div>
        </div>
      </div>
    </div>
  `;

  const listingEl = container.querySelector("#fm-listing");
  const previewEl = container.querySelector("#fm-preview");
  const pathLabel = container.querySelector("#fm-path-label");

  async function refreshAllCache() {
    try {
      const res = await apiRequest("/api/files?all=true", { cacheStore: "files", cacheKey: "all_files" });
      osState.filesCache = res.files || [];
      emit("files:changed");
    } catch {}
  }

  async function loadView() {
    listingEl.innerHTML = `<div class="text-secondary small p-3">Loading...</div>`;
    let url = `/api/files?sort=${sortBy}&order=${sortOrder}`;
    if (filterMode === "trash") {
      url += "&trashed=true";
      pathLabel.textContent = "Trash";
      setWindowTitle(winObj.id, "File Manager — Trash");
    } else if (filterMode === "starred") {
      url += "&starred=true";
      pathLabel.textContent = "Starred";
      setWindowTitle(winObj.id, "File Manager — Starred");
    } else if (filterMode === "search" && searchQuery) {
      url += `&q=${encodeURIComponent(searchQuery)}`;
      pathLabel.textContent = `Search: "${searchQuery}"`;
    } else {
      url += `&parent_id=${encodeURIComponent(currentFolderId)}`;
      const folderObj = osState.filesCache.find((f) => f.id === currentFolderId);
      const title = currentFolderId === "root" ? "Home" : folderObj?.name || "Folder";
      pathLabel.textContent = title;
      setWindowTitle(winObj.id, `File Manager — ${title}`);
    }

    try {
      const data = await apiRequest(url, { cacheStore: "files", cacheKey: url });
      items = data.files || [];
    } catch {
      items = [];
    }
    renderItems();
  }

  function formatSize(bytes) {
    if (!bytes) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fileIcon(f) {
    if (f.type === "folder") return "📁";
    if (f.mime_type?.startsWith("image/")) return "🖼️";
    if (f.mime_type?.startsWith("audio/")) return "🎵";
    if (f.mime_type?.startsWith("video/")) return "🎬";
    if (f.name.endsWith(".py") || f.name.endsWith(".js") || f.name.endsWith(".json")) return "💻";
    if (f.name.endsWith(".md") || f.name.endsWith(".txt")) return "📝";
    return "📄";
  }

  function renderItems() {
    if (items.length === 0) {
      listingEl.innerHTML = `<div class="text-center text-secondary py-5 small">This folder is empty. Drag or upload files, or create a new folder.</div>`;
      return;
    }

    if (viewMode === "grid") {
      listingEl.innerHTML = `<div class="fm-grid">${items
        .map(
          (f) => `
        <div class="fm-item-card ${selectedId === f.id ? "selected" : ""}" data-fid="${f.id}">
          <div style="font-size:2.1rem;line-height:1">${fileIcon(f)}</div>
          <div class="fm-item-name">${f.name}</div>
          <div class="text-secondary" style="font-size:0.68rem">${f.type === "folder" ? "Folder" : formatSize(f.size)}</div>
        </div>`
        )
        .join("")}</div>`;
    } else {
      listingEl.innerHTML = `
        <table class="table table-sm table-borderless align-middle small" style="color:var(--text-primary)">
          <thead><tr class="text-secondary"><th>Name</th><th>Type</th><th>Size</th><th>Modified</th></tr></thead>
          <tbody>
            ${items
              .map(
                (f) => `
              <tr class="fm-row ${selectedId === f.id ? "table-active" : ""}" data-fid="${f.id}" style="cursor:pointer">
                <td>${fileIcon(f)} <span class="ms-1">${f.name}</span></td>
                <td class="text-secondary">${f.type === "folder" ? "Folder" : f.mime_type}</td>
                <td class="text-secondary">${f.type === "folder" ? "--" : formatSize(f.size)}</td>
                <td class="text-secondary">${f.updated_at ? new Date(f.updated_at).toLocaleDateString() : ""}</td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    }

    listingEl.querySelectorAll("[data-fid]").forEach((el) => {
      el.addEventListener("click", () => {
        selectedId = el.dataset.fid;
        renderItems();
        showPreview(selectedId);
      });
      el.addEventListener("dblclick", () => openItem(el.dataset.fid));
    });
  }

  async function openItem(fid) {
    const f = items.find((x) => x.id === fid);
    if (!f) return;
    if (f.type === "folder") {
      filterMode = "folder";
      currentFolderId = f.id;
      navHistory = navHistory.slice(0, navIndex + 1);
      navHistory.push(currentFolderId);
      navIndex = navHistory.length - 1;
      loadView();
      return;
    }
    if (f.mime_type?.startsWith("image/")) {
      launchApp("image-gallery", { fileId: f.id });
    } else if (f.mime_type?.startsWith("audio/")) {
      launchApp("music-player", { fileId: f.id });
    } else if (f.mime_type?.startsWith("video/")) {
      launchApp("video-player", { fileId: f.id });
    } else {
      launchApp("text-editor", { fileId: f.id });
    }
  }

  async function showPreview(fid) {
    const item = items.find((x) => x.id === fid);
    if (!item) return;
    previewEl.innerHTML = `<div class="small text-secondary">Loading preview...</div>`;

    let full = item;
    if (item.type === "file") {
      try {
        const res = await apiRequest(`/api/files/${fid}`, { cacheStore: "files", cacheKey: `file_${fid}` });
        full = res.file || item;
      } catch {}
    }

    let previewBody = "";
    if (full.type === "folder") {
      previewBody = `<div class="text-center py-3" style="font-size:3rem">📁</div>`;
    } else if (full.mime_type?.startsWith("image/")) {
      const src =
        full.mime_type === "image/svg+xml" && !full.is_base64
          ? `data:image/svg+xml;utf8,${encodeURIComponent(full.content || "")}`
          : `data:${full.mime_type};base64,${full.content || ""}`;
      previewBody = `<img src="${src}" alt="${full.name}" class="img-fluid rounded mb-2" style="max-height:170px;object-fit:contain" />`;
    } else if (!full.is_base64 && full.content !== undefined) {
      const snippet = (full.content || "").slice(0, 600).replace(/</g, "&lt;");
      previewBody = `<pre class="p-2 rounded small mb-2" style="background:var(--surface-input);max-height:160px;overflow:auto;font-size:0.72rem">${snippet || "(empty file)"}</pre>`;
    } else {
      previewBody = `<div class="text-center py-3" style="font-size:2.8rem">${fileIcon(full)}</div>`;
    }

    const isTrash = full.is_trashed;
    previewEl.innerHTML = `
      ${previewBody}
      <div class="fw-bold small mb-1 text-break">${full.name}</div>
      <div class="text-secondary mb-3" style="font-size:0.72rem">
        ${full.type === "folder" ? "Folder" : `${full.mime_type} &bull; ${formatSize(full.size)}`}
      </div>
      <div class="d-grid gap-2">
        <button class="cos-btn-primary btn-sm" id="fm-act-open">${full.type === "folder" ? "Open Folder" : "Open in App"}</button>
        ${
          full.type === "file"
            ? `<button class="cos-btn-ghost" id="fm-act-dl">Download</button>`
            : ""
        }
        <button class="cos-btn-ghost" id="fm-act-star">${full.is_starred ? "Unstar" : "Add to Starred"}</button>
        <button class="cos-btn-ghost" id="fm-act-rename">Rename</button>
        ${
          isTrash
            ? `<button class="cos-btn-ghost text-success" id="fm-act-restore">Restore</button>
               <button class="cos-btn-ghost text-danger" id="fm-act-perm-del">Delete Forever</button>`
            : `<button class="cos-btn-ghost text-danger" id="fm-act-trash">Move to Trash</button>`
        }
      </div>
    `;

    previewEl.querySelector("#fm-act-open")?.addEventListener("click", () => openItem(full.id));
    previewEl.querySelector("#fm-act-dl")?.addEventListener("click", async () => {
      const resp = await fetch(`/api/files/${full.id}/download`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const blob = await resp.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = full.name;
      a.click();
      URL.revokeObjectURL(a.href);
    });
    previewEl.querySelector("#fm-act-star")?.addEventListener("click", async () => {
      await apiRequest(`/api/files/${full.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_starred: !full.is_starred }),
      });
      await refreshAllCache();
      await loadView();
      showPreview(full.id);
    });
    previewEl.querySelector("#fm-act-rename")?.addEventListener("click", async () => {
      const next = window.prompt("Rename item:", full.name);
      if (!next || !next.trim()) return;
      await apiRequest(`/api/files/${full.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: next.trim() }),
      });
      await refreshAllCache();
      await loadView();
      showPreview(full.id);
    });
    previewEl.querySelector("#fm-act-trash")?.addEventListener("click", async () => {
      await apiRequest(`/api/files/${full.id}`, { method: "DELETE" });
      selectedId = null;
      previewEl.innerHTML = `<div class="text-secondary small text-center mt-4">Moved to Trash.</div>`;
      await refreshAllCache();
      await loadView();
    });
    previewEl.querySelector("#fm-act-restore")?.addEventListener("click", async () => {
      await apiRequest(`/api/files/${full.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_trashed: false }),
      });
      await refreshAllCache();
      await loadView();
    });
    previewEl.querySelector("#fm-act-perm-del")?.addEventListener("click", async () => {
      await apiRequest(`/api/files/${full.id}?permanent=true`, { method: "DELETE" });
      selectedId = null;
      previewEl.innerHTML = `<div class="text-secondary small text-center mt-4">Permanently deleted.</div>`;
      await refreshAllCache();
      await loadView();
    });
  }

  // Sidebar navigation
  container.querySelectorAll(".app-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".app-nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (btn.dataset.loc === "root") {
        filterMode = "folder";
        currentFolderId = "root";
      } else if (btn.dataset.sys) {
        filterMode = "folder";
        const f = osState.filesCache.find((x) => x.system_key === btn.dataset.sys);
        currentFolderId = f ? f.id : "root";
      } else if (btn.dataset.mode) {
        filterMode = btn.dataset.mode;
      }
      loadView();
    });
  });

  container.querySelector("#fm-back-btn").onclick = () => {
    if (navIndex > 0) {
      navIndex--;
      filterMode = "folder";
      currentFolderId = navHistory[navIndex];
      loadView();
    }
  };
  container.querySelector("#fm-fwd-btn").onclick = () => {
    if (navIndex < navHistory.length - 1) {
      navIndex++;
      filterMode = "folder";
      currentFolderId = navHistory[navIndex];
      loadView();
    }
  };
  container.querySelector("#fm-view-toggle").onclick = (e) => {
    viewMode = viewMode === "grid" ? "list" : "grid";
    e.target.textContent = viewMode === "grid" ? "List" : "Grid";
    renderItems();
  };
  container.querySelector("#fm-sort").onchange = (e) => {
    sortBy = e.target.value;
    loadView();
  };
  container.querySelector("#fm-search").oninput = (e) => {
    searchQuery = e.target.value.trim();
    filterMode = searchQuery ? "search" : "folder";
    loadView();
  };
  container.querySelector("#fm-new-folder").onclick = async () => {
    const name = window.prompt("New folder name:", "Untitled Folder");
    if (!name || !name.trim()) return;
    try {
      await apiRequest("/api/files/folder", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), parent_id: currentFolderId }),
      });
      await refreshAllCache();
      loadView();
    } catch (err) {
      pushNotification({ title: "Create Folder", body: err.message, app: "File Manager" });
    }
  };
  container.querySelector("#fm-upload-input").onchange = async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("parent_id", currentFolderId);
      try {
        await apiRequest("/api/files/file", { method: "POST", body: fd });
        pushNotification({ title: "Upload Complete", body: `Uploaded ${file.name}`, app: "File Manager" });
      } catch (err) {
        pushNotification({ title: "Upload Failed", body: err.message, app: "File Manager" });
      }
    }
    e.target.value = "";
    await refreshAllCache();
    loadView();
  };

  refreshAllCache().then(loadView);
}

/**
 * CONNECT OS — Finder (Authentic macOS File Manager UI)
 */
import { apiRequest, getToken } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { setWindowTitle } from "../window-manager.js";
import { launchApp } from "./registry.js";
import { SF } from "../sf-icons.js";
import { promptOSModal, showContextMenu, showSystemModal } from "../desktop.js";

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
        <button class="app-nav-btn active" data-loc="root">${SF.home(15)} <span>Home</span></button>
        <button class="app-nav-btn" data-sys="desktop">${SF.desktop(15)} <span>Desktop</span></button>
        <button class="app-nav-btn" data-sys="documents">${SF.doc(15)} <span>Documents</span></button>
        <button class="app-nav-btn" data-sys="downloads">${SF.download(15)} <span>Downloads</span></button>
        <button class="app-nav-btn" data-sys="pictures">${SF.photo(15)} <span>Pictures</span></button>
        <button class="app-nav-btn" data-sys="music">${SF.music(15)} <span>Music</span></button>
        <button class="app-nav-btn" data-sys="videos">${SF.video(15)} <span>Videos</span></button>
        <div class="app-sidebar-title">Collections</div>
        <button class="app-nav-btn" data-mode="starred">${SF.star(15)} <span>Starred</span></button>
        <button class="app-nav-btn" data-mode="trash">${SF.trash(15)} <span>Trash</span></button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="d-flex align-items-center gap-1">
            <button class="cos-btn-ghost px-2" id="fm-back-btn" title="Back">${SF.back(14)}</button>
            <button class="cos-btn-ghost px-2" id="fm-fwd-btn" title="Forward">${SF.forward(14)}</button>
            <span class="ms-2 fw-semibold small" id="fm-path-label">Home</span>
          </div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <div class="mac-segmented">
              <button type="button" class="mac-seg-btn active" id="fm-seg-grid" title="Icon View">${SF.grid(13)}</button>
              <button type="button" class="mac-seg-btn" id="fm-seg-list" title="List View">${SF.list(13)}</button>
            </div>
            <input type="search" id="fm-search" class="form-control form-control-sm cos-input" style="width:145px;padding:3px 10px" placeholder="Search" />
            <select id="fm-sort" class="form-select form-select-sm cos-input" style="width:108px;padding:3px 8px">
              <option value="name">Name</option>
              <option value="size">Size</option>
              <option value="updated_at">Date</option>
            </select>
            <button class="cos-btn-ghost" id="fm-new-folder">${SF.plus(13)} Folder</button>
            <button class="cos-btn-ghost" id="fm-new-file">${SF.doc(13)} File</button>
            <button class="cos-btn-ghost text-danger hidden" id="fm-empty-trash">Empty Trash</button>
            <label class="cos-btn-primary m-0 d-inline-flex align-items-center gap-1" style="padding:4px 10px;font-size:0.78rem;cursor:pointer">
              ${SF.upload(13)} <span>Upload</span>
              <input type="file" id="fm-upload-input" class="d-none" multiple />
            </label>
          </div>
        </div>
        <div class="d-flex flex-1 min-h-0" style="flex:1;min-height:0">
          <div class="app-body-scroll" id="fm-listing"></div>
          <div class="fm-preview-pane hidden" id="fm-preview"></div>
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
    const emptyBtn = container.querySelector("#fm-empty-trash");
    if (emptyBtn) emptyBtn.classList.toggle("hidden", filterMode !== "trash");

    if (filterMode === "trash") {
      url += "&trashed=true";
      pathLabel.textContent = "Trash";
      setWindowTitle(winObj.id, "Finder — Trash");
    } else if (filterMode === "starred") {
      url += "&starred=true";
      pathLabel.textContent = "Starred";
      setWindowTitle(winObj.id, "Finder — Starred");
    } else if (filterMode === "search" && searchQuery) {
      url += `&q=${encodeURIComponent(searchQuery)}`;
      pathLabel.textContent = `Search: "${searchQuery}"`;
    } else {
      url += `&parent_id=${encodeURIComponent(currentFolderId)}`;
      const folderObj = osState.filesCache.find((f) => f.id === currentFolderId);
      const title = currentFolderId === "root" ? "Home" : folderObj?.name || "Folder";
      pathLabel.textContent = title;
      setWindowTitle(winObj.id, `Finder — ${title}`);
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

  function fileGraphic(f, size = 50) {
    if (f.type === "folder") return SF.macFolder(size + 6);
    if (f.mime_type?.startsWith("image/")) return SF.macFile(size - 4, "IMG", "#ec4899");
    if (f.mime_type?.startsWith("audio/")) return SF.macFile(size - 4, "AUD", "#f43f5e");
    if (f.mime_type?.startsWith("video/")) return SF.macFile(size - 4, "VID", "#6366f1");
    if (f.name.endsWith(".py")) return SF.macFile(size - 4, "PY", "#2563eb");
    if (f.name.endsWith(".js")) return SF.macFile(size - 4, "JS", "#eab308");
    if (f.name.endsWith(".md")) return SF.macFile(size - 4, "MD", "#0ea5e9");
    if (f.name.endsWith(".txt")) return SF.macFile(size - 4, "TXT", "#64748b");
    if (f.name.toLowerCase().endsWith(".apk")) return SF.macFile(size - 4, "APK", "#22c55e");
    return SF.macFile(size - 4, "FILE", "#475569");
  }

  function renderItems() {
    if (items.length === 0) {
      listingEl.innerHTML = `<div class="text-center text-secondary py-5 small">This folder is empty.</div>`;
      return;
    }

    if (viewMode === "grid") {
      listingEl.innerHTML = `<div class="fm-grid">${items
        .map(
          (f) => `
        <div class="fm-item-card ${selectedId === f.id ? "selected" : ""}" data-fid="${f.id}">
          <div class="d-flex justify-content-center">${fileGraphic(f, 52)}</div>
          <div class="fm-item-name">${f.name}</div>
          <div class="text-secondary" style="font-size:0.68rem">${f.type === "folder" ? "Folder" : formatSize(f.size)}</div>
        </div>`
        )
        .join("")}</div>`;
    } else {
      listingEl.innerHTML = `
        <table class="table table-sm table-borderless align-middle small" style="color:var(--text-primary)">
          <thead><tr class="text-secondary"><th>Name</th><th>Kind</th><th>Size</th><th>Date Modified</th></tr></thead>
          <tbody>
            ${items
              .map(
                (f) => `
              <tr class="fm-row ${selectedId === f.id ? "table-active" : ""}" data-fid="${f.id}" style="cursor:pointer">
                <td class="d-flex align-items-center gap-2">${fileGraphic(f, 20)} <span>${f.name}</span></td>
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
    if (f.name.toLowerCase().endsWith(".apk")) launchApp("apk-installer", { fileId: f.id });
    else if (f.mime_type?.startsWith("image/")) launchApp("image-gallery", { fileId: f.id });
    else if (f.mime_type?.startsWith("audio/")) launchApp("music-player", { fileId: f.id });
    else if (f.mime_type?.startsWith("video/")) launchApp("video-player", { fileId: f.id });
    else launchApp("text-editor", { fileId: f.id });
  }

  async function showPreview(fid) {
    const item = items.find((x) => x.id === fid);
    if (!item) {
      previewEl.classList.add("hidden");
      return;
    }
    previewEl.classList.remove("hidden");
    previewEl.innerHTML = `<div class="small text-secondary">Loading...</div>`;

    let full = item;
    if (item.type === "file") {
      try {
        const res = await apiRequest(`/api/files/${fid}`, { cacheStore: "files", cacheKey: `file_${fid}` });
        full = res.file || item;
      } catch {}
    }

    let previewBody = "";
    if (full.type === "folder") {
      previewBody = `<div class="text-center py-3">${SF.macFolder(68)}</div>`;
    } else if (full.mime_type?.startsWith("image/")) {
      const src =
        full.mime_type === "image/svg+xml" && !full.is_base64
          ? `data:image/svg+xml;utf8,${encodeURIComponent(full.content || "")}`
          : `data:${full.mime_type};base64,${full.content || ""}`;
      previewBody = `<img src="${src}" alt="${full.name}" class="img-fluid rounded mb-2" style="max-height:150px;object-fit:contain" />`;
    } else if (!full.is_base64 && full.content !== undefined) {
      const snippet = (full.content || "").slice(0, 600).replace(/</g, "&lt;");
      previewBody = `<pre class="p-2 rounded small mb-2" style="background:var(--surface-input);max-height:150px;overflow:auto;font-size:0.72rem">${snippet || "(empty file)"}</pre>`;
    } else {
      previewBody = `<div class="text-center py-3">${fileGraphic(full, 60)}</div>`;
    }

    const isTrash = full.is_trashed;
    previewEl.innerHTML = `
      ${previewBody}
      <div class="fw-bold small mb-1 text-break">${full.name}</div>
      <div class="text-secondary mb-3" style="font-size:0.72rem">
        ${full.type === "folder" ? "Folder" : `${full.mime_type} &bull; ${formatSize(full.size)}`}
      </div>
      <div class="d-grid gap-2">
        <button class="cos-btn-primary btn-sm" id="fm-act-open">${full.type === "folder" ? "Open Folder" : full.name.toLowerCase().endsWith(".apk") ? "Install APK" : "Open"}</button>
        ${full.type === "file" ? `<button class="cos-btn-ghost" id="fm-act-dl">Download</button>` : ""}
        <button class="cos-btn-ghost" id="fm-act-star">${full.is_starred ? "Remove Star" : "Add Star"}</button>
        <button class="cos-btn-ghost" id="fm-act-rename">Rename</button>
        ${full.type === "file" && !isTrash ? `<button class="cos-btn-ghost" id="fm-act-dup">Duplicate</button>` : ""}
        ${!isTrash ? `<button class="cos-btn-ghost" id="fm-act-move">Move To...</button>` : ""}
        ${
          isTrash
            ? `<button class="cos-btn-ghost text-success" id="fm-act-restore">Put Back</button>
               <button class="cos-btn-ghost text-danger" id="fm-act-perm-del">Delete Immediately</button>`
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
      const next = await promptOSModal("Rename", "New name", full.name);
      if (!next || !next.trim()) return;
      await apiRequest(`/api/files/${full.id}`, {
        method: "PUT",
        body: JSON.stringify({ name: next.trim() }),
      });
      await refreshAllCache();
      await loadView();
      showPreview(full.id);
    });
    previewEl.querySelector("#fm-act-dup")?.addEventListener("click", async () => {
      try {
        await apiRequest("/api/files/file", {
          method: "POST",
          body: JSON.stringify({
            name: full.name,
            content: full.content || "",
            is_base64: Boolean(full.is_base64),
            mime_type: full.mime_type || "text/plain",
            parent_id: full.parent_id || currentFolderId,
          }),
        });
        await refreshAllCache();
        await loadView();
        pushNotification({ title: "Finder", body: `Duplicated ${full.name}.`, app: "Finder" });
      } catch (err) {
        pushNotification({ title: "Duplicate Failed", body: err.message, app: "Finder" });
      }
    });
    previewEl.querySelector("#fm-act-move")?.addEventListener("click", () => {
      const folders = (osState.filesCache || []).filter(
        (f) => f.type === "folder" && !f.is_trashed && f.id !== full.id
      );
      showSystemModal(
        `Move "${full.name}"`,
        `
          <div class="small text-secondary mb-2">Choose destination folder:</div>
          <div class="d-grid gap-1" style="max-height:260px;overflow-y:auto">
            <button type="button" class="cos-btn-ghost text-start" data-move-dest="root">${SF.home(14)} Home (root)</button>
            ${folders
              .map(
                (f) => `<button type="button" class="cos-btn-ghost text-start" data-move-dest="${f.id}">${SF.macFolder(14)} ${f.name.replace(/</g, "&lt;")}</button>`
              )
              .join("")}
          </div>
        `
      );
      document.querySelectorAll("[data-move-dest]").forEach((btn) => {
        btn.onclick = async () => {
          const destId = btn.dataset.moveDest;
          document.getElementById("os-modal-backdrop")?.classList.add("hidden");
          await apiRequest(`/api/files/${full.id}`, {
            method: "PUT",
            body: JSON.stringify({ parent_id: destId }),
          });
          selectedId = null;
          previewEl.classList.add("hidden");
          await refreshAllCache();
          await loadView();
          pushNotification({ title: "Finder", body: `Moved ${full.name}.`, app: "Finder" });
        };
      });
    });
    previewEl.querySelector("#fm-act-trash")?.addEventListener("click", async () => {
      await apiRequest(`/api/files/${full.id}`, { method: "DELETE" });
      selectedId = null;
      previewEl.classList.add("hidden");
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
      previewEl.classList.add("hidden");
      await refreshAllCache();
      await loadView();
    });
  }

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
  container.querySelector("#fm-seg-grid").onclick = () => {
    viewMode = "grid";
    container.querySelector("#fm-seg-grid").classList.add("active");
    container.querySelector("#fm-seg-list").classList.remove("active");
    renderItems();
  };
  container.querySelector("#fm-seg-list").onclick = () => {
    viewMode = "list";
    container.querySelector("#fm-seg-list").classList.add("active");
    container.querySelector("#fm-seg-grid").classList.remove("active");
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
  async function doCreateFolder() {
    const name = await promptOSModal("New Folder", "Folder name", "untitled folder");
    if (!name || !name.trim()) return;
    if (filterMode !== "folder") {
      filterMode = "folder";
      currentFolderId = currentFolderId || "root";
    }
    try {
      await apiRequest("/api/files/folder", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), parent_id: currentFolderId }),
      });
      await refreshAllCache();
      loadView();
    } catch (err) {
      pushNotification({ title: "Create Folder", body: err.message, app: "Finder" });
    }
  }

  async function doCreateFile() {
    const name = await promptOSModal("New File", "File name (e.g. notes.txt, app.py)", "untitled.txt");
    if (!name || !name.trim()) return;
    if (filterMode !== "folder") {
      filterMode = "folder";
      currentFolderId = currentFolderId || "root";
    }
    try {
      const res = await apiRequest("/api/files/file", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), parent_id: currentFolderId, content: "" }),
      });
      await refreshAllCache();
      await loadView();
      if (res.file) {
        selectedId = res.file.id;
        showPreview(res.file.id);
      }
    } catch (err) {
      pushNotification({ title: "Create File", body: err.message, app: "Finder" });
    }
  }

  container.querySelector("#fm-new-folder").onclick = doCreateFolder;
  container.querySelector("#fm-new-file").onclick = doCreateFile;
  listingEl.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    showContextMenu(e.clientX, e.clientY, [
      { label: "New Folder", action: doCreateFolder },
      { label: "New File", action: doCreateFile },
      { divider: true },
      { label: "Refresh", action: loadView },
    ]);
  });
  listingEl.addEventListener("click", (e) => {
    if (!e.target.closest("[data-fid]")) {
      selectedId = null;
      previewEl.classList.add("hidden");
      renderItems();
    }
  });
  async function uploadFilesList(files) {
    if (!files.length) return;
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("parent_id", currentFolderId);
      try {
        await apiRequest("/api/files/file", { method: "POST", body: fd });
        pushNotification({ title: "Upload Complete", body: `Uploaded ${file.name}`, app: "Finder" });
      } catch (err) {
        pushNotification({ title: "Upload Failed", body: err.message, app: "Finder" });
      }
    }
    await refreshAllCache();
    loadView();
  }

  container.querySelector("#fm-upload-input").onchange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    await uploadFilesList(files);
  };

  listingEl.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes("Files")) {
      e.preventDefault();
      listingEl.style.outline = "2px dashed var(--accent)";
      listingEl.style.outlineOffset = "-6px";
    }
  });
  listingEl.addEventListener("dragleave", () => {
    listingEl.style.outline = "";
    listingEl.style.outlineOffset = "";
  });
  listingEl.addEventListener("drop", async (e) => {
    listingEl.style.outline = "";
    listingEl.style.outlineOffset = "";
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length) {
      e.preventDefault();
      await uploadFilesList(files);
    }
  });

  container.querySelector("#fm-empty-trash").onclick = async () => {
    for (const item of items) {
      await apiRequest(`/api/files/${item.id}?permanent=true`, { method: "DELETE" }).catch(() => {});
    }
    selectedId = null;
    previewEl.classList.add("hidden");
    await refreshAllCache();
    loadView();
  };

  // Finder Quick Look (Spacebar on selected file)
  const onQuickLookKey = async (e) => {
    if (e.code === "Space" && selectedId && osState.activeWindowId === winObj.id && !e.target.closest("input, textarea")) {
      e.preventDefault();
      const item = items.find((x) => x.id === selectedId);
      if (!item) return;
      let full = item;
      if (item.type === "file") {
        try {
          const res = await apiRequest(`/api/files/${item.id}`);
          full = res.file || item;
        } catch {}
      }
      let html = "";
      if (full.type === "folder") html = `<div class="text-center py-4">${SF.macFolder(84)}<div class="mt-2 small text-secondary">Folder</div></div>`;
      else if (full.mime_type?.startsWith("image/")) {
        const src = full.mime_type === "image/svg+xml" && !full.is_base64 ? `data:image/svg+xml;utf8,${encodeURIComponent(full.content || "")}` : `data:${full.mime_type};base64,${full.content || ""}`;
        html = `<div class="text-center"><img src="${src}" class="img-fluid rounded" style="max-height:360px" /></div>`;
      } else if (full.mime_type?.startsWith("audio/")) {
        html = `<audio controls class="w-100" src="data:${full.mime_type};base64,${full.content || ""}"></audio>`;
      } else if (full.mime_type?.startsWith("video/")) {
        html = `<video controls class="w-100 rounded" style="max-height:340px" src="data:${full.mime_type};base64,${full.content || ""}"></video>`;
      } else if (!full.is_base64) {
        html = `<pre class="p-3 rounded small m-0" style="background:var(--surface-input);max-height:340px;overflow:auto">${(full.content || "(empty)").replace(/</g, "&lt;")}</pre>`;
      } else {
        html = `<div class="text-center py-4">${fileGraphic(full, 72)}<div class="mt-2 small text-secondary">${full.mime_type} &bull; ${formatSize(full.size)}</div></div>`;
      }
      showSystemModal(`Quick Look — ${full.name}`, html);
    }
  };
  document.addEventListener("keydown", onQuickLookKey);

  refreshAllCache().then(loadView);
  return () => document.removeEventListener("keydown", onQuickLookKey);
}

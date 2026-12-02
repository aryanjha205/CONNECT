/**
 * CONNECT OS — Text & Code Editor (Line Numbers, Find/Replace, Markdown Preview, Save to Cloud FS)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { setWindowTitle } from "../window-manager.js";
import { promptOSModal } from "../desktop.js";

export function mountTextEditor(container, winObj, launchArgs = {}) {
  let currentFile = null;
  let previewMode = false;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <div class="d-flex gap-2 align-items-center">
          <select id="te-file-picker" class="form-select form-select-sm cos-input" style="width:190px;padding:4px 8px">
            <option value="">-- New Untitled File --</option>
          </select>
          <button class="cos-btn-primary btn-sm" id="te-save-btn">Save</button>
          <button class="cos-btn-ghost" id="te-save-as-btn">Save As</button>
          <button class="cos-btn-ghost" id="te-md-toggle">MD Preview</button>
        </div>
        <div class="d-flex gap-2 align-items-center">
          <input type="text" id="te-find-input" class="form-control form-control-sm cos-input" style="width:130px;padding:4px 8px" placeholder="Find..." />
          <button class="cos-btn-ghost" id="te-find-btn">Find Next</button>
          <span class="small text-secondary" id="te-stats">0 lines</span>
        </div>
      </div>
      <div class="code-editor-wrap" id="te-editor-pane">
        <div class="code-line-nums" id="te-lines">1</div>
        <textarea class="code-textarea" id="te-textarea" spellcheck="false" placeholder="Start typing code, markdown, or plain text..."></textarea>
      </div>
      <div class="app-body-scroll hidden" id="te-preview-pane"></div>
    </div>
  `;

  const picker = container.querySelector("#te-file-picker");
  const textarea = container.querySelector("#te-textarea");
  const linesEl = container.querySelector("#te-lines");
  const statsEl = container.querySelector("#te-stats");
  const editorPane = container.querySelector("#te-editor-pane");
  const previewPane = container.querySelector("#te-preview-pane");

  function refreshPicker() {
    const editable = osState.filesCache.filter(
      (f) => !f.is_trashed && f.type === "file" && !f.is_base64
    );
    picker.innerHTML =
      `<option value="">-- New Untitled File --</option>` +
      editable.map((f) => `<option value="${f.id}">${f.name}</option>`).join("");
    if (currentFile) picker.value = currentFile.id;
  }

  function updateLinesAndStats() {
    const val = textarea.value;
    const count = val.split("\n").length;
    linesEl.innerHTML = Array.from({ length: count }, (_, i) => i + 1).join("<br>");
    statsEl.textContent = `${count} lines &bull; ${val.length} chars`;
  }

  async function openFile(fileId) {
    if (!fileId) {
      currentFile = null;
      textarea.value = "";
      setWindowTitle(winObj.id, "Text Editor — Untitled");
      updateLinesAndStats();
      return;
    }
    const res = await apiRequest(`/api/files/${fileId}`, { cacheStore: "files", cacheKey: `file_${fileId}` });
    currentFile = res.file;
    textarea.value = currentFile.content || "";
    setWindowTitle(winObj.id, `Text Editor — ${currentFile.name}`);
    updateLinesAndStats();
  }

  async function saveFile(saveAs = false) {
    if (!currentFile || saveAs) {
      const name = await promptOSModal("Save File As", "Filename (e.g. notes.txt, script.py)", currentFile?.name || "untitled.txt");
      if (!name || !name.trim()) return;
      const docs = osState.filesCache.find((f) => f.system_key === "documents");
      const res = await apiRequest("/api/files/file", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          parent_id: docs ? docs.id : "root",
          content: textarea.value,
        }),
      });
      currentFile = res.file;
      osState.filesCache.push(currentFile);
      emit("files:changed");
      refreshPicker();
    } else {
      await apiRequest(`/api/files/${currentFile.id}`, {
        method: "PUT",
        body: JSON.stringify({ content: textarea.value }),
      });
    }
    setWindowTitle(winObj.id, `Text Editor — ${currentFile.name}`);
    pushNotification({ title: "File Saved", body: `Saved ${currentFile.name} to MongoDB Atlas.`, app: "Text Editor" });
  }

  textarea.addEventListener("input", updateLinesAndStats);
  textarea.addEventListener("scroll", () => {
    linesEl.scrollTop = textarea.scrollTop;
  });
  picker.onchange = () => openFile(picker.value);
  container.querySelector("#te-save-btn").onclick = () => saveFile(false);
  container.querySelector("#te-save-as-btn").onclick = () => saveFile(true);
  container.querySelector("#te-md-toggle").onclick = (e) => {
    previewMode = !previewMode;
    e.target.classList.toggle("active", previewMode);
    editorPane.classList.toggle("hidden", previewMode);
    previewPane.classList.toggle("hidden", !previewMode);
    if (previewMode) {
      const md = textarea.value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/^### (.*)$/gm, "<h3>$1</h3>")
        .replace(/^## (.*)$/gm, "<h2>$1</h2>")
        .replace(/^# (.*)$/gm, "<h1>$1</h1>")
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/\n/g, "<br/>");
      previewPane.innerHTML = `<div class="p-2">${md}</div>`;
    }
  };
  container.querySelector("#te-find-btn").onclick = () => {
    const q = container.querySelector("#te-find-input").value;
    if (!q) return;
    const start = textarea.selectionEnd;
    let idx = textarea.value.indexOf(q, start);
    if (idx === -1) idx = textarea.value.indexOf(q, 0);
    if (idx !== -1) {
      textarea.focus();
      textarea.setSelectionRange(idx, idx + q.length);
    }
  };

  refreshPicker();
  if (launchArgs.fileId) openFile(launchArgs.fileId);
  else updateLinesAndStats();
}

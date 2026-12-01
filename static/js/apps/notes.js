/**
 * CONNECT OS — Notes (Rich Text, Folders, Pinning, Search, AI Summarization)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { launchApp } from "./registry.js";
import { SF } from "../sf-icons.js";

export function mountNotes(container, winObj, launchArgs = {}) {
  let notes = [];
  let activeId = launchArgs.noteId || null;
  let search = "";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar" style="width:245px">
        <div class="d-flex gap-1 mb-2">
          <button class="cos-btn-primary btn-sm flex-1" style="flex:1" id="notes-new-btn">+ New Note</button>
        </div>
        <input type="search" id="notes-search" class="form-control form-control-sm cos-input mb-2" placeholder="Search notes..." />
        <div id="notes-list" class="d-flex flex-column gap-1" style="overflow-y:auto;flex:1"></div>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="d-flex gap-1 flex-wrap">
            <button class="cos-btn-ghost" data-cmd="bold"><b>B</b></button>
            <button class="cos-btn-ghost" data-cmd="italic"><i>I</i></button>
            <button class="cos-btn-ghost" data-cmd="insertUnorderedList">&bull; List</button>
            <button class="cos-btn-ghost" data-cmd="formatBlock" data-val="H3">H3</button>
          </div>
          <div class="d-flex gap-1">
            <button class="cos-btn-ghost" id="notes-pin-btn" title="Pin Note">${SF.pin(14)}</button>
            <button class="cos-btn-ghost d-inline-flex align-items-center gap-1" id="notes-ai-btn">${SF.sparkles(13)} Summarize</button>
            <button class="cos-btn-primary btn-sm" id="notes-save-btn">Save</button>
            <button class="cos-btn-ghost text-danger" id="notes-del-btn" title="Delete">${SF.trash(14)}</button>
          </div>
        </div>
        <div class="px-3 pt-3 pb-1 border-bottom" style="border-color:var(--border-subtle) !important">
          <input type="text" id="notes-title-input" class="form-control cos-input fw-bold fs-5 border-0 p-1" style="background:transparent !important" placeholder="Note Title..." />
        </div>
        <div id="notes-editor" class="notes-editor-area" contenteditable="true"></div>
      </div>
    </div>
  `;

  const listEl = container.querySelector("#notes-list");
  const titleInput = container.querySelector("#notes-title-input");
  const editor = container.querySelector("#notes-editor");

  async function loadNotes() {
    try {
      const res = await apiRequest("/api/notes", { cacheStore: "notes", cacheKey: "all_notes" });
      notes = res.notes || [];
      osState.notesCache = notes;
      emit("notes:changed");
    } catch {
      notes = osState.notesCache || [];
    }
    if (launchArgs.createNew) {
      await createNote();
      return;
    }
    if (!activeId && notes.length > 0) activeId = notes[0].id;
    renderList();
    renderActive();
  }

  function renderList() {
    const filtered = notes.filter(
      (n) => !search || n.title.toLowerCase().includes(search) || n.content.toLowerCase().includes(search)
    );
    listEl.innerHTML =
      filtered.length === 0
        ? `<div class="small text-secondary p-2">No notes found.</div>`
        : filtered
            .map(
              (n) => `
          <button class="app-nav-btn flex-column align-items-start gap-0 ${n.id === activeId ? "active" : ""}" data-nid="${n.id}">
            <div class="fw-semibold text-truncate w-100 d-flex align-items-center gap-1">${n.pinned ? SF.pin(12) : ""}<span>${n.title}</span></div>
            <div style="font-size:0.68rem;opacity:0.7">${n.updated_at ? new Date(n.updated_at).toLocaleDateString() : ""}</div>
          </button>`
            )
            .join("");

    listEl.querySelectorAll("[data-nid]").forEach((b) => {
      b.onclick = () => {
        activeId = b.dataset.nid;
        renderList();
        renderActive();
      };
    });
  }

  function renderActive() {
    const n = notes.find((x) => x.id === activeId);
    if (!n) {
      titleInput.value = "";
      editor.innerHTML = "";
      return;
    }
    titleInput.value = n.title || "";
    editor.innerHTML = n.content || "";
  }

  async function createNote() {
    const res = await apiRequest("/api/notes", {
      method: "POST",
      body: JSON.stringify({ title: "New Note", content: "<p>Start writing...</p>" }),
    });
    if (res.note) {
      notes.unshift(res.note);
      activeId = res.note.id;
      osState.notesCache = notes;
      renderList();
      renderActive();
    }
  }

  async function saveCurrent() {
    const n = notes.find((x) => x.id === activeId);
    if (!n) return;
    const payload = { title: titleInput.value.trim() || "Untitled Note", content: editor.innerHTML };
    const res = await apiRequest(`/api/notes/${n.id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      queueOffline: true,
    });
    if (res.note) Object.assign(n, res.note);
    else Object.assign(n, payload);
    renderList();
    pushNotification({ title: "Note Saved", body: n.title, app: "Notes", silent: true });
  }

  container.querySelectorAll("[data-cmd]").forEach((btn) => {
    btn.onclick = () => {
      document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
      editor.focus();
    };
  });

  container.querySelector("#notes-new-btn").onclick = createNote;
  container.querySelector("#notes-save-btn").onclick = saveCurrent;
  container.querySelector("#notes-pin-btn").onclick = async () => {
    const n = notes.find((x) => x.id === activeId);
    if (!n) return;
    const res = await apiRequest(`/api/notes/${n.id}`, {
      method: "PUT",
      body: JSON.stringify({ pinned: !n.pinned }),
    });
    if (res.note) Object.assign(n, res.note);
    loadNotes();
  };
  container.querySelector("#notes-del-btn").onclick = async () => {
    const n = notes.find((x) => x.id === activeId);
    if (!n) return;
    await apiRequest(`/api/notes/${n.id}`, { method: "DELETE" });
    notes = notes.filter((x) => x.id !== n.id);
    activeId = notes[0]?.id || null;
    renderList();
    renderActive();
  };
  container.querySelector("#notes-ai-btn").onclick = () => {
    const plain = editor.innerText.trim();
    if (plain) launchApp("ai-assistant", { prompt: `summarize: ${plain}` });
  };
  container.querySelector("#notes-search").oninput = (e) => {
    search = e.target.value.toLowerCase().trim();
    renderList();
  };

  winObj.onLaunchArgs = (args) => {
    if (args.noteId) {
      activeId = args.noteId;
      renderList();
      renderActive();
    }
  };

  loadNotes();
}

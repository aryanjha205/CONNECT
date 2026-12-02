/**
 * CONNECT OS — macOS Voice Memos (Live Microphone Recording + Save to Finder Music)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";

export function mountVoiceMemos(container) {
  let recording = false;
  let mediaRec = null;
  let chunks = [];
  let memos = [];
  let seconds = 0;
  let timer = null;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">Voice Memos</span>
        <span class="small text-secondary" id="vm-timer">00:00</span>
      </div>
      <div class="p-4 text-center border-bottom" style="border-color:var(--border-subtle) !important">
        <button id="vm-rec-btn" class="rounded-circle border-0 text-white fw-bold shadow" style="width:68px;height:68px;background:#ef4444;font-size:0.85rem">REC</button>
        <div class="small text-secondary mt-2" id="vm-status">Click REC to record a voice memo</div>
      </div>
      <div class="app-body-scroll" id="vm-list"></div>
    </div>
  `;

  const recBtn = container.querySelector("#vm-rec-btn");
  const statusEl = container.querySelector("#vm-status");
  const timerEl = container.querySelector("#vm-timer");
  const listEl = container.querySelector("#vm-list");

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  function renderMemos() {
    if (memos.length === 0) {
      listEl.innerHTML = `<div class="text-center text-secondary small py-4">No recordings yet.</div>`;
      return;
    }
    listEl.innerHTML = memos
      .map(
        (m, idx) => `
      <div class="settings-group mb-2">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <div>
            <div class="fw-bold small">${m.name}</div>
            <div class="small text-secondary">${m.duration} &bull; ${m.time}</div>
          </div>
          <button class="cos-btn-primary btn-sm" data-vm-save="${idx}">Save to Music</button>
        </div>
        <audio controls class="w-100" src="${m.url}"></audio>
      </div>`
      )
      .join("");

    listEl.querySelectorAll("[data-vm-save]").forEach((btn) => {
      btn.onclick = async () => {
        const m = memos[Number(btn.dataset.vmSave)];
        if (!m) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = String(reader.result).split(",")[1];
          const musicFolder = osState.filesCache.find((f) => f.system_key === "music");
          const res = await apiRequest("/api/files/file", {
            method: "POST",
            body: JSON.stringify({
              name: m.name,
              parent_id: musicFolder ? musicFolder.id : "root",
              content: base64,
              is_base64: true,
              mime_type: "audio/webm",
            }),
          });
          osState.filesCache.push(res.file);
          emit("files:changed");
          pushNotification({ title: "Voice Memo Saved", body: `Saved ${m.name} to Finder -> Music.`, app: "Voice Memos" });
        };
        reader.readAsDataURL(m.blob);
      };
    });
  }

  recBtn.onclick = async () => {
    if (recording && mediaRec) {
      mediaRec.stop();
      recording = false;
      clearInterval(timer);
      recBtn.textContent = "REC";
      recBtn.style.background = "#ef4444";
      statusEl.textContent = "Recording stopped.";
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      statusEl.textContent = "Microphone API is unavailable in this browser.";
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      mediaRec = new MediaRecorder(stream);
      mediaRec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mediaRec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        memos.unshift({
          name: `Voice_Memo_${memos.length + 1}.webm`,
          duration: fmt(seconds),
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          blob,
          url,
        });
        renderMemos();
      };
      mediaRec.start();
      recording = true;
      seconds = 0;
      timerEl.textContent = "00:00";
      timer = setInterval(() => {
        seconds++;
        timerEl.textContent = fmt(seconds);
      }, 1000);
      recBtn.textContent = "STOP";
      recBtn.style.background = "#334155";
      statusEl.textContent = "Recording from microphone...";
    } catch (err) {
      statusEl.textContent = `Microphone permission denied or unavailable: ${err.message}`;
    }
  };

  renderMemos();
  return () => {
    clearInterval(timer);
    if (recording && mediaRec) mediaRec.stop();
  };
}

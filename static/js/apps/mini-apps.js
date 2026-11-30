/**
 * CONNECT OS — Functional Installable Mini-Apps (Kanban, Sketch Pad, Pomodoro, Weather, JSON Studio)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { audioFX } from "../audio-fx.js";

export function mountMiniApp(appId, container) {
  if (appId === "kanban-board") return mountKanban(container);
  if (appId === "sketch-pad") return mountSketch(container);
  if (appId === "pomodoro-focus") return mountPomodoro(container);
  if (appId === "weather-pro") return mountWeather(container);
  if (appId === "json-studio") return mountJsonStudio(container);
}

function mountKanban(container) {
  const KEY = "connect_os_kanban_v1";
  let tasks = JSON.parse(localStorage.getItem(KEY) || "null") || [
    { id: 1, title: "Design CONNECT OS Dock", col: "done" },
    { id: 2, title: "Explore Terminal Commands", col: "doing" },
    { id: 3, title: "Upload Docs to File Manager", col: "todo" },
  ];
  const save = () => localStorage.setItem(KEY, JSON.stringify(tasks));

  function render() {
    const cols = [
      ["todo", "To Do"],
      ["doing", "In Progress"],
      ["done", "Done"],
    ];
    container.innerHTML = `
      <div class="app-shell p-3">
        <form id="kb-add" class="d-flex gap-2 mb-3">
          <input type="text" id="kb-input" class="form-control cos-input" placeholder="New task title..." required />
          <button class="cos-btn-primary">Add Task</button>
        </form>
        <div class="row g-3 flex-1 min-h-0">
          ${cols
            .map(
              ([cid, label]) => `
            <div class="col-4 d-flex flex-column">
              <div class="settings-group flex-1 mb-0">
                <div class="fw-bold small mb-2">${label}</div>
                <div class="d-flex flex-column gap-2">
                  ${tasks
                    .filter((t) => t.col === cid)
                    .map(
                      (t) => `
                    <div class="p-2 rounded" style="background:var(--surface-hover)">
                      <div class="small fw-semibold mb-1">${t.title}</div>
                      <div class="d-flex gap-1">
                        ${cid !== "todo" ? `<button class="cos-btn-ghost py-0 px-1" data-mv="${t.id}:todo">&larr;</button>` : ""}
                        ${cid !== "done" ? `<button class="cos-btn-ghost py-0 px-1" data-mv="${t.id}:${cid === "todo" ? "doing" : "done"}">&rarr;</button>` : ""}
                        <button class="cos-btn-ghost py-0 px-1 text-danger ms-auto" data-del="${t.id}">&times;</button>
                      </div>
                    </div>`
                    )
                    .join("")}
                </div>
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
    container.querySelector("#kb-add").onsubmit = (e) => {
      e.preventDefault();
      const val = container.querySelector("#kb-input").value.trim();
      if (!val) return;
      tasks.push({ id: Date.now(), title: val, col: "todo" });
      save();
      render();
    };
    container.querySelectorAll("[data-mv]").forEach((b) => {
      b.onclick = () => {
        const [id, col] = b.dataset.mv.split(":");
        const t = tasks.find((x) => x.id === Number(id));
        if (t) t.col = col;
        save();
        render();
      };
    });
    container.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => {
        tasks = tasks.filter((x) => x.id !== Number(b.dataset.del));
        save();
        render();
      };
    });
  }
  render();
}

function mountSketch(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <div class="d-flex align-items-center gap-2">
          <input type="color" id="sk-color" value="#38bdf8" />
          <input type="range" id="sk-size" min="2" max="24" value="5" style="width:90px" />
          <button class="cos-btn-ghost" id="sk-clear">Clear</button>
        </div>
        <button class="cos-btn-primary btn-sm" id="sk-save-cloud">Save to Pictures</button>
      </div>
      <div class="flex-1 bg-white position-relative" style="flex:1">
        <canvas id="sk-canvas" width="760" height="440" class="w-100 h-100" style="cursor:crosshair"></canvas>
      </div>
    </div>
  `;
  const canvas = container.querySelector("#sk-canvas");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let drawing = false;
  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  };
  canvas.onmousedown = (e) => {
    drawing = true;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };
  canvas.onmousemove = (e) => {
    if (!drawing) return;
    const p = pos(e);
    ctx.strokeStyle = container.querySelector("#sk-color").value;
    ctx.lineWidth = Number(container.querySelector("#sk-size").value);
    ctx.lineCap = "round";
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  window.addEventListener("mouseup", () => (drawing = false));
  container.querySelector("#sk-clear").onclick = () => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };
  container.querySelector("#sk-save-cloud").onclick = async () => {
    const dataUrl = canvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1];
    const pics = osState.filesCache.find((f) => f.system_key === "pictures");
    const res = await apiRequest("/api/files/file", {
      method: "POST",
      body: JSON.stringify({
        name: `Sketch_${Date.now()}.png`,
        parent_id: pics ? pics.id : "root",
        content: base64,
        is_base64: true,
        mime_type: "image/png",
      }),
    });
    osState.filesCache.push(res.file);
    emit("files:changed");
    pushNotification({ title: "Sketch Saved", body: `Saved ${res.file.name} to Pictures.`, app: "Connect Sketch" });
  };
}

function mountPomodoro(container) {
  let secs = 25 * 60;
  let running = false;
  let sessions = 0;

  function render() {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    container.innerHTML = `
      <div class="p-4 text-center h-100 d-flex flex-column justify-content-center align-items-center">
        <div class="small text-uppercase text-secondary fw-bold mb-1">Focus Sprint &bull; Completed: ${sessions}</div>
        <div class="display-2 fw-bold my-2" style="font-variant-numeric:tabular-nums">${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}</div>
        <div class="d-flex gap-2 my-3">
          <button class="cos-btn-primary px-4" id="pm-toggle">${running ? "Pause" : "Start Focus"}</button>
          <button class="cos-btn-ghost" id="pm-break">5m Break</button>
          <button class="cos-btn-ghost" id="pm-reset">Reset 25m</button>
        </div>
      </div>
    `;
    container.querySelector("#pm-toggle").onclick = () => { running = !running; render(); };
    container.querySelector("#pm-break").onclick = () => { running = false; secs = 5 * 60; render(); };
    container.querySelector("#pm-reset").onclick = () => { running = false; secs = 25 * 60; render(); };
  }

  const iv = setInterval(() => {
    if (running && secs > 0) {
      secs--;
      if (secs === 0) {
        running = false;
        sessions++;
        audioFX.playAlarm();
        pushNotification({ title: "Focus Sprint Complete", body: "Great work! Time for a short break.", app: "Focus Timer" });
      }
      render();
    }
  }, 1000);
  render();
  return () => clearInterval(iv);
}

function mountWeather(container) {
  container.innerHTML = `
    <div class="p-4">
      <form id="wx-form" class="d-flex gap-2 mb-3">
        <input type="text" id="wx-city" class="form-control cos-input" value="New Delhi" placeholder="Enter city..." />
        <button class="cos-btn-primary">Lookup</button>
      </form>
      <div id="wx-result" class="settings-group">Loading weather...</div>
    </div>
  `;
  const resEl = container.querySelector("#wx-result");

  async function lookup(city) {
    resEl.innerHTML = `<div class="small text-secondary">Fetching live forecast for ${city}...</div>`;
    try {
      const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`).then((r) => r.json());
      const loc = geo.results?.[0];
      if (!loc) throw new Error("City not found.");
      const wx = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`).then((r) => r.json());
      const cur = wx.current;
      resEl.innerHTML = `
        <h4 class="fw-bold mb-1">${loc.name}, ${loc.country || ""}</h4>
        <div class="display-5 fw-bold my-2">${cur.temperature_2m}°C</div>
        <div class="small text-secondary">Humidity: ${cur.relative_humidity_2m}% &bull; Wind: ${cur.wind_speed_10m} km/h</div>
      `;
    } catch (err) {
      resEl.innerHTML = `<div class="small text-warning">Offline or unavailable (${err.message}).</div>`;
    }
  }
  container.querySelector("#wx-form").onsubmit = (e) => {
    e.preventDefault();
    lookup(container.querySelector("#wx-city").value.trim());
  };
  lookup("New Delhi");
}

function mountJsonStudio(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">JSON Studio</span>
        <div class="d-flex gap-2">
          <button class="cos-btn-primary btn-sm" id="js-format">Format (2 spaces)</button>
          <button class="cos-btn-ghost" id="js-minify">Minify</button>
        </div>
      </div>
      <textarea id="js-area" class="code-textarea flex-1" spellcheck="false">{"os":"CONNECT OS","version":"2.4.0","features":["Window Snap","MongoDB Atlas","Offline PWA"]}</textarea>
      <div id="js-status" class="px-3 py-1 small text-success border-top" style="border-color:var(--border-subtle) !important">Valid JSON</div>
    </div>
  `;
  const area = container.querySelector("#js-area");
  const status = container.querySelector("#js-status");
  const run = (indent) => {
    try {
      const parsed = JSON.parse(area.value);
      area.value = JSON.stringify(parsed, null, indent);
      status.className = "px-3 py-1 small text-success border-top";
      status.textContent = "Valid JSON";
    } catch (err) {
      status.className = "px-3 py-1 small text-danger border-top";
      status.textContent = `Invalid JSON: ${err.message}`;
    }
  };
  container.querySelector("#js-format").onclick = () => run(2);
  container.querySelector("#js-minify").onclick = () => run(0);
}

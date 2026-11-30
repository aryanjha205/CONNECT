/**
 * CONNECT OS — Task Manager (Activity Monitor: Processes, Live CPU/Memory Graphs, Force Quit)
 */
import { osState, on } from "../state.js";
import { closeWindow, focusWindow, restoreWindow } from "../window-manager.js";

export function mountTaskManager(container) {
  const cpuHistory = Array(30).fill(18);
  const memHistory = Array(30).fill(32);

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">Activity Monitor &mdash; System Processes</span>
        <span class="small text-secondary" id="tm-summary"></span>
      </div>
      <div class="app-body-scroll">
        <div class="row g-3 mb-3">
          <div class="col-12 col-md-6">
            <div class="settings-group mb-0">
              <div class="d-flex justify-content-between small fw-bold mb-2">
                <span>CPU Load</span>
                <span id="tm-cpu-pct" style="color:var(--accent)">18%</span>
              </div>
              <canvas id="tm-cpu-canvas" width="320" height="72" class="w-100 rounded" style="background:rgba(0,0,0,0.22)"></canvas>
            </div>
          </div>
          <div class="col-12 col-md-6">
            <div class="settings-group mb-0">
              <div class="d-flex justify-content-between small fw-bold mb-2">
                <span>Memory Footprint</span>
                <span id="tm-mem-pct" class="text-info">32%</span>
              </div>
              <canvas id="tm-mem-canvas" width="320" height="72" class="w-100 rounded" style="background:rgba(0,0,0,0.22)"></canvas>
            </div>
          </div>
        </div>
        <div class="settings-group mb-0">
          <table class="table table-sm table-borderless align-middle small mb-0" style="color:var(--text-primary)">
            <thead>
              <tr class="text-secondary"><th>PID</th><th>Process</th><th>Space</th><th>CPU</th><th>Memory</th><th>Actions</th></tr>
            </thead>
            <tbody id="tm-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const tbody = container.querySelector("#tm-tbody");
  const summaryEl = container.querySelector("#tm-summary");
  const cpuCanvas = container.querySelector("#tm-cpu-canvas");
  const memCanvas = container.querySelector("#tm-mem-canvas");

  function drawSparkline(canvas, data, stroke) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    data.forEach((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - (v / 100) * (h - 10) - 5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  function renderTable() {
    const wins = osState.windows;
    summaryEl.textContent = `${wins.length} Active Window Process${wins.length === 1 ? "" : "es"}`;
    tbody.innerHTML = wins
      .map((w) => {
        const cpu = (1.4 + ((w.pid % 9) * 0.7)).toFixed(1);
        const mem = Math.round(28 + (w.pid % 45));
        return `
        <tr>
          <td class="text-secondary">${w.pid}</td>
          <td class="fw-semibold">${w.title} ${w.minimized ? '<span class="badge bg-secondary">Minimized</span>' : ""}</td>
          <td>Space ${w.space}</td>
          <td>${cpu}%</td>
          <td>${mem} MB</td>
          <td>
            <button class="cos-btn-ghost py-0 px-2" data-tm-focus="${w.id}">Focus</button>
            <button class="cos-btn-ghost py-0 px-2 text-danger" data-tm-kill="${w.id}">Force Quit</button>
          </td>
        </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-tm-focus]").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.tmFocus;
        const win = osState.windows.find((x) => x.id === id);
        if (win?.minimized) restoreWindow(id);
        else focusWindow(id);
      };
    });
    tbody.querySelectorAll("[data-tm-kill]").forEach((b) => {
      b.onclick = () => closeWindow(b.dataset.tmKill);
    });
  }

  const unsub = on("windows:changed", renderTable);
  const timer = setInterval(() => {
    const loadBase = Math.min(88, 10 + osState.windows.length * 6 + Math.random() * 10);
    cpuHistory.push(loadBase);
    cpuHistory.shift();

    let memVal = Math.min(90, 22 + osState.windows.length * 5 + Math.random() * 4);
    if (performance.memory && performance.memory.jsHeapSizeLimit) {
      memVal = Math.round((performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit) * 100) + 18;
    }
    memHistory.push(Math.min(95, memVal));
    memHistory.shift();

    container.querySelector("#tm-cpu-pct").textContent = `${Math.round(loadBase)}%`;
    container.querySelector("#tm-mem-pct").textContent = `${Math.round(memHistory[memHistory.length - 1])}%`;
    drawSparkline(cpuCanvas, cpuHistory, "#0A84FF");
    drawSparkline(memCanvas, memHistory, "#34D399");
  }, 1000);

  renderTable();
  return () => {
    unsub();
    clearInterval(timer);
  };
}

/**
 * CONNECT OS — Clock (World Clock, MongoDB Alarms, Precision Stopwatch, Countdown Timer)
 */
import { apiRequest } from "../api.js";
import { osState, pushNotification } from "../state.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

const CITIES = [
  { name: "Local Time", tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
  { name: "New York", tz: "America/New_York" },
  { name: "London", tz: "Europe/London" },
  { name: "Tokyo", tz: "Asia/Tokyo" },
  { name: "Dubai", tz: "Asia/Dubai" },
  { name: "Sydney", tz: "Australia/Sydney" },
];

export function mountClock(container) {
  let tab = "world";
  let swRunning = false;
  let swStart = 0;
  let swElapsed = 0;
  let swLaps = [];
  let timerRemaining = 300;
  let timerRunning = false;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar justify-content-center">
        <div class="mac-segmented">
          <button class="mac-seg-btn active" data-ctab="world">${SF.globe(13)} World Clock</button>
          <button class="mac-seg-btn" data-ctab="alarms">${SF.alarm(13)} Alarms</button>
          <button class="mac-seg-btn" data-ctab="stopwatch">${SF.stopwatch(13)} Stopwatch</button>
          <button class="mac-seg-btn" data-ctab="timer">${SF.timer(13)} Timer</button>
        </div>
      </div>
      <div class="app-body-scroll" id="clk-body"></div>
    </div>
  `;

  const body = container.querySelector("#clk-body");

  async function loadAlarms() {
    try {
      const res = await apiRequest("/api/alarms");
      osState.alarmsCache = res.alarms || [];
    } catch {}
  }

  function render() {
    if (tab === "world") {
      const now = new Date();
      body.innerHTML = `<div class="row g-3">${CITIES.map((c) => {
        const timeStr = now.toLocaleTimeString([], { timeZone: c.tz, hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const dateStr = now.toLocaleDateString([], { timeZone: c.tz, weekday: "short", month: "short", day: "numeric" });
        return `
          <div class="col-12 col-md-6">
            <div class="settings-group mb-0 d-flex justify-content-between align-items-center">
              <div>
                <div class="fw-bold">${c.name}</div>
                <div class="small text-secondary">${c.tz} &bull; ${dateStr}</div>
              </div>
              <div class="fs-4 fw-bold" style="font-variant-numeric:tabular-nums">${timeStr}</div>
            </div>
          </div>`;
      }).join("")}</div>`;
    } else if (tab === "alarms") {
      body.innerHTML = `
        <form id="clk-alarm-form" class="d-flex gap-2 mb-3">
          <input type="time" id="clk-alarm-time" class="form-control cos-input" required style="max-width:150px" />
          <input type="text" id="clk-alarm-label" class="form-control cos-input" placeholder="Alarm label (e.g. Standup)" />
          <button type="submit" class="cos-btn-primary">Add Alarm</button>
        </form>
        <div class="d-flex flex-column gap-2">
          ${osState.alarmsCache.length === 0 ? `<div class="text-secondary small">No alarms set.</div>` : osState.alarmsCache.map((a) => `
            <div class="settings-group mb-0 d-flex justify-content-between align-items-center">
              <div>
                <div class="fs-4 fw-bold">${a.time}</div>
                <div class="small text-secondary">${a.label}</div>
              </div>
              <div class="d-flex align-items-center gap-2">
                <input type="checkbox" class="form-check-input" data-toggle-alarm="${a.id}" ${a.enabled ? "checked" : ""}>
                <button class="cos-btn-ghost text-danger" data-del-alarm="${a.id}">Delete</button>
              </div>
            </div>`).join("")}
        </div>
      `;
      body.querySelector("#clk-alarm-form").onsubmit = async (e) => {
        e.preventDefault();
        const time = body.querySelector("#clk-alarm-time").value;
        const label = body.querySelector("#clk-alarm-label").value.trim() || "Alarm";
        await apiRequest("/api/alarms", { method: "POST", body: JSON.stringify({ time, label, enabled: true }) });
        await loadAlarms();
        render();
      };
      body.querySelectorAll("[data-toggle-alarm]").forEach((chk) => {
        chk.onchange = async () => {
          await apiRequest(`/api/alarms/${chk.dataset.toggleAlarm}`, {
            method: "PUT",
            body: JSON.stringify({ enabled: chk.checked }),
          });
          await loadAlarms();
        };
      });
      body.querySelectorAll("[data-del-alarm]").forEach((btn) => {
        btn.onclick = async () => {
          await apiRequest(`/api/alarms/${btn.dataset.delAlarm}`, { method: "DELETE" });
          await loadAlarms();
          render();
        };
      });
    } else if (tab === "stopwatch") {
      const fmtSw = (ms) => {
        const m = Math.floor(ms / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        const cs = Math.floor((ms % 1000) / 10);
        return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
      };
      const curMs = swRunning ? swElapsed + (performance.now() - swStart) : swElapsed;
      body.innerHTML = `
        <div class="text-center py-4">
          <div id="sw-readout" class="display-4 fw-bold mb-3" style="font-variant-numeric:tabular-nums">${fmtSw(curMs)}</div>
          <div class="d-flex justify-content-center gap-2 mb-4">
            <button class="cos-btn-primary px-4" id="sw-start">${swRunning ? "Pause" : "Start"}</button>
            <button class="cos-btn-ghost px-3" id="sw-lap">Lap</button>
            <button class="cos-btn-ghost px-3" id="sw-reset">Reset</button>
          </div>
          <div class="text-start mx-auto" style="max-width:340px">
            ${swLaps.map((l, i) => `<div class="d-flex justify-content-between py-1 small border-bottom" style="border-color:var(--border-subtle) !important"><span>Lap ${swLaps.length - i}</span><span>${fmtSw(l)}</span></div>`).join("")}
          </div>
        </div>
      `;
      body.querySelector("#sw-start").onclick = () => {
        if (swRunning) {
          swElapsed += performance.now() - swStart;
          swRunning = false;
        } else {
          swStart = performance.now();
          swRunning = true;
        }
        render();
      };
      body.querySelector("#sw-lap").onclick = () => {
        if (swRunning) {
          swLaps.unshift(swElapsed + (performance.now() - swStart));
          render();
        }
      };
      body.querySelector("#sw-reset").onclick = () => {
        swRunning = false;
        swElapsed = 0;
        swLaps = [];
        render();
      };
    } else if (tab === "timer") {
      const m = Math.floor(timerRemaining / 60);
      const s = timerRemaining % 60;
      body.innerHTML = `
        <div class="text-center py-4">
          <div id="tmr-readout" class="display-4 fw-bold mb-3" style="font-variant-numeric:tabular-nums">${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}</div>
          <div class="d-flex justify-content-center gap-2 mb-3">
            <button class="cos-btn-ghost" data-preset="60">1 min</button>
            <button class="cos-btn-ghost" data-preset="300">5 min</button>
            <button class="cos-btn-ghost" data-preset="900">15 min</button>
            <button class="cos-btn-ghost" data-preset="1500">25 min</button>
          </div>
          <div class="d-flex justify-content-center gap-2">
            <button class="cos-btn-primary px-4" id="tmr-toggle">${timerRunning ? "Pause" : "Start Timer"}</button>
            <button class="cos-btn-ghost px-3" id="tmr-reset">Reset</button>
          </div>
        </div>
      `;
      body.querySelectorAll("[data-preset]").forEach((b) => {
        b.onclick = () => {
          timerRunning = false;
          timerRemaining = Number(b.dataset.preset);
          render();
        };
      });
      body.querySelector("#tmr-toggle").onclick = () => {
        timerRunning = !timerRunning;
        render();
      };
      body.querySelector("#tmr-reset").onclick = () => {
        timerRunning = false;
        timerRemaining = 300;
        render();
      };
    }
  }

  container.querySelectorAll("[data-ctab]").forEach((b) => {
    b.onclick = () => {
      container.querySelectorAll("[data-ctab]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      tab = b.dataset.ctab;
      render();
    };
  });

  const tick = setInterval(() => {
    if (tab === "world") {
      render();
    } else if (tab === "stopwatch" && swRunning) {
      const el = body.querySelector("#sw-readout");
      const ms = swElapsed + (performance.now() - swStart);
      if (el) {
        const m = Math.floor(ms / 60000);
        const s = Math.floor((ms % 60000) / 1000);
        const cs = Math.floor((ms % 1000) / 10);
        el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
      }
    }
  }, 100);

  const secTick = setInterval(() => {
    if (timerRunning && timerRemaining > 0) {
      timerRemaining--;
      if (timerRemaining === 0) {
        timerRunning = false;
        audioFX.playAlarm();
        pushNotification({ title: "Timer Finished", body: "Your countdown timer has completed.", app: "Clock" });
      }
      if (tab === "timer") render();
    }
  }, 1000);

  loadAlarms().then(render);
  return () => {
    clearInterval(tick);
    clearInterval(secTick);
  };
}

/**
 * CONNECT OS — Calendar (Month/Week/Day Views + MongoDB Atlas Event Persistence)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";

export function mountCalendar(container) {
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();
  let selectedDate = now.toISOString().slice(0, 10);
  let viewMode = "month"; // month | list

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar" style="width:240px">
        <div class="fw-bold small mb-2">Add Event</div>
        <form id="cal-event-form" class="d-flex flex-column gap-2 mb-3">
          <input type="text" id="cal-ev-title" class="form-control form-control-sm cos-input" placeholder="Event title" required />
          <input type="date" id="cal-ev-date" class="form-control form-control-sm cos-input" value="${selectedDate}" required />
          <input type="time" id="cal-ev-time" class="form-control form-control-sm cos-input" value="10:00" />
          <select id="cal-ev-color" class="form-select form-select-sm cos-input">
            <option value="#0A84FF">Blue</option>
            <option value="#10B981">Emerald</option>
            <option value="#F59E0B">Amber</option>
            <option value="#EC4899">Pink</option>
            <option value="#8B5CF6">Purple</option>
          </select>
          <button type="submit" class="cos-btn-primary btn-sm">+ Schedule Event</button>
        </form>
        <div class="app-sidebar-title">Events on Selected Day</div>
        <div id="cal-day-events" class="d-flex flex-column gap-2 small"></div>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="d-flex align-items-center gap-2">
            <button class="cos-btn-ghost" id="cal-prev">&larr;</button>
            <span class="fw-bold" id="cal-month-label"></span>
            <button class="cos-btn-ghost" id="cal-next">&rarr;</button>
            <button class="cos-btn-ghost" id="cal-today">Today</button>
          </div>
          <div class="d-flex gap-1">
            <button class="cos-btn-ghost active" id="cal-view-month">Month</button>
            <button class="cos-btn-ghost" id="cal-view-list">Agenda</button>
          </div>
        </div>
        <div class="app-body-scroll" id="cal-grid-wrap"></div>
      </div>
    </div>
  `;

  const monthLabel = container.querySelector("#cal-month-label");
  const gridWrap = container.querySelector("#cal-grid-wrap");
  const dayEventsEl = container.querySelector("#cal-day-events");
  const dateInput = container.querySelector("#cal-ev-date");

  async function loadEvents() {
    try {
      const res = await apiRequest("/api/calendar/events", { cacheStore: "events", cacheKey: "all_events" });
      osState.eventsCache = res.events || [];
      emit("events:changed");
    } catch {}
    render();
  }

  function render() {
    const firstDay = new Date(viewYear, viewMonth, 1);
    monthLabel.textContent = firstDay.toLocaleDateString([], { month: "long", year: "numeric" });
    dateInput.value = selectedDate;

    if (viewMode === "list") {
      gridWrap.innerHTML =
        osState.eventsCache.length === 0
          ? `<div class="text-secondary small p-3">No scheduled events.</div>`
          : osState.eventsCache
              .map(
                (ev) => `
            <div class="settings-group d-flex justify-content-between align-items-center mb-2">
              <div>
                <div class="fw-bold small"><span class="badge me-1" style="background:${ev.color}">&nbsp;</span>${ev.title}</div>
                <div class="small text-secondary">${ev.date} at ${ev.time}</div>
              </div>
              <button class="cos-btn-ghost text-danger" data-del-ev="${ev.id}">Delete</button>
            </div>`
              )
              .join("");
    } else {
      const startWeekday = firstDay.getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const todayStr = new Date().toISOString().slice(0, 10);
      const headers = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        .map((d) => `<div class="text-center small fw-bold text-secondary">${d}</div>`)
        .join("");

      let cells = "";
      for (let i = 0; i < startWeekday; i++) cells += `<div></div>`;
      for (let day = 1; day <= daysInMonth; day++) {
        const dStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const dayEvs = osState.eventsCache.filter((e) => e.date === dStr);
        const isToday = dStr === todayStr;
        const isSel = dStr === selectedDate;
        cells += `
          <div class="cal-day-cell ${isToday ? "today" : ""}" style="${isSel ? "outline:2px solid var(--accent)" : ""}" data-cdate="${dStr}">
            <div class="fw-bold">${day}</div>
            ${dayEvs.slice(0, 2).map((ev) => `<div class="cal-event-pill" style="background:${ev.color}">${ev.time} ${ev.title}</div>`).join("")}
            ${dayEvs.length > 2 ? `<div class="text-secondary" style="font-size:0.65rem">+${dayEvs.length - 2} more</div>` : ""}
          </div>
        `;
      }
      gridWrap.innerHTML = `<div class="cal-month-grid mb-2">${headers}</div><div class="cal-month-grid">${cells}</div>`;
      gridWrap.querySelectorAll("[data-cdate]").forEach((c) => {
        c.onclick = () => {
          selectedDate = c.dataset.cdate;
          render();
        };
      });
    }

    // Selected day sidebar
    const selEvents = osState.eventsCache.filter((e) => e.date === selectedDate);
    dayEventsEl.innerHTML =
      selEvents.length === 0
        ? `<div class="text-secondary">No events on ${selectedDate}</div>`
        : selEvents
            .map(
              (ev) => `
          <div class="p-2 rounded" style="background:var(--surface-hover)">
            <div class="d-flex justify-content-between align-items-center">
              <strong style="color:${ev.color}">${ev.time}</strong>
              <button class="cos-btn-ghost py-0 px-1 text-danger" data-del-ev="${ev.id}">&times;</button>
            </div>
            <div>${ev.title}</div>
          </div>`
            )
            .join("");

    container.querySelectorAll("[data-del-ev]").forEach((b) => {
      b.onclick = async () => {
        await apiRequest(`/api/calendar/events/${b.dataset.delEv}`, { method: "DELETE" });
        loadEvents();
      };
    });
  }

  container.querySelector("#cal-event-form").onsubmit = async (e) => {
    e.preventDefault();
    const title = container.querySelector("#cal-ev-title").value.trim();
    const date = container.querySelector("#cal-ev-date").value;
    const time = container.querySelector("#cal-ev-time").value;
    const color = container.querySelector("#cal-ev-color").value;
    if (!title || !date) return;
    await apiRequest("/api/calendar/events", {
      method: "POST",
      body: JSON.stringify({ title, date, time, color }),
    });
    container.querySelector("#cal-ev-title").value = "";
    selectedDate = date;
    pushNotification({ title: "Event Scheduled", body: `${title} on ${date} at ${time}`, app: "Calendar" });
    loadEvents();
  };

  container.querySelector("#cal-prev").onclick = () => {
    viewMonth--;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    render();
  };
  container.querySelector("#cal-next").onclick = () => {
    viewMonth++;
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    render();
  };
  container.querySelector("#cal-today").onclick = () => {
    const t = new Date();
    viewYear = t.getFullYear();
    viewMonth = t.getMonth();
    selectedDate = t.toISOString().slice(0, 10);
    render();
  };
  container.querySelector("#cal-view-month").onclick = (e) => {
    viewMode = "month";
    e.target.classList.add("active");
    container.querySelector("#cal-view-list").classList.remove("active");
    render();
  };
  container.querySelector("#cal-view-list").onclick = (e) => {
    viewMode = "list";
    e.target.classList.add("active");
    container.querySelector("#cal-view-month").classList.remove("active");
    render();
  };

  loadEvents();
}

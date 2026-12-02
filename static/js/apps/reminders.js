/**
 * macOS Reminders — Task Lists, Today, Flagged, Priority & Completed View
 */
import { apiRequest } from "../api.js";
import { SF } from "../sf-icons.js";
import { emit, pushNotification } from "../state.js";

export function mountReminders(container) {
  let reminders = [];
  let activeFilter = "all";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="sidebar-label">Smart Lists</div>
        <div class="d-grid gap-1 mb-3">
          <div class="sidebar-item active" data-rem-filter="all">${SF.layers(14)} All <span class="ms-auto small opacity-75" id="rem-c-all">0</span></div>
          <div class="sidebar-item" data-rem-filter="today">${SF.clock(14)} Today <span class="ms-auto small opacity-75" id="rem-c-today">0</span></div>
          <div class="sidebar-item" data-rem-filter="flagged">${SF.star(14)} Flagged <span class="ms-auto small opacity-75" id="rem-c-flagged">0</span></div>
          <div class="sidebar-item" data-rem-filter="completed">${SF.info(14)} Completed <span class="ms-auto small opacity-75" id="rem-c-done">0</span></div>
        </div>
        <div class="sidebar-label">Add Reminder</div>
        <form id="rem-add-form" class="d-grid gap-2">
          <input type="text" id="rem-title" class="form-control form-control-sm cos-input" placeholder="Reminder title..." required />
          <input type="date" id="rem-date" class="form-control form-control-sm cos-input" />
          <div class="d-flex gap-1">
            <select id="rem-prio" class="form-select form-select-sm cos-input">
              <option value="none">No Priority</option>
              <option value="low">Low (!)</option>
              <option value="medium">Medium (!!)</option>
              <option value="high">High (!!!)</option>
            </select>
            <input type="text" id="rem-list" class="form-control form-control-sm cos-input" value="Reminders" placeholder="List" />
          </div>
          <button type="submit" class="cos-btn-primary btn-sm">Add Reminder</button>
        </form>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <span class="fw-bold" id="rem-heading">All Reminders</span>
          <div class="ms-auto d-flex gap-2">
            <button class="cos-btn-ghost btn-sm" id="rem-clear-done">Clear Completed</button>
            <button class="cos-btn-ghost btn-sm" id="rem-refresh">${SF.refresh(13)}</button>
          </div>
        </div>
        <div class="app-body-scroll" id="rem-list-el"></div>
      </div>
    </div>
  `;

  const listEl = container.querySelector("#rem-list-el");
  const headingEl = container.querySelector("#rem-heading");

  function filteredItems() {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (activeFilter === "today") return reminders.filter((r) => !r.completed && r.due_date === todayIso);
    if (activeFilter === "flagged") return reminders.filter((r) => !r.completed && r.flagged);
    if (activeFilter === "completed") return reminders.filter((r) => r.completed);
    return reminders.filter((r) => !r.completed);
  }

  function updateCounts() {
    const todayIso = new Date().toISOString().slice(0, 10);
    container.querySelector("#rem-c-all").textContent = String(reminders.filter((r) => !r.completed).length);
    container.querySelector("#rem-c-today").textContent = String(reminders.filter((r) => !r.completed && r.due_date === todayIso).length);
    container.querySelector("#rem-c-flagged").textContent = String(reminders.filter((r) => !r.completed && r.flagged).length);
    container.querySelector("#rem-c-done").textContent = String(reminders.filter((r) => r.completed).length);
  }

  function render() {
    updateCounts();
    const titles = { all: "All Reminders", today: "Today", flagged: "Flagged", completed: "Completed" };
    headingEl.textContent = titles[activeFilter] || "Reminders";
    const rows = filteredItems();
    if (!rows.length) {
      listEl.innerHTML = `<div class="text-center text-secondary py-5 small">No reminders in ${headingEl.textContent}.</div>`;
      return;
    }
    const prioBadge = {
      high: `<span class="badge bg-danger bg-opacity-75">!!!</span>`,
      medium: `<span class="badge bg-warning text-dark">!!</span>`,
      low: `<span class="badge bg-info text-dark">!</span>`,
      none: "",
    };
    listEl.innerHTML = rows
      .map(
        (r) => `
      <div class="settings-group py-2 px-3 mb-2 d-flex align-items-center gap-2">
        <input type="checkbox" class="form-check-input m-0" data-rem-toggle="${r.id}" ${r.completed ? "checked" : ""} />
        <div class="flex-grow-1 min-w-0">
          <div class="small fw-semibold ${r.completed ? "text-decoration-line-through opacity-50" : ""}">
            ${prioBadge[r.priority] || ""} ${r.title.replace(/</g, "&lt;")}
          </div>
          <div class="text-secondary" style="font-size:0.72rem">
            ${r.list_name || "Reminders"}${r.due_date ? ` &bull; Due ${r.due_date}` : ""}
          </div>
        </div>
        <button class="cos-btn-ghost py-0 px-2 ${r.flagged ? "text-warning" : ""}" title="Toggle Flag" data-rem-flag="${r.id}">${SF.star(13)}</button>
        <button class="cos-btn-ghost py-0 px-2 text-danger" title="Delete" data-rem-del="${r.id}">${SF.trash(13)}</button>
      </div>`
      )
      .join("");

    listEl.querySelectorAll("[data-rem-toggle]").forEach((cb) => {
      cb.onchange = async () => {
        const id = cb.dataset.remToggle;
        await apiRequest(`/api/reminders/${id}`, {
          method: "PUT",
          body: JSON.stringify({ completed: cb.checked }),
        });
        await load();
      };
    });
    listEl.querySelectorAll("[data-rem-flag]").forEach((btn) => {
      btn.onclick = async () => {
        const item = reminders.find((x) => x.id === btn.dataset.remFlag);
        if (!item) return;
        await apiRequest(`/api/reminders/${item.id}`, {
          method: "PUT",
          body: JSON.stringify({ flagged: !item.flagged }),
        });
        await load();
      };
    });
    listEl.querySelectorAll("[data-rem-del]").forEach((btn) => {
      btn.onclick = async () => {
        await apiRequest(`/api/reminders/${btn.dataset.remDel}`, { method: "DELETE" });
        await load();
      };
    });
  }

  async function load() {
    try {
      const res = await apiRequest("/api/reminders");
      reminders = res.reminders || [];
    } catch {
      reminders = [];
    }
    render();
    emit("reminders:changed");
  }

  container.querySelectorAll("[data-rem-filter]").forEach((el) => {
    el.onclick = () => {
      activeFilter = el.dataset.remFilter;
      container.querySelectorAll("[data-rem-filter]").forEach((x) => x.classList.toggle("active", x === el));
      render();
    };
  });

  container.querySelector("#rem-add-form").onsubmit = async (e) => {
    e.preventDefault();
    const title = container.querySelector("#rem-title").value.trim();
    if (!title) return;
    await apiRequest("/api/reminders", {
      method: "POST",
      body: JSON.stringify({
        title,
        due_date: container.querySelector("#rem-date").value || "",
        priority: container.querySelector("#rem-prio").value,
        list_name: container.querySelector("#rem-list").value.trim() || "Reminders",
        flagged: activeFilter === "flagged",
      }),
    });
    e.target.reset();
    container.querySelector("#rem-list").value = "Reminders";
    pushNotification({ title: "Reminder Added", body: title, app: "Reminders" });
    await load();
  };

  container.querySelector("#rem-clear-done").onclick = async () => {
    const done = reminders.filter((r) => r.completed);
    for (const r of done) {
      await apiRequest(`/api/reminders/${r.id}`, { method: "DELETE" }).catch(() => {});
    }
    await load();
  };

  container.querySelector("#rem-refresh").onclick = load;
  load();
}

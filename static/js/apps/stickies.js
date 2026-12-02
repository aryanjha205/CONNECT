/**
 * CONNECT OS — macOS Stickies (Colorful Sticky Notes Board)
 */
const STORAGE_KEY = "connect_os_stickies_v1";
const COLORS = [
  { name: "Yellow", bg: "#fef08a", fg: "#422006" },
  { name: "Blue", bg: "#bae6fd", fg: "#0c4a6e" },
  { name: "Pink", bg: "#fbcfe8", fg: "#500724" },
  { name: "Green", bg: "#bbf7d0", fg: "#052e16" },
  { name: "Purple", bg: "#ddd6fe", fg: "#2e1065" },
];

export function mountStickies(container) {
  let stickies = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || [
    { id: 1, color: 0, text: "Welcome to Stickies!\nJot down quick ideas or reminders." },
    { id: 2, color: 1, text: "Keyboard Tips:\n• Alt+Space: Spotlight\n• Alt+Tab: App Switcher\n• Space in Finder: Quick Look" },
  ];

  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(stickies));

  function render() {
    container.innerHTML = `
      <div class="app-shell">
        <div class="app-toolbar">
          <span class="fw-bold small">Stickies</span>
          <button class="cos-btn-primary btn-sm" id="stk-add">+ New Sticky</button>
        </div>
        <div class="app-body-scroll">
          <div class="row g-3">
            ${stickies
              .map((s) => {
                const c = COLORS[s.color % COLORS.length];
                return `
                <div class="col-12 col-sm-6">
                  <div class="rounded-3 p-2 shadow-sm d-flex flex-column" style="background:${c.bg};color:${c.fg};min-height:170px">
                    <div class="d-flex justify-content-between align-items-center mb-1 px-1">
                      <div class="d-flex gap-1">
                        ${COLORS.map((col, idx) => `<button type="button" class="border rounded-circle p-0" style="width:12px;height:12px;background:${col.bg};border-color:rgba(0,0,0,0.25) !important" data-stk-col="${s.id}:${idx}"></button>`).join("")}
                      </div>
                      <button type="button" class="border-0 bg-transparent fw-bold" style="color:${c.fg}" data-stk-del="${s.id}">&times;</button>
                    </div>
                    <textarea class="w-100 border-0 bg-transparent p-1 flex-1" style="color:${c.fg};resize:none;outline:none;font-size:0.85rem;min-height:130px" data-stk-txt="${s.id}">${s.text}</textarea>
                  </div>
                </div>`;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;

    container.querySelector("#stk-add").onclick = () => {
      stickies.unshift({ id: Date.now(), color: stickies.length % COLORS.length, text: "" });
      save();
      render();
    };
    container.querySelectorAll("[data-stk-del]").forEach((b) => {
      b.onclick = () => {
        stickies = stickies.filter((x) => x.id !== Number(b.dataset.stkDel));
        save();
        render();
      };
    });
    container.querySelectorAll("[data-stk-col]").forEach((b) => {
      b.onclick = () => {
        const [id, col] = b.dataset.stkCol.split(":");
        const item = stickies.find((x) => x.id === Number(id));
        if (item) item.color = Number(col);
        save();
        render();
      };
    });
    container.querySelectorAll("[data-stk-txt]").forEach((ta) => {
      ta.oninput = () => {
        const item = stickies.find((x) => x.id === Number(ta.dataset.stkTxt));
        if (item) item.text = ta.value;
        save();
      };
    });
  }

  render();
}

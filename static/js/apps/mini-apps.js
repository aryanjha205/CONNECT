/**
 * CONNECT OS — Installable Store Applications (Powered by Free Public APIs & Cloud FS)
 */
import { apiRequest } from "../api.js";
import { osState, emit, pushNotification } from "../state.js";
import { audioFX } from "../audio-fx.js";
import { launchApp } from "./registry.js";
import { SF } from "../sf-icons.js";
import { mountSingleGame } from "./games-arcade.js";

export function mountMiniApp(appId, container) {
  if (["trivia-quest", "poke-memory", "word-guess", "game-2048", "neon-snake", "minesweeper"].includes(appId)) {
    return mountSingleGame(appId, container);
  }
  if (appId === "kanban-board") return mountKanban(container);
  if (appId === "sketch-pad") return mountSketch(container);
  if (appId === "pomodoro-focus") return mountPomodoro(container);
  if (appId === "weather-pro") return mountWeather(container);
  if (appId === "json-studio") return mountJsonStudio(container);
  if (appId === "connect-news") return mountConnectNews(container);
  if (appId === "dictionary-wiki") return mountDictionaryWiki(container);
  if (appId === "currency-fx") return mountCurrencyFX(container);
  if (appId === "github-explorer") return mountGitHubExplorer(container);
}

function mountWeather(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small d-flex align-items-center gap-2">${SF.sun(15)} Weather (Open-Meteo Free API)</span>
        <form id="wx-form" class="d-flex gap-2">
          <input type="text" id="wx-city" class="form-control form-control-sm cos-input" value="San Francisco" placeholder="Enter city..." />
          <button class="cos-btn-primary btn-sm">Lookup</button>
        </form>
      </div>
      <div id="wx-result" class="app-body-scroll">Loading live weather...</div>
    </div>
  `;
  const resEl = container.querySelector("#wx-result");

  async function lookup(city) {
    resEl.innerHTML = `<div class="small text-secondary">Fetching live forecast for ${city}...</div>`;
    try {
      const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`).then((r) => r.json());
      const loc = geo.results?.[0];
      if (!loc) throw new Error("City not found.");
      const wx = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`
      ).then((r) => r.json());
      const cur = wx.current;
      const daily = wx.daily || {};
      const days = (daily.time || []).slice(0, 5);
      resEl.innerHTML = `
        <div class="p-4 rounded-4 text-white mb-3" style="background:linear-gradient(135deg,#0284c7,#1e3a8a)">
          <div class="small opacity-75">${loc.name}, ${loc.country || ""}</div>
          <div class="display-4 fw-bold my-1">${cur.temperature_2m}°C</div>
          <div class="small opacity-85">Feels like ${cur.apparent_temperature}°C &bull; Humidity ${cur.relative_humidity_2m}% &bull; Wind ${cur.wind_speed_10m} km/h</div>
        </div>
        <div class="settings-group">
          <div class="fw-bold small mb-2">5-Day Forecast</div>
          ${days
            .map(
              (d, i) => `
            <div class="d-flex justify-content-between py-2 small border-bottom" style="border-color:var(--border-subtle) !important">
              <span>${new Date(d + "T00:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</span>
              <span><strong>${daily.temperature_2m_max[i]}°</strong> / <span class="text-secondary">${daily.temperature_2m_min[i]}°</span></span>
            </div>`
            )
            .join("")}
        </div>
      `;
    } catch (err) {
      resEl.innerHTML = `<div class="small text-warning">Offline or unavailable (${err.message}).</div>`;
    }
  }
  container.querySelector("#wx-form").onsubmit = (e) => {
    e.preventDefault();
    lookup(container.querySelector("#wx-city").value.trim());
  };
  lookup("San Francisco");
}

function mountConnectNews(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small d-flex align-items-center gap-2">${SF.news(15)} Connect News (Hacker News Live API)</span>
        <button class="cos-btn-ghost" id="hn-refresh">${SF.refresh(13)} Refresh</button>
      </div>
      <div id="hn-list" class="app-body-scroll">Loading top stories...</div>
    </div>
  `;
  const listEl = container.querySelector("#hn-list");

  async function loadStories() {
    listEl.innerHTML = `<div class="small text-secondary p-2">Fetching live top stories...</div>`;
    try {
      const ids = await fetch("https://hacker-news.firebaseio.com/v0/topstories.json").then((r) => r.json());
      const top = await Promise.all(
        ids.slice(0, 14).map((id) => fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json()))
      );
      listEl.innerHTML = top
        .filter(Boolean)
        .map(
          (st, idx) => `
        <div class="settings-group mb-2 d-flex justify-content-between align-items-center gap-3">
          <div class="min-w-0">
            <div class="fw-semibold small">${idx + 1}. ${st.title}</div>
            <div class="text-secondary" style="font-size:0.74rem">${st.score || 0} points by ${st.by} &bull; ${st.descendants || 0} comments</div>
          </div>
          ${st.url ? `<button class="cos-btn-ghost flex-shrink-0" data-hn-url="${st.url}">Read</button>` : ""}
        </div>`
        )
        .join("");
      listEl.querySelectorAll("[data-hn-url]").forEach((b) => {
        b.onclick = () => launchApp("web-browser", { url: b.dataset.hnUrl });
      });
    } catch (err) {
      listEl.innerHTML = `<div class="small text-warning">Unable to reach Hacker News API (${err.message}).</div>`;
    }
  }
  container.querySelector("#hn-refresh").onclick = loadStories;
  loadStories();
}

function mountDictionaryWiki(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small d-flex align-items-center gap-2">${SF.book(15)} Dictionary &amp; Wikipedia</span>
        <form id="dw-form" class="d-flex gap-2">
          <input type="text" id="dw-query" class="form-control form-control-sm cos-input" value="operating system" placeholder="Enter word or topic..." />
          <button class="cos-btn-primary btn-sm">Look Up</button>
        </form>
      </div>
      <div id="dw-body" class="app-body-scroll">Loading...</div>
    </div>
  `;
  const bodyEl = container.querySelector("#dw-body");

  async function lookup(term) {
    bodyEl.innerHTML = `<div class="small text-secondary">Searching Free Dictionary &amp; Wikipedia...</div>`;
    const [dictRes, wikiRes] = await Promise.allSettled([
      fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.split(" ")[0])}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(term)}`).then((r) => (r.ok ? r.json() : null)),
    ]);

    let html = "";
    if (wikiRes.status === "fulfilled" && wikiRes.value && wikiRes.value.extract) {
      const w = wikiRes.value;
      html += `
        <div class="settings-group">
          <div class="small text-uppercase text-secondary fw-bold mb-1">Wikipedia Summary</div>
          <h5 class="fw-bold mb-1">${w.title}</h5>
          <p class="small mb-2" style="line-height:1.6">${w.extract}</p>
          ${w.content_urls?.desktop?.page ? `<button class="cos-btn-ghost" id="dw-open-wiki">Open Full Article</button>` : ""}
        </div>`;
    }
    if (dictRes.status === "fulfilled" && Array.isArray(dictRes.value) && dictRes.value[0]) {
      const d = dictRes.value[0];
      html += `
        <div class="settings-group">
          <div class="small text-uppercase text-secondary fw-bold mb-1">Dictionary</div>
          <h5 class="fw-bold mb-1">${d.word} <span class="small text-secondary fw-normal">${d.phonetic || ""}</span></h5>
          ${(d.meanings || [])
            .slice(0, 3)
            .map(
              (m) => `
            <div class="mb-2">
              <span class="badge bg-primary bg-opacity-75 me-1">${m.partOfSpeech}</span>
              <span class="small">${m.definitions?.[0]?.definition || ""}</span>
            </div>`
            )
            .join("")}
        </div>`;
    }
    bodyEl.innerHTML = html || `<div class="small text-secondary">No entries found for "${term}".</div>`;
    bodyEl.querySelector("#dw-open-wiki")?.addEventListener("click", () => {
      launchApp("web-browser", { url: wikiRes.value.content_urls.desktop.page });
    });
  }
  container.querySelector("#dw-form").onsubmit = (e) => {
    e.preventDefault();
    lookup(container.querySelector("#dw-query").value.trim());
  };
  lookup("Macintosh");
}

function mountCurrencyFX(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small d-flex align-items-center gap-2">${SF.currency(15)} Stocks &amp; FX (Frankfurter + CoinGecko Free API)</span>
        <button class="cos-btn-ghost" id="fx-refresh">${SF.refresh(13)} Refresh</button>
      </div>
      <div class="app-body-scroll">
        <div class="settings-group">
          <div class="fw-bold small mb-2">Currency Converter (ECB Live Rates)</div>
          <div class="row g-2 align-items-center">
            <div class="col-4"><input type="number" id="fx-amt" class="form-control cos-input" value="100" /></div>
            <div class="col-3">
              <select id="fx-from" class="form-select cos-input"><option>USD</option><option>EUR</option><option>INR</option><option>GBP</option><option>JPY</option></select>
            </div>
            <div class="col-2 text-center small">to</div>
            <div class="col-3">
              <select id="fx-to" class="form-select cos-input"><option>INR</option><option>USD</option><option>EUR</option><option>GBP</option><option>JPY</option></select>
            </div>
          </div>
          <div id="fx-conv-out" class="mt-3 fs-5 fw-bold" style="color:var(--accent)">Loading...</div>
        </div>
        <div class="settings-group" id="fx-crypto">Loading live crypto prices...</div>
      </div>
    </div>
  `;

  async function convert() {
    const amt = Number(container.querySelector("#fx-amt").value) || 1;
    const from = container.querySelector("#fx-from").value;
    const to = container.querySelector("#fx-to").value;
    const out = container.querySelector("#fx-conv-out");
    if (from === to) {
      out.textContent = `${amt} ${from} = ${amt.toFixed(2)} ${to}`;
      return;
    }
    try {
      const data = await fetch(`https://api.frankfurter.app/latest?amount=${amt}&from=${from}&to=${to}`).then((r) => r.json());
      out.textContent = `${amt} ${from} = ${data.rates[to]} ${to}`;
    } catch {
      out.textContent = "FX API unavailable offline.";
    }
  }

  async function loadCrypto() {
    const el = container.querySelector("#fx-crypto");
    try {
      const data = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true").then((r) => r.json());
      el.innerHTML = `<div class="fw-bold small mb-2">Live Crypto Market</div>` + ["bitcoin", "ethereum", "solana"]
        .map((c) => {
          const item = data[c];
          const chg = (item.usd_24h_change || 0).toFixed(2);
          return `<div class="d-flex justify-content-between py-1 small border-bottom" style="border-color:var(--border-subtle) !important">
            <span class="text-capitalize fw-semibold">${c}</span>
            <span>$${item.usd.toLocaleString()} <span class="${chg >= 0 ? "text-success" : "text-danger"}">(${chg >= 0 ? "+" : ""}${chg}%)</span></span>
          </div>`;
        })
        .join("");
    } catch {
      el.innerHTML = `<div class="small text-secondary">Crypto prices unavailable offline.</div>`;
    }
  }

  ["#fx-amt", "#fx-from", "#fx-to"].forEach((s) => (container.querySelector(s).onchange = convert));
  container.querySelector("#fx-refresh").onclick = () => { convert(); loadCrypto(); };
  convert();
  loadCrypto();
}

function mountGitHubExplorer(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small d-flex align-items-center gap-2">${SF.code(15)} GitHub Explorer (Public REST API)</span>
        <form id="gh-form" class="d-flex gap-2">
          <input type="text" id="gh-q" class="form-control form-control-sm cos-input" value="flask" placeholder="Search repositories..." />
          <button class="cos-btn-primary btn-sm">Search</button>
        </form>
      </div>
      <div id="gh-results" class="app-body-scroll">Loading repositories...</div>
    </div>
  `;
  const resEl = container.querySelector("#gh-results");

  async function searchRepos(q) {
    resEl.innerHTML = `<div class="small text-secondary">Querying GitHub API...</div>`;
    try {
      const data = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&per_page=10`).then((r) => r.json());
      resEl.innerHTML = (data.items || [])
        .map(
          (r) => `
        <div class="settings-group mb-2 d-flex justify-content-between align-items-center gap-3">
          <div class="min-w-0">
            <div class="fw-bold small">${r.full_name}</div>
            <div class="small text-secondary text-truncate">${r.description || "No description"}</div>
            <div class="text-secondary" style="font-size:0.72rem">${r.language || "Code"} &bull; ${r.stargazers_count.toLocaleString()} stars</div>
          </div>
          <button class="cos-btn-ghost flex-shrink-0" data-gh-url="${r.html_url}">Open</button>
        </div>`
        )
        .join("");
      resEl.querySelectorAll("[data-gh-url]").forEach((b) => {
        b.onclick = () => launchApp("web-browser", { url: b.dataset.ghUrl });
      });
    } catch (err) {
      resEl.innerHTML = `<div class="small text-warning">GitHub API unavailable (${err.message}).</div>`;
    }
  }
  container.querySelector("#gh-form").onsubmit = (e) => {
    e.preventDefault();
    searchRepos(container.querySelector("#gh-q").value.trim());
  };
  searchRepos("flask");
}

function mountKanban(container) {
  const KEY = "connect_os_kanban_v1";
  let tasks = JSON.parse(localStorage.getItem(KEY) || "null") || [
    { id: 1, title: "Design CONNECT OS Dock", col: "done" },
    { id: 2, title: "Explore Terminal Commands", col: "doing" },
    { id: 3, title: "Upload Docs to Finder", col: "todo" },
  ];
  const save = () => localStorage.setItem(KEY, JSON.stringify(tasks));

  function render() {
    const cols = [["todo", "To Do"], ["doing", "In Progress"], ["done", "Done"]];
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

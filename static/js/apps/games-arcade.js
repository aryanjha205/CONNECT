/**
 * CONNECT OS — Connect Arcade (Free-API Playable Games + FreeToGame Live Catalog)
 */
import { apiRequest } from "../api.js";
import { launchApp } from "./registry.js";
import { SF } from "../sf-icons.js";

export function mountGamesArcade(container, _winObj, launchArgs = {}) {
  let activeGame = launchArgs.gameId || "catalog";

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">Free API Games</div>
        <button class="app-nav-btn ${activeGame === "catalog" ? "active" : ""}" data-game="catalog">${SF.globe(15)} <span>FreeToGame API</span></button>
        <button class="app-nav-btn ${activeGame === "trivia-quest" ? "active" : ""}" data-game="trivia-quest">${SF.sparkles(15)} <span>Trivia Quest</span></button>
        <button class="app-nav-btn ${activeGame === "poke-memory" ? "active" : ""}" data-game="poke-memory">${SF.grid(15)} <span>PokeMatch</span></button>
        <button class="app-nav-btn ${activeGame === "word-guess" ? "active" : ""}" data-game="word-guess">${SF.book(15)} <span>Word Guess</span></button>
        <div class="app-sidebar-title">Arcade</div>
        <button class="app-nav-btn ${activeGame === "game-2048" ? "active" : ""}" data-game="game-2048">${SF.layers(15)} <span>2048 Classic</span></button>
        <button class="app-nav-btn ${activeGame === "neon-snake" ? "active" : ""}" data-game="neon-snake">${SF.play(15)} <span>Neon Snake</span></button>
        <button class="app-nav-btn ${activeGame === "minesweeper" ? "active" : ""}" data-game="minesweeper">${SF.star(15)} <span>Minesweeper</span></button>
      </aside>
      <div class="app-main" id="arcade-stage"></div>
    </div>
  `;

  const stage = container.querySelector("#arcade-stage");
  let activeCleanup = null;

  function loadGame(id) {
    if (typeof activeCleanup === "function") {
      try { activeCleanup(); } catch {}
      activeCleanup = null;
    }
    activeGame = id;
    container.querySelectorAll("[data-game]").forEach((b) => b.classList.toggle("active", b.dataset.game === id));
    activeCleanup = mountSingleGame(id, stage);
  }

  container.querySelectorAll("[data-game]").forEach((b) => {
    b.onclick = () => loadGame(b.dataset.game);
  });

  loadGame(activeGame);
  return () => {
    if (typeof activeCleanup === "function") activeCleanup();
  };
}

export function mountSingleGame(gameId, container) {
  if (gameId === "catalog") return mountFreeToGameCatalog(container);
  if (gameId === "trivia-quest") return mountTriviaQuest(container);
  if (gameId === "poke-memory") return mountPokeMemory(container);
  if (gameId === "word-guess") return mountWordGuess(container);
  if (gameId === "game-2048") return mount2048(container);
  if (gameId === "neon-snake") return mountSnake(container);
  if (gameId === "minesweeper") return mountMinesweeper(container);
}

function mountFreeToGameCatalog(container) {
  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">FreeToGame Live Catalog (No API Key Required)</span>
        <div class="d-flex gap-2">
          <select id="ftg-cat" class="form-select form-select-sm cos-input" style="width:140px">
            <option value="all">All Genres</option>
            <option value="mmorpg">MMORPG</option>
            <option value="shooter">Shooter</option>
            <option value="strategy">Strategy</option>
            <option value="card">Card</option>
            <option value="sports">Sports</option>
          </select>
        </div>
      </div>
      <div id="ftg-grid" class="app-body-scroll">Loading live games...</div>
    </div>
  `;
  const grid = container.querySelector("#ftg-grid");

  async function load(cat = "all") {
    grid.innerHTML = `<div class="small text-secondary p-2">Fetching live games from FreeToGame API...</div>`;
    try {
      const res = await apiRequest(`/api/games/catalog?platform=browser&category=${cat}`);
      const games = res.games || [];
      grid.innerHTML = `<div class="row g-3">${games
        .map(
          (g) => `
        <div class="col-12 col-md-6">
          <div class="settings-group h-100 mb-0 d-flex flex-column justify-content-between">
            <div>
              <img src="${g.thumbnail}" alt="${g.title}" class="w-100 rounded-3 mb-2" style="height:130px;object-fit:cover" />
              <div class="fw-bold">${g.title}</div>
              <div class="small text-secondary mb-1">${g.genre} &bull; ${g.platform}</div>
              <p class="small text-secondary mb-2">${g.short_description || ""}</p>
            </div>
            <button class="cos-btn-primary btn-sm w-100" data-ftg-play="${g.game_url}">Play in Connect Surf</button>
          </div>
        </div>`
        )
        .join("")}</div>`;
      grid.querySelectorAll("[data-ftg-play]").forEach((b) => {
        b.onclick = () => launchApp("web-browser", { url: b.dataset.ftgPlay });
      });
    } catch (err) {
      grid.innerHTML = `<div class="small text-warning">Unable to reach FreeToGame API (${err.message}).</div>`;
    }
  }
  container.querySelector("#ftg-cat").onchange = (e) => load(e.target.value);
  load("all");
}

function mountTriviaQuest(container) {
  let questions = [];
  let idx = 0;
  let score = 0;
  let answered = false;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">Trivia Quest (Open Trivia DB Free API)</span>
        <div class="d-flex gap-2 align-items-center">
          <select id="trv-diff" class="form-select form-select-sm cos-input" style="width:110px">
            <option value="">Any</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <button class="cos-btn-primary btn-sm" id="trv-new">New Round</button>
        </div>
      </div>
      <div class="app-body-scroll" id="trv-body">Loading questions...</div>
    </div>
  `;
  const body = container.querySelector("#trv-body");

  const decodeHtml = (s) => {
    const t = document.createElement("textarea");
    t.innerHTML = s;
    return t.value;
  };

  async function startRound() {
    const diff = container.querySelector("#trv-diff").value;
    body.innerHTML = `<div class="small text-secondary">Fetching trivia questions...</div>`;
    try {
      const res = await apiRequest(`/api/games/trivia?amount=10&difficulty=${diff}`);
      questions = res.results || [];
      idx = 0;
      score = 0;
      renderQ();
    } catch (err) {
      body.innerHTML = `<div class="small text-warning">${err.message}</div>`;
    }
  }

  function renderQ() {
    if (!questions.length) {
      body.innerHTML = `<div class="small text-secondary">No questions loaded. Click New Round.</div>`;
      return;
    }
    if (idx >= questions.length) {
      body.innerHTML = `
        <div class="settings-group text-center py-4">
          <h3 class="fw-bold mb-1">Round Complete!</h3>
          <div class="display-5 fw-bold my-2" style="color:var(--accent)">${score} / ${questions.length}</div>
          <button class="cos-btn-primary mt-2" id="trv-again">Play Again</button>
        </div>`;
      body.querySelector("#trv-again").onclick = startRound;
      return;
    }
    answered = false;
    const q = questions[idx];
    const choices = [...q.incorrect_answers, q.correct_answer].sort(() => Math.random() - 0.5);
    body.innerHTML = `
      <div class="settings-group">
        <div class="d-flex justify-content-between small text-secondary mb-2">
          <span>Question ${idx + 1} of ${questions.length} &bull; ${decodeHtml(q.category)}</span>
          <strong>Score: ${score}</strong>
        </div>
        <h5 class="fw-bold mb-3">${decodeHtml(q.question)}</h5>
        <div class="d-grid gap-2">
          ${choices.map((c) => `<button class="cos-btn-ghost text-start py-2" data-ans="${decodeHtml(c).replace(/"/g, "&quot;")}">${decodeHtml(c)}</button>`).join("")}
        </div>
        <div id="trv-feedback" class="mt-3 small fw-semibold"></div>
      </div>
    `;
    const correct = decodeHtml(q.correct_answer);
    body.querySelectorAll("[data-ans]").forEach((b) => {
      b.onclick = () => {
        if (answered) return;
        answered = true;
        const picked = b.dataset.ans;
        if (picked === correct) {
          score++;
          b.style.background = "#10b981";
          b.style.color = "#fff";
          body.querySelector("#trv-feedback").innerHTML = `<span class="text-success">Correct!</span>`;
        } else {
          b.style.background = "#ef4444";
          b.style.color = "#fff";
          body.querySelector("#trv-feedback").innerHTML = `<span class="text-danger">Correct answer: ${correct}</span>`;
        }
        setTimeout(() => { idx++; renderQ(); }, 1100);
      };
    });
  }

  container.querySelector("#trv-new").onclick = startRound;
  startRound();
}

function mountPokeMemory(container) {
  let cards = [];
  let flipped = [];
  let matched = new Set();
  let moves = 0;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <span class="fw-bold small">PokeMatch Memory (PokéAPI Free Sprites)</span>
        <div class="d-flex gap-2 align-items-center">
          <span class="small text-secondary" id="pm-moves">Moves: 0</span>
          <button class="cos-btn-primary btn-sm" id="pm-restart">New Game</button>
        </div>
      </div>
      <div class="app-body-scroll" id="pm-grid"></div>
    </div>
  `;
  const grid = container.querySelector("#pm-grid");

  function initGame() {
    moves = 0;
    flipped = [];
    matched = new Set();
    container.querySelector("#pm-moves").textContent = "Moves: 0";
    const ids = [1, 4, 7, 25, 39, 94, 133, 143]; // Bulbasaur, Charmander, Squirtle, Pikachu, Jigglypuff, Gengar, Eevee, Snorlax
    cards = [...ids, ...ids]
      .map((id, idx) => ({
        uid: idx,
        pokeId: id,
        img: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
      }))
      .sort(() => Math.random() - 0.5);
    render();
  }

  function render() {
    grid.innerHTML = `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;max-width:460px;margin:0 auto">
      ${cards
        .map((c) => {
          const open = flipped.includes(c.uid) || matched.has(c.uid);
          return `
          <button class="settings-group mb-0 d-flex align-items-center justify-content-center" style="height:94px;cursor:pointer;${matched.has(c.uid) ? "border-color:#10b981;background:rgba(16,185,129,0.16)" : ""}" data-card="${c.uid}">
            ${open ? `<img src="${c.img}" width="68" height="68" alt="Pokemon" />` : `<span class="fw-bold fs-4 text-secondary">?</span>`}
          </button>`;
        })
        .join("")}
    </div>`;

    grid.querySelectorAll("[data-card]").forEach((btn) => {
      btn.onclick = () => {
        const uid = Number(btn.dataset.card);
        if (flipped.length === 2 || flipped.includes(uid) || matched.has(uid)) return;
        flipped.push(uid);
        render();
        if (flipped.length === 2) {
          moves++;
          container.querySelector("#pm-moves").textContent = `Moves: ${moves}`;
          const [a, b] = flipped.map((id) => cards.find((x) => x.uid === id));
          if (a.pokeId === b.pokeId) {
            matched.add(a.uid);
            matched.add(b.uid);
            flipped = [];
            render();
          } else {
            setTimeout(() => {
              flipped = [];
              render();
            }, 650);
          }
        }
      };
    });
  }

  container.querySelector("#pm-restart").onclick = initGame;
  initGame();
}

function mountWordGuess(container) {
  const WORDS = ["APPLE", "SWIFT", "CLOUD", "MACOS", "STACK", "FLASK", "PIXEL", "FRAME", "AUDIO", "LOGIC", "NOTES", "LIGHT"];
  let secret = WORDS[Math.floor(Math.random() * WORDS.length)];
  let guesses = [];
  let done = false;

  container.innerHTML = `
    <div class="app-shell p-3 align-items-center">
      <div class="d-flex justify-content-between align-items-center w-100 mb-3" style="max-width:380px">
        <span class="fw-bold small">Word Guess (Free Dictionary API)</span>
        <button class="cos-btn-ghost" id="wg-reset">New Word</button>
      </div>
      <div id="wg-board" class="d-flex flex-column gap-2 mb-3"></div>
      <form id="wg-form" class="d-flex gap-2" style="max-width:320px">
        <input type="text" id="wg-input" maxlength="5" class="form-control cos-input text-uppercase text-center fw-bold" placeholder="5-letter word" required />
        <button class="cos-btn-primary">Guess</button>
      </form>
      <div id="wg-def" class="small text-secondary mt-3 text-center" style="max-width:420px"></div>
    </div>
  `;

  function render() {
    const board = container.querySelector("#wg-board");
    let rows = "";
    for (let r = 0; r < 6; r++) {
      const g = guesses[r] || "";
      rows += `<div class="d-flex gap-2">`;
      for (let c = 0; c < 5; c++) {
        const ch = g[c] || "";
        let bg = "var(--surface-card)";
        if (g) {
          if (ch === secret[c]) bg = "#10b981";
          else if (secret.includes(ch)) bg = "#f59e0b";
          else bg = "#475569";
        }
        rows += `<div class="rounded-2 d-flex align-items-center justify-content-center fw-bold" style="width:48px;height:48px;background:${bg};color:#fff;border:1px solid var(--border-glass)">${ch}</div>`;
      }
      rows += `</div>`;
    }
    board.innerHTML = rows;
  }

  async function revealDef() {
    const defEl = container.querySelector("#wg-def");
    try {
      const d = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${secret.toLowerCase()}`).then((r) => r.json());
      const meaning = d[0]?.meanings?.[0]?.definitions?.[0]?.definition;
      if (meaning) defEl.textContent = `${secret}: ${meaning}`;
    } catch {}
  }

  container.querySelector("#wg-form").onsubmit = (e) => {
    e.preventDefault();
    if (done) return;
    const val = container.querySelector("#wg-input").value.trim().toUpperCase();
    if (val.length !== 5) return;
    guesses.push(val);
    container.querySelector("#wg-input").value = "";
    render();
    if (val === secret || guesses.length >= 6) {
      done = true;
      container.querySelector("#wg-def").textContent = val === secret ? `Solved in ${guesses.length} tries!` : `Word was ${secret}.`;
      revealDef();
    }
  };
  container.querySelector("#wg-reset").onclick = () => {
    secret = WORDS[Math.floor(Math.random() * WORDS.length)];
    guesses = [];
    done = false;
    container.querySelector("#wg-def").textContent = "";
    render();
  };
  render();
}

function mount2048(container) {
  let grid = [];
  let score = 0;

  function addTile() {
    const empty = [];
    grid.forEach((v, i) => { if (v === 0) empty.push(i); });
    if (empty.length) {
      const idx = empty[Math.floor(Math.random() * empty.length)];
      grid[idx] = Math.random() < 0.9 ? 2 : 4;
    }
  }
  function reset() {
    grid = Array(16).fill(0);
    score = 0;
    addTile();
    addTile();
    render();
  }
  function slide(row) {
    const arr = row.filter((v) => v !== 0);
    for (let i = 0; i < arr.length - 1; i++) {
      if (arr[i] === arr[i + 1]) {
        arr[i] *= 2;
        score += arr[i];
        arr[i + 1] = 0;
      }
    }
    const clean = arr.filter((v) => v !== 0);
    while (clean.length < 4) clean.push(0);
    return clean;
  }
  function move(dir) {
    const prev = grid.join(",");
    for (let r = 0; r < 4; r++) {
      let line = [];
      for (let c = 0; c < 4; c++) {
        if (dir === "left") line.push(grid[r * 4 + c]);
        if (dir === "right") line.push(grid[r * 4 + (3 - c)]);
        if (dir === "up") line.push(grid[c * 4 + r]);
        if (dir === "down") line.push(grid[(3 - c) * 4 + r]);
      }
      const s = slide(line);
      for (let c = 0; c < 4; c++) {
        if (dir === "left") grid[r * 4 + c] = s[c];
        if (dir === "right") grid[r * 4 + (3 - c)] = s[c];
        if (dir === "up") grid[c * 4 + r] = s[c];
        if (dir === "down") grid[(3 - c) * 4 + r] = s[c];
      }
    }
    if (grid.join(",") !== prev) addTile();
    render();
  }

  function render() {
    container.innerHTML = `
      <div class="p-3 d-flex flex-column align-items-center">
        <div class="d-flex justify-content-between align-items-center w-100 mb-3" style="max-width:340px">
          <span class="fw-bold">2048 &bull; Score: ${score}</span>
          <button class="cos-btn-ghost" id="g2048-reset">Restart</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,72px);gap:8px;padding:10px;border-radius:14px;background:var(--surface-card)">
          ${grid.map((v) => `<div class="rounded-3 d-flex align-items-center justify-content-center fw-bold fs-5" style="height:72px;background:${v ? "var(--accent)" : "var(--surface-hover)"};opacity:${v ? Math.min(1, 0.45 + Math.log2(v) * 0.08) : 0.6};color:#fff">${v || ""}</div>`).join("")}
        </div>
        <div class="d-flex gap-2 mt-3">
          <button class="cos-btn-ghost" data-mv="left">&larr;</button>
          <button class="cos-btn-ghost" data-mv="up">&uarr;</button>
          <button class="cos-btn-ghost" data-mv="down">&darr;</button>
          <button class="cos-btn-ghost" data-mv="right">&rarr;</button>
        </div>
      </div>
    `;
    container.querySelector("#g2048-reset").onclick = reset;
    container.querySelectorAll("[data-mv]").forEach((b) => (b.onclick = () => move(b.dataset.mv)));
  }

  const onKey = (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
      move(e.key.replace("Arrow", "").toLowerCase());
    }
  };
  window.addEventListener("keydown", onKey);
  reset();
  return () => window.removeEventListener("keydown", onKey);
}

function mountSnake(container) {
  container.innerHTML = `
    <div class="p-3 d-flex flex-column align-items-center">
      <div class="d-flex justify-content-between align-items-center w-100 mb-2" style="max-width:360px">
        <span class="fw-bold small" id="snk-score">Score: 0</span>
        <button class="cos-btn-primary btn-sm" id="snk-restart">Restart</button>
      </div>
      <canvas id="snk-canvas" width="360" height="320" class="rounded-3" style="background:#090d16;border:1px solid var(--border-glass)"></canvas>
      <div class="small text-secondary mt-2">Use Arrow Keys to steer</div>
    </div>
  `;
  const canvas = container.querySelector("#snk-canvas");
  const ctx = canvas.getContext("2d");
  const size = 20;
  let snake, dir, food, score;

  function reset() {
    snake = [{ x: 8, y: 8 }, { x: 7, y: 8 }];
    dir = { x: 1, y: 0 };
    food = { x: 12, y: 8 };
    score = 0;
    container.querySelector("#snk-score").textContent = "Score: 0";
  }

  const onKey = (e) => {
    if (e.key === "ArrowUp" && dir.y === 0) dir = { x: 0, y: -1 };
    if (e.key === "ArrowDown" && dir.y === 0) dir = { x: 0, y: 1 };
    if (e.key === "ArrowLeft" && dir.x === 0) dir = { x: -1, y: 0 };
    if (e.key === "ArrowRight" && dir.x === 0) dir = { x: 1, y: 0 };
  };
  window.addEventListener("keydown", onKey);
  container.querySelector("#snk-restart").onclick = reset;
  reset();

  const iv = setInterval(() => {
    const head = { x: (snake[0].x + dir.x + 18) % 18, y: (snake[0].y + dir.y + 16) % 16 };
    if (snake.some((s) => s.x === head.x && s.y === head.y)) {
      reset();
      return;
    }
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10;
      container.querySelector("#snk-score").textContent = `Score: ${score}`;
      food = { x: Math.floor(Math.random() * 18), y: Math.floor(Math.random() * 16) };
    } else {
      snake.pop();
    }
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, 360, 320);
    ctx.fillStyle = "#f43f5e";
    ctx.fillRect(food.x * size + 2, food.y * size + 2, size - 4, size - 4);
    ctx.fillStyle = "#38bdf8";
    snake.forEach((s) => ctx.fillRect(s.x * size + 1, s.y * size + 1, size - 2, size - 2));
  }, 130);

  return () => {
    clearInterval(iv);
    window.removeEventListener("keydown", onKey);
  };
}

function mountMinesweeper(container) {
  const N = 9;
  const MINES = 10;
  let cells = [];
  let gameOver = false;

  function init() {
    gameOver = false;
    cells = Array.from({ length: N * N }, () => ({ mine: false, rev: false, flag: false, count: 0 }));
    let placed = 0;
    while (placed < MINES) {
      const i = Math.floor(Math.random() * N * N);
      if (!cells[i].mine) { cells[i].mine = true; placed++; }
    }
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        let cnt = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < N && nc >= 0 && nc < N && cells[nr * N + nc].mine) cnt++;
          }
        }
        cells[r * N + c].count = cnt;
      }
    }
    render();
  }

  function reveal(idx) {
    if (gameOver || cells[idx].rev || cells[idx].flag) return;
    cells[idx].rev = true;
    if (cells[idx].mine) {
      gameOver = true;
      cells.forEach((c) => { if (c.mine) c.rev = true; });
    } else if (cells[idx].count === 0) {
      const r = Math.floor(idx / N), c = idx % N;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < N && nc >= 0 && nc < N) reveal(nr * N + nc);
        }
      }
    }
    render();
  }

  function render() {
    container.innerHTML = `
      <div class="p-3 d-flex flex-column align-items-center">
        <div class="d-flex justify-content-between align-items-center w-100 mb-3" style="max-width:320px">
          <span class="fw-bold small">${gameOver ? "Boom! Game Over" : "Minesweeper 9x9"}</span>
          <button class="cos-btn-ghost" id="ms-reset">Restart</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(9,32px);gap:4px">
          ${cells.map((c, i) => `
            <button class="rounded-1 border-0 fw-bold small" style="height:32px;background:${c.rev ? (c.mine ? "#ef4444" : "var(--surface-hover)") : "var(--surface-card)"};color:var(--text-primary)" data-ms="${i}">
              ${c.rev ? (c.mine ? "*" : (c.count || "")) : (c.flag ? "F" : "")}
            </button>`).join("")}
        </div>
      </div>
    `;
    container.querySelector("#ms-reset").onclick = init;
    container.querySelectorAll("[data-ms]").forEach((b) => {
      b.onclick = () => reveal(Number(b.dataset.ms));
      b.oncontextmenu = (e) => {
        e.preventDefault();
        const c = cells[Number(b.dataset.ms)];
        if (!c.rev) c.flag = !c.flag;
        render();
      };
    });
  }
  init();
}

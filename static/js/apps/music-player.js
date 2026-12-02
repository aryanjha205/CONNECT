/**
 * CONNECT OS — Apple Music Experience (Free Apple iTunes Search API + Cloud Audio + Synth Tracks)
 */
import { osState, emit } from "../state.js";
import { apiRequest } from "../api.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

const BUILTIN_TRACKS = [
  { id: "synth-1", title: "Aurora Drift", artist: "CONNECT Synth", album: "Horizon", duration: 120, synthNotes: [220, 277.18, 329.63, 440, 329.63, 277.18], tempo: 480, artwork: "" },
  { id: "synth-2", title: "Midnight Horizon", artist: "CONNECT Ambient", album: "Horizon", duration: 140, synthNotes: [196, 246.94, 293.66, 392, 329.63, 246.94], tempo: 540, artwork: "" },
];

export function mountMusicPlayer(container, _winObj, launchArgs = {}) {
  let tracks = [...BUILTIN_TRACKS];
  let currentIdx = 0;
  let playing = false;
  let shuffle = false;
  let repeat = false;
  let elapsed = 0;
  let synthTimer = null;
  let progressTimer = null;
  let noteStep = 0;
  let activeCategory = "pop";
  let audioEl = new Audio();
  audioEl.crossOrigin = "anonymous";
  audioFX.registerMedia(audioEl);

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">Apple Music</div>
        <button class="app-nav-btn active" data-mcat="pop">${SF.sparkles(15)} <span>Top Hits</span></button>
        <button class="app-nav-btn" data-mcat="chill">${SF.music(15)} <span>Chill &amp; Lofi</span></button>
        <button class="app-nav-btn" data-mcat="electronic">${SF.music(15)} <span>Electronic</span></button>
        <button class="app-nav-btn" data-mcat="hiphop">${SF.music(15)} <span>Hip-Hop</span></button>
        <button class="app-nav-btn" data-mcat="rock">${SF.music(15)} <span>Rock</span></button>
        <button class="app-nav-btn" data-mcat="indian">${SF.music(15)} <span>Bollywood</span></button>
        <div class="app-sidebar-title">My Library</div>
        <button class="app-nav-btn" data-mcat="cloud">${SF.cloud(15)} <span>Cloud &amp; Synth</span></button>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <form id="mp-search-form" class="d-flex gap-2 flex-1" style="flex:1;max-width:360px">
            <input type="search" id="mp-search-q" class="form-control form-control-sm cos-input" placeholder="Search Apple Music (artists, songs)..." />
            <button type="submit" class="cos-btn-primary btn-sm">Search</button>
          </form>
          <span class="small text-secondary">Free Apple iTunes API</span>
        </div>

        <div class="d-flex flex-1 min-h-0" style="flex:1;min-height:0">
          <div class="app-body-scroll" id="mp-track-list" style="flex:1"></div>

          <div class="p-3 border-start d-flex flex-column justify-content-between" style="width:270px;flex-shrink:0;border-color:var(--border-subtle) !important">
            <div class="text-center">
              <div id="mp-art" class="rounded-4 mx-auto d-flex align-items-center justify-content-center text-white mb-2 overflow-hidden" style="width:140px;height:140px;background:linear-gradient(135deg,#fb7185,#e11d48);box-shadow:0 12px 26px rgba(0,0,0,0.35)">${SF.music(46)}</div>
              <div class="fw-bold text-truncate" id="mp-title">Aurora Drift</div>
              <div class="text-secondary small text-truncate" id="mp-artist">CONNECT Synth</div>
              <div class="text-muted" style="font-size:0.7rem" id="mp-album"></div>
            </div>

            <canvas id="mp-canvas" class="music-visualizer my-2" width="240" height="72" style="height:72px"></canvas>

            <div>
              <div class="d-flex justify-content-between text-secondary mb-1" style="font-size:0.7rem">
                <span id="mp-cur-time">0:00</span>
                <span id="mp-dur-time">0:30</span>
              </div>
              <input type="range" id="mp-seek" min="0" max="100" value="0" class="cc-range mb-2" />
              <div class="d-flex align-items-center justify-content-between mb-2">
                <button class="cos-btn-ghost px-2" id="mp-shuffle" title="Shuffle">${SF.shuffle(13)}</button>
                <button class="cos-btn-ghost px-2" id="mp-prev">${SF.back(14)}</button>
                <button class="cos-btn-primary px-3 py-1" id="mp-play">${SF.play(13)}</button>
                <button class="cos-btn-ghost px-2" id="mp-next">${SF.forward(14)}</button>
                <button class="cos-btn-ghost px-2" id="mp-repeat" title="Repeat">${SF.repeat(13)}</button>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span class="text-secondary">${SF.volume(14)}</span>
                <input type="range" id="mp-vol" min="0" max="100" value="${osState.preferences.volume ?? 75}" class="cc-range" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const listEl = container.querySelector("#mp-track-list");
  const titleEl = container.querySelector("#mp-title");
  const artistEl = container.querySelector("#mp-artist");
  const albumEl = container.querySelector("#mp-album");
  const artEl = container.querySelector("#mp-art");
  const playBtn = container.querySelector("#mp-play");
  const seekEl = container.querySelector("#mp-seek");
  const curEl = container.querySelector("#mp-cur-time");
  const durEl = container.querySelector("#mp-dur-time");
  const canvas = container.querySelector("#mp-canvas");
  const ctx2d = canvas.getContext("2d");

  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  function getCloudAndSynthTracks() {
    const audioFiles = osState.filesCache.filter((f) => !f.is_trashed && f.mime_type?.startsWith("audio/"));
    return [
      ...audioFiles.map((f) => ({
        id: f.id,
        title: f.name,
        artist: "Cloud Audio File",
        album: "Finder Music",
        isFile: true,
        mime: f.mime_type,
        duration: 180,
        artwork: "",
      })),
      ...BUILTIN_TRACKS,
    ];
  }

  async function loadCategory(cat) {
    activeCategory = cat;
    if (cat === "cloud") {
      tracks = getCloudAndSynthTracks();
      currentIdx = 0;
      renderTracks();
      updateTrackUI();
      return;
    }
    listEl.innerHTML = `<div class="small text-secondary p-3">Loading Apple Music tracks...</div>`;
    try {
      const res = await apiRequest(`/api/music/charts?genre=${encodeURIComponent(cat)}`);
      tracks = (res.tracks && res.tracks.length) ? res.tracks : getCloudAndSynthTracks();
    } catch {
      tracks = getCloudAndSynthTracks();
    }
    currentIdx = 0;
    renderTracks();
    updateTrackUI();
  }

  async function searchAppleMusic(query) {
    listEl.innerHTML = `<div class="small text-secondary p-3">Searching Apple Music for "${query}"...</div>`;
    try {
      const res = await apiRequest(`/api/music/search?q=${encodeURIComponent(query)}`);
      tracks = res.tracks || [];
    } catch {
      tracks = [];
    }
    currentIdx = 0;
    renderTracks();
    if (tracks.length) updateTrackUI();
  }

  function renderTracks() {
    if (!tracks.length) {
      listEl.innerHTML = `<div class="small text-secondary p-3">No playable tracks found. Try another search or open Cloud &amp; Synth.</div>`;
      return;
    }
    listEl.innerHTML = tracks
      .map(
        (t, idx) => `
      <div class="d-flex align-items-center gap-3 p-2 rounded-3 mb-1 ${idx === currentIdx ? "bg-primary bg-opacity-25" : ""}" style="cursor:pointer" data-tidx="${idx}">
        ${
          t.artwork
            ? `<img src="${t.artwork}" width="42" height="42" class="rounded-2 flex-shrink-0" alt="${t.title}" />`
            : `<div class="rounded-2 d-flex align-items-center justify-content-center text-white flex-shrink-0" style="width:42px;height:42px;background:linear-gradient(135deg,#fb7185,#e11d48)">${SF.music(18)}</div>`
        }
        <div class="min-w-0 flex-1" style="flex:1">
          <div class="fw-semibold small text-truncate">${t.title}</div>
          <div class="text-secondary text-truncate" style="font-size:0.74rem">${t.artist}${t.album ? " — " + t.album : ""}</div>
        </div>
        <span class="text-secondary small">${t.preview_url ? "0:30" : fmtTime(t.duration || 120)}</span>
      </div>`
      )
      .join("");
    listEl.querySelectorAll("[data-tidx]").forEach((row) => {
      row.onclick = () => {
        currentIdx = Number(row.dataset.tidx);
        elapsed = 0;
        updateTrackUI();
        startPlayback();
      };
    });
  }

  function updateTrackUI() {
    const t = tracks[currentIdx];
    if (!t) return;
    titleEl.textContent = t.title;
    artistEl.textContent = t.artist;
    albumEl.textContent = t.album || t.genre || "";
    if (t.artwork) {
      artEl.innerHTML = `<img src="${t.artwork}" class="w-100 h-100" style="object-fit:cover" alt="${t.title}" />`;
    } else {
      artEl.innerHTML = SF.music(46);
    }
    durEl.textContent = fmtTime(t.duration || 30);
    osState.nowPlaying = { title: t.title, artist: t.artist, playing };
    emit("music:changed");
    renderTracks();
  }

  function stopTimers() {
    clearInterval(synthTimer);
    clearInterval(progressTimer);
    synthTimer = null;
    progressTimer = null;
    audioEl.pause();
  }

  async function startPlayback() {
    stopTimers();
    const t = tracks[currentIdx];
    if (!t) return;
    playing = true;
    playBtn.innerHTML = SF.pause(13);
    osState.nowPlaying = { title: t.title, artist: t.artist, playing: true };
    emit("music:changed");

    if (t.preview_url) {
      audioEl.src = t.preview_url;
      audioEl.onloadedmetadata = () => {
        t.duration = audioEl.duration || 30;
        durEl.textContent = fmtTime(t.duration);
      };
      audioEl.play().catch(() => {});
    } else if (t.isFile) {
      try {
        const res = await apiRequest(`/api/files/${t.id}`);
        const f = res.file;
        audioEl.src = `data:${f.mime_type};base64,${f.content}`;
        audioEl.onloadedmetadata = () => {
          t.duration = audioEl.duration || 180;
          durEl.textContent = fmtTime(t.duration);
        };
        await audioEl.play();
      } catch {}
    } else if (t.synthNotes) {
      const playStep = () => {
        const freq = t.synthNotes[noteStep % t.synthNotes.length];
        audioFX.playTone(freq, 0.45, "sine", 0.14);
        noteStep++;
      };
      playStep();
      synthTimer = setInterval(playStep, t.tempo);
    }

    progressTimer = setInterval(() => {
      if (!playing) return;
      if ((t.preview_url || t.isFile) && audioEl.duration) {
        elapsed = audioEl.currentTime;
        t.duration = audioEl.duration;
      } else {
        elapsed += 1;
      }
      if (elapsed >= (t.duration || 30) - 0.3) {
        elapsed = 0;
        if (repeat) startPlayback();
        else nextTrack();
        return;
      }
      curEl.textContent = fmtTime(elapsed);
      seekEl.value = Math.round((elapsed / Math.max(1, t.duration || 30)) * 100);
    }, 500);
  }

  function pausePlayback() {
    playing = false;
    stopTimers();
    playBtn.innerHTML = SF.play(13);
    osState.nowPlaying = { ...osState.nowPlaying, playing: false };
    emit("music:changed");
  }

  function nextTrack() {
    if (!tracks.length) return;
    currentIdx = shuffle ? Math.floor(Math.random() * tracks.length) : (currentIdx + 1) % tracks.length;
    elapsed = 0;
    updateTrackUI();
    if (playing) startPlayback();
  }

  let animId = null;
  let phase = 0;
  function drawVisualizer() {
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);
    const bars = 28;
    const barW = w / bars;
    phase += playing ? 0.16 : 0.02;
    for (let i = 0; i < bars; i++) {
      const amp = playing
        ? 0.25 + 0.65 * Math.abs(Math.sin(phase + i * 0.42) * Math.cos(phase * 0.7 + i * 0.2))
        : 0.08 + 0.04 * Math.sin(phase + i * 0.3);
      const bh = amp * (h - 10);
      const grad = ctx2d.createLinearGradient(0, h, 0, h - bh);
      grad.addColorStop(0, "#fb7185");
      grad.addColorStop(1, "#f43f5e");
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(i * barW + 1.5, h - bh, barW - 3, bh);
    }
    animId = requestAnimationFrame(drawVisualizer);
  }
  drawVisualizer();

  container.querySelectorAll("[data-mcat]").forEach((b) => {
    b.onclick = () => {
      container.querySelectorAll("[data-mcat]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      loadCategory(b.dataset.mcat);
    };
  });
  container.querySelector("#mp-search-form").onsubmit = (e) => {
    e.preventDefault();
    const q = container.querySelector("#mp-search-q").value.trim();
    if (q) searchAppleMusic(q);
  };
  playBtn.onclick = () => (playing ? pausePlayback() : startPlayback());
  container.querySelector("#mp-next").onclick = nextTrack;
  container.querySelector("#mp-prev").onclick = () => {
    currentIdx = (currentIdx - 1 + tracks.length) % tracks.length;
    elapsed = 0;
    updateTrackUI();
    if (playing) startPlayback();
  };
  container.querySelector("#mp-shuffle").onclick = (e) => {
    shuffle = !shuffle;
    e.currentTarget.classList.toggle("active", shuffle);
  };
  container.querySelector("#mp-repeat").onclick = (e) => {
    repeat = !repeat;
    e.currentTarget.classList.toggle("active", repeat);
  };
  seekEl.oninput = (e) => {
    const t = tracks[currentIdx];
    if (!t) return;
    elapsed = (Number(e.target.value) / 100) * (t.duration || 30);
    if (t.preview_url || t.isFile) audioEl.currentTime = elapsed;
    curEl.textContent = fmtTime(elapsed);
  };
  container.querySelector("#mp-vol").oninput = (e) => audioFX.setVolume(e.target.value);

  if (launchArgs.fileId) {
    loadCategory("cloud").then(() => {
      const idx = tracks.findIndex((t) => t.id === launchArgs.fileId);
      if (idx !== -1) {
        currentIdx = idx;
        updateTrackUI();
        startPlayback();
      }
    });
  } else {
    loadCategory(activeCategory);
  }

  return () => {
    stopTimers();
    cancelAnimationFrame(animId);
  };
}

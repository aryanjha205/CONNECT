/**
 * CONNECT OS — Music Player (Web Audio Synthesizer Tracks + User Audio Uploads + Canvas Visualizer)
 */
import { osState, emit } from "../state.js";
import { apiRequest } from "../api.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

const BUILTIN_TRACKS = [
  { id: "synth-1", title: "Aurora Drift", artist: "CONNECT Synth", duration: 120, synthNotes: [220, 277.18, 329.63, 440, 329.63, 277.18], tempo: 480, color: "#38BDF8" },
  { id: "synth-2", title: "Midnight Horizon", artist: "CONNECT Ambient", duration: 140, synthNotes: [196, 246.94, 293.66, 392, 329.63, 246.94], tempo: 540, color: "#818CF8" },
  { id: "synth-3", title: "Solar Pulse", artist: "CONNECT Wave", duration: 110, synthNotes: [261.63, 329.63, 392, 523.25, 392, 329.63], tempo: 400, color: "#F472B6" },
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
  let analyser = null;
  let audioEl = new Audio();
  audioFX.registerMedia(audioEl);

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <div class="app-sidebar-title">Library</div>
        <div id="mp-track-list" class="d-flex flex-column gap-1"></div>
      </aside>
      <div class="app-main p-4 d-flex flex-column justify-content-between">
        <div class="d-flex align-items-center gap-3">
          <div id="mp-art" class="rounded-4 d-flex align-items-center justify-content-center text-white" style="width:92px;height:92px;background:linear-gradient(135deg,#fb7185,#e11d48);flex-shrink:0">${SF.music(40)}</div>
          <div class="min-w-0">
            <div class="text-uppercase small text-secondary fw-bold">Now Playing</div>
            <h4 class="fw-bold m-0 text-truncate" id="mp-title">Aurora Drift</h4>
            <div class="text-secondary small" id="mp-artist">CONNECT Synth</div>
          </div>
        </div>

        <canvas id="mp-canvas" class="music-visualizer my-3" width="520" height="120"></canvas>

        <div>
          <div class="d-flex justify-content-between small text-secondary mb-1">
            <span id="mp-cur-time">0:00</span>
            <span id="mp-dur-time">2:00</span>
          </div>
          <input type="range" id="mp-seek" min="0" max="100" value="0" class="cc-range mb-3" />
          <div class="d-flex align-items-center justify-content-between">
            <div class="d-flex gap-2">
              <button class="cos-btn-ghost" id="mp-shuffle" title="Shuffle">${SF.shuffle(14)}</button>
              <button class="cos-btn-ghost" id="mp-repeat" title="Repeat">${SF.repeat(14)}</button>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button class="cos-btn-ghost px-3" id="mp-prev">${SF.back(14)}</button>
              <button class="cos-btn-primary px-4 d-inline-flex align-items-center gap-1" id="mp-play">${SF.play(14)} Play</button>
              <button class="cos-btn-ghost px-3" id="mp-next">${SF.forward(14)}</button>
            </div>
            <div class="d-flex align-items-center gap-2" style="width:130px">
              <span class="text-secondary">${SF.volume(15)}</span>
              <input type="range" id="mp-vol" min="0" max="100" value="${osState.preferences.volume ?? 75}" class="cc-range" />
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const listEl = container.querySelector("#mp-track-list");
  const titleEl = container.querySelector("#mp-title");
  const artistEl = container.querySelector("#mp-artist");
  const artEl = container.querySelector("#mp-art");
  const playBtn = container.querySelector("#mp-play");
  const seekEl = container.querySelector("#mp-seek");
  const curEl = container.querySelector("#mp-cur-time");
  const durEl = container.querySelector("#mp-dur-time");
  const canvas = container.querySelector("#mp-canvas");
  const ctx2d = canvas.getContext("2d");

  const fmtTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  async function loadUserAudioFiles() {
    const audioFiles = osState.filesCache.filter((f) => !f.is_trashed && f.mime_type?.startsWith("audio/"));
    tracks = [
      ...BUILTIN_TRACKS,
      ...audioFiles.map((f) => ({
        id: f.id,
        title: f.name,
        artist: "Cloud Music File",
        isFile: true,
        mime: f.mime_type,
        duration: 180,
        color: "#F43F5E",
      })),
    ];
    if (launchArgs.fileId) {
      const idx = tracks.findIndex((t) => t.id === launchArgs.fileId);
      if (idx !== -1) currentIdx = idx;
    }
    renderTracks();
    updateTrackUI();
    if (launchArgs.fileId) startPlayback();
  }

  function renderTracks() {
    listEl.innerHTML = tracks
      .map(
        (t, idx) => `
      <button class="app-nav-btn text-truncate ${idx === currentIdx ? "active" : ""}" data-tidx="${idx}">
        ${SF.music(14)} <span class="text-truncate">${t.title}</span>
      </button>`
      )
      .join("");
    listEl.querySelectorAll("[data-tidx]").forEach((b) => {
      b.onclick = () => {
        currentIdx = Number(b.dataset.tidx);
        elapsed = 0;
        updateTrackUI();
        startPlayback();
      };
    });
  }

  function updateTrackUI() {
    const t = tracks[currentIdx];
    titleEl.textContent = t.title;
    artistEl.textContent = t.artist;
    artEl.style.background = `linear-gradient(135deg, ${t.color || "#38bdf8"}, #4f46e5)`;
    durEl.textContent = fmtTime(t.duration);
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
    playing = true;
    playBtn.textContent = "⏸ Pause";
    osState.nowPlaying = { title: t.title, artist: t.artist, playing: true };
    emit("music:changed");

    if (t.isFile) {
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
    } else {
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
      if (t.isFile && audioEl.duration) {
        elapsed = audioEl.currentTime;
        t.duration = audioEl.duration;
      } else {
        elapsed += 1;
      }
      if (elapsed >= t.duration) {
        elapsed = 0;
        if (repeat) startPlayback();
        else nextTrack();
        return;
      }
      curEl.textContent = fmtTime(elapsed);
      seekEl.value = Math.round((elapsed / Math.max(1, t.duration)) * 100);
    }, 1000);
  }

  function pausePlayback() {
    playing = false;
    stopTimers();
    playBtn.textContent = "▶ Play";
    osState.nowPlaying = { ...osState.nowPlaying, playing: false };
    emit("music:changed");
  }

  function nextTrack() {
    if (shuffle) currentIdx = Math.floor(Math.random() * tracks.length);
    else currentIdx = (currentIdx + 1) % tracks.length;
    elapsed = 0;
    updateTrackUI();
    if (playing) startPlayback();
  }

  // Visualizer animation loop
  let animId = null;
  let phase = 0;
  function drawVisualizer() {
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);
    const bars = 42;
    const barW = w / bars;
    phase += playing ? 0.14 : 0.02;
    for (let i = 0; i < bars; i++) {
      const amp = playing
        ? 0.25 + 0.65 * Math.abs(Math.sin(phase + i * 0.35) * Math.cos(phase * 0.6 + i * 0.15))
        : 0.08 + 0.04 * Math.sin(phase + i * 0.3);
      const bh = amp * (h - 14);
      const grad = ctx2d.createLinearGradient(0, h, 0, h - bh);
      grad.addColorStop(0, "#0A84FF");
      grad.addColorStop(1, "#F472B6");
      ctx2d.fillStyle = grad;
      ctx2d.fillRect(i * barW + 2, h - bh, barW - 4, bh);
    }
    animId = requestAnimationFrame(drawVisualizer);
  }
  drawVisualizer();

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
    e.target.classList.toggle("active", shuffle);
  };
  container.querySelector("#mp-repeat").onclick = (e) => {
    repeat = !repeat;
    e.target.classList.toggle("active", repeat);
  };
  seekEl.oninput = (e) => {
    const t = tracks[currentIdx];
    elapsed = (Number(e.target.value) / 100) * t.duration;
    if (t.isFile) audioEl.currentTime = elapsed;
    curEl.textContent = fmtTime(elapsed);
  };
  container.querySelector("#mp-vol").oninput = (e) => {
    audioFX.setVolume(e.target.value);
  };

  loadUserAudioFiles();

  return () => {
    stopTimers();
    cancelAnimationFrame(animId);
  };
}

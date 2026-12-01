/**
 * CONNECT OS — Video Player (Uploaded Videos + Interactive Built-in Synth Demo Reel)
 */
import { apiRequest } from "../api.js";
import { osState } from "../state.js";
import { audioFX } from "../audio-fx.js";
import { SF } from "../sf-icons.js";

export function mountVideoPlayer(container, _winObj, launchArgs = {}) {
  let playing = false;
  let speed = 1;
  let mode = "demo"; // demo | file
  let demoTime = 0;
  let demoDuration = 30;
  let animId = null;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold small" id="vp-title">CONNECT OS — Horizon Demo Reel</span>
        </div>
        <div class="d-flex align-items-center gap-2">
          <select id="vp-file-select" class="form-select form-select-sm cos-input" style="width:190px;padding:4px 8px">
            <option value="__demo__">Demo: Horizon Visual Reel</option>
          </select>
          <select id="vp-speed" class="form-select form-select-sm cos-input" style="width:82px;padding:4px 8px">
            <option value="0.5">0.5x</option>
            <option value="1" selected>1.0x</option>
            <option value="1.5">1.5x</option>
            <option value="2">2.0x</option>
          </select>
          <button class="cos-btn-ghost" id="vp-pip">PiP</button>
          <button class="cos-btn-ghost" id="vp-full">Fullscreen</button>
        </div>
      </div>
      <div class="flex-1 bg-black position-relative d-flex align-items-center justify-content-center" style="flex:1;min-height:0" id="vp-stage">
        <canvas id="vp-demo-canvas" width="760" height="400" class="w-100 h-100" style="object-fit:contain"></canvas>
        <video id="vp-video-el" class="w-100 h-100 hidden" playsinline></video>
      </div>
      <div class="app-toolbar">
        <button class="cos-btn-primary btn-sm px-3 d-inline-flex align-items-center gap-1" id="vp-play">${SF.play(13)} Play</button>
        <input type="range" id="vp-seek" min="0" max="100" value="0" class="cc-range flex-1" style="flex:1" />
        <span class="small text-secondary" id="vp-time">0:00 / 0:30</span>
        <button class="cos-btn-ghost" id="vp-mute">${SF.volume(14)}</button>
      </div>
    </div>
  `;

  const canvas = container.querySelector("#vp-demo-canvas");
  const ctx = canvas.getContext("2d");
  const videoEl = container.querySelector("#vp-video-el");
  const playBtn = container.querySelector("#vp-play");
  const seekEl = container.querySelector("#vp-seek");
  const timeEl = container.querySelector("#vp-time");
  const fileSel = container.querySelector("#vp-file-select");
  const titleEl = container.querySelector("#vp-title");
  audioFX.registerMedia(videoEl);

  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  // Populate uploaded videos
  osState.filesCache
    .filter((f) => !f.is_trashed && f.mime_type?.startsWith("video/"))
    .forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.name;
      fileSel.appendChild(opt);
    });

  async function loadVideoSource(val) {
    playing = false;
    playBtn.textContent = "▶ Play";
    if (val === "__demo__") {
      mode = "demo";
      demoTime = 0;
      videoEl.classList.add("hidden");
      canvas.classList.remove("hidden");
      titleEl.textContent = "CONNECT OS — Horizon Demo Reel";
      return;
    }
    mode = "file";
    canvas.classList.add("hidden");
    videoEl.classList.remove("hidden");
    const res = await apiRequest(`/api/files/${val}`);
    const f = res.file;
    titleEl.textContent = f.name;
    videoEl.src = `data:${f.mime_type};base64,${f.content}`;
    videoEl.playbackRate = speed;
  }

  if (launchArgs.fileId) {
    fileSel.value = launchArgs.fileId;
    loadVideoSource(launchArgs.fileId);
  }

  fileSel.onchange = () => loadVideoSource(fileSel.value);

  let lastTs = performance.now();
  function renderLoop(now) {
    const dt = (now - lastTs) / 1000;
    lastTs = now;
    if (mode === "demo") {
      if (playing) {
        demoTime = (demoTime + dt * speed) % demoDuration;
        seekEl.value = Math.round((demoTime / demoDuration) * 100);
        timeEl.textContent = `${fmt(demoTime)} / ${fmt(demoDuration)}`;
      }
      const w = canvas.width;
      const h = canvas.height;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#090d16");
      g.addColorStop(0.5, "#172554");
      g.addColorStop(1, "#4c1d95");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 6; i++) {
        const t = demoTime * 0.9 + i * 1.1;
        const cx = w / 2 + Math.cos(t) * (120 + i * 24);
        const cy = h / 2 + Math.sin(t * 1.3) * (70 + i * 14);
        ctx.beginPath();
        ctx.arc(cx, cy, 42 + i * 8, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? "rgba(56,189,248,0.22)" : "rgba(244,114,182,0.2)";
        ctx.fill();
      }
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 32px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CONNECT CINEMA", w / 2, h / 2);
      ctx.font = "400 15px sans-serif";
      ctx.fillStyle = "rgba(248,250,252,0.72)";
      ctx.fillText("Upload any MP4/WebM in File Manager or enjoy the Horizon Reel", w / 2, h / 2 + 32);
    } else if (!videoEl.paused && videoEl.duration) {
      seekEl.value = Math.round((videoEl.currentTime / videoEl.duration) * 100);
      timeEl.textContent = `${fmt(videoEl.currentTime)} / ${fmt(videoEl.duration)}`;
    }
    animId = requestAnimationFrame(renderLoop);
  }
  animId = requestAnimationFrame(renderLoop);

  playBtn.onclick = () => {
    playing = !playing;
    playBtn.innerHTML = playing ? `${SF.pause(13)} Pause` : `${SF.play(13)} Play`;
    if (mode === "file") {
      if (playing) videoEl.play();
      else videoEl.pause();
    }
  };
  container.querySelector("#vp-speed").onchange = (e) => {
    speed = Number(e.target.value);
    videoEl.playbackRate = speed;
  };
  seekEl.oninput = (e) => {
    const pct = Number(e.target.value) / 100;
    if (mode === "demo") demoTime = pct * demoDuration;
    else if (videoEl.duration) videoEl.currentTime = pct * videoEl.duration;
  };
  container.querySelector("#vp-mute").onclick = (e) => {
    videoEl.muted = !videoEl.muted;
    e.target.innerHTML = videoEl.muted ? SF.mute(14) : SF.volume(14);
  };
  container.querySelector("#vp-pip").onclick = async () => {
    if (mode === "file" && document.pictureInPictureEnabled) {
      try {
        await videoEl.requestPictureInPicture();
      } catch {}
    }
  };
  container.querySelector("#vp-full").onclick = () => {
    container.querySelector("#vp-stage").requestFullscreen?.();
  };

  return () => cancelAnimationFrame(animId);
}

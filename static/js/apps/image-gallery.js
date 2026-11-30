/**
 * CONNECT OS — Image Gallery (Photos, Lightbox, Zoom, Rotate, Slideshow, Set Wallpaper)
 */
import { apiRequest } from "../api.js";
import { osState, pushNotification } from "../state.js";
import { updatePreference } from "../desktop.js";

const CURATED_ART = [
  {
    id: "art-1",
    name: "Aurora Connect Prism",
    album: "Wallpapers",
    src: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#090d16"/><stop offset="50%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#a855f7"/></linearGradient></defs><rect width="800" height="500" fill="url(#a)"/><circle cx="240" cy="180" r="130" fill="#38bdf8" opacity="0.35"/><circle cx="560" cy="340" r="160" fill="#f472b6" opacity="0.3"/></svg>'),
  },
  {
    id: "art-2",
    name: "Solar Horizon Peaks",
    album: "Wallpapers",
    src: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7c2d12"/><stop offset="55%" stop-color="#ea580c"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="800" height="500" fill="url(#b)"/><circle cx="400" cy="210" r="95" fill="#fde047" opacity="0.7"/><polygon points="0,500 240,250 480,500" fill="#1e1b4b" opacity="0.85"/><polygon points="280,500 560,220 800,500" fill="#0f172a" opacity="0.9"/></svg>'),
  },
  {
    id: "art-3",
    name: "Emerald Glass",
    album: "Wallpapers",
    src: "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#022c22"/><stop offset="50%" stop-color="#0d9488"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient></defs><rect width="800" height="500" fill="url(#c)"/><rect x="180" y="90" width="440" height="320" rx="40" fill="#fff" opacity="0.1"/></svg>'),
  },
];

export function mountImageGallery(container, _winObj, launchArgs = {}) {
  let album = "All";
  let images = [];
  let activeIdx = -1;
  let zoom = 1;
  let rotation = 0;
  let slideshowTimer = null;

  container.innerHTML = `
    <div class="app-shell">
      <div class="app-toolbar">
        <div class="d-flex gap-2">
          <button class="cos-btn-ghost active" data-album="All">All Photos</button>
          <button class="cos-btn-ghost" data-album="Uploads">Cloud Uploads</button>
          <button class="cos-btn-ghost" data-album="Wallpapers">Wallpapers</button>
        </div>
        <div class="d-flex gap-2">
          <button class="cos-btn-ghost" id="ig-slideshow">▶ Slideshow</button>
        </div>
      </div>
      <div class="app-body-scroll position-relative" id="ig-grid-wrap"></div>
      <div id="ig-lightbox" class="hidden position-absolute inset-0 d-flex flex-column" style="inset:0;background:rgba(6,10,19,0.95);z-index:20">
        <div class="app-toolbar">
          <button class="cos-btn-ghost" id="ig-lb-close">&larr; Back to Grid</button>
          <span class="small fw-semibold" id="ig-lb-name"></span>
          <div class="d-flex gap-1">
            <button class="cos-btn-ghost" id="ig-zoom-out">-</button>
            <button class="cos-btn-ghost" id="ig-zoom-in">+</button>
            <button class="cos-btn-ghost" id="ig-rotate">↻</button>
            <button class="cos-btn-primary btn-sm" id="ig-set-wp">Set Wallpaper</button>
          </div>
        </div>
        <div class="flex-1 d-flex align-items-center justify-content-center overflow-hidden p-3" style="flex:1">
          <img id="ig-lb-img" alt="Preview" style="max-width:95%;max-height:95%;transition:transform 0.2s ease" />
        </div>
      </div>
    </div>
  `;

  const gridWrap = container.querySelector("#ig-grid-wrap");
  const lightbox = container.querySelector("#ig-lightbox");
  const lbImg = container.querySelector("#ig-lb-img");
  const lbName = container.querySelector("#ig-lb-name");

  async function loadImages() {
    const cloudImgs = osState.filesCache.filter((f) => !f.is_trashed && f.mime_type?.startsWith("image/"));
    const loadedCloud = [];
    for (const f of cloudImgs) {
      try {
        const res = await apiRequest(`/api/files/${f.id}`, { cacheStore: "files", cacheKey: `file_${f.id}` });
        const full = res.file || f;
        const src =
          full.mime_type === "image/svg+xml" && !full.is_base64
            ? `data:image/svg+xml;utf8,${encodeURIComponent(full.content || "")}`
            : `data:${full.mime_type};base64,${full.content || ""}`;
        loadedCloud.push({ id: full.id, name: full.name, album: "Uploads", src });
      } catch {}
    }
    images = [...loadedCloud, ...CURATED_ART];
    renderGrid();
    if (launchArgs.fileId) {
      const idx = images.findIndex((i) => i.id === launchArgs.fileId);
      if (idx !== -1) openLightbox(idx);
    }
  }

  function filtered() {
    return album === "All" ? images : images.filter((i) => i.album === album);
  }

  function renderGrid() {
    const list = filtered();
    gridWrap.innerHTML = `<div class="gallery-grid">${list
      .map(
        (img, idx) => `
      <div class="gallery-thumb" data-gidx="${idx}">
        <img src="${img.src}" alt="${img.name}" />
        <div class="p-2 small text-truncate">${img.name}</div>
      </div>`
      )
      .join("")}</div>`;
    gridWrap.querySelectorAll("[data-gidx]").forEach((el) => {
      el.onclick = () => openLightbox(Number(el.dataset.gidx));
    });
  }

  function openLightbox(idx) {
    const list = filtered();
    if (!list[idx]) return;
    activeIdx = idx;
    zoom = 1;
    rotation = 0;
    lbImg.src = list[idx].src;
    lbName.textContent = list[idx].name;
    lbImg.style.transform = "scale(1) rotate(0deg)";
    lightbox.classList.remove("hidden");
  }

  const updateTransform = () => {
    lbImg.style.transform = `scale(${zoom}) rotate(${rotation}deg)`;
  };

  container.querySelectorAll("[data-album]").forEach((b) => {
    b.onclick = () => {
      container.querySelectorAll("[data-album]").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      album = b.dataset.album;
      renderGrid();
    };
  });

  container.querySelector("#ig-lb-close").onclick = () => {
    clearInterval(slideshowTimer);
    slideshowTimer = null;
    lightbox.classList.add("hidden");
  };
  container.querySelector("#ig-zoom-in").onclick = () => { zoom = Math.min(3, zoom + 0.25); updateTransform(); };
  container.querySelector("#ig-zoom-out").onclick = () => { zoom = Math.max(0.4, zoom - 0.25); updateTransform(); };
  container.querySelector("#ig-rotate").onclick = () => { rotation = (rotation + 90) % 360; updateTransform(); };
  container.querySelector("#ig-set-wp").onclick = async () => {
    const item = filtered()[activeIdx];
    if (!item) return;
    await updatePreference({ wallpaper: "custom", custom_wallpaper: item.src });
    pushNotification({ title: "Wallpaper Updated", body: `Desktop wallpaper set to "${item.name}".`, app: "Image Gallery" });
  };
  container.querySelector("#ig-slideshow").onclick = () => {
    const list = filtered();
    if (list.length === 0) return;
    openLightbox(0);
    clearInterval(slideshowTimer);
    slideshowTimer = setInterval(() => {
      openLightbox((activeIdx + 1) % list.length);
    }, 3000);
  };

  loadImages();
  return () => clearInterval(slideshowTimer);
}

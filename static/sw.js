const CACHE_NAME = "connect-os-v2.1.0";
const APP_SHELL_URLS = [
  "/",
  "/manifest.webmanifest",
  "/static/icons/connect-logo.svg",
  "/static/vendor/bootstrap.min.css",
  "/static/vendor/bootstrap.bundle.min.js",
  "/static/css/os-core.css",
  "/static/css/desktop.css",
  "/static/css/apps.css",
  "/static/js/main.js",
  "/static/js/sf-icons.js",
  "/static/js/storage.js",
  "/static/js/api.js",
  "/static/js/audio-fx.js",
  "/static/js/state.js",
  "/static/js/window-manager.js",
  "/static/js/desktop.js",
  "/static/js/menubar.js",
  "/static/js/dock.js",
  "/static/js/spotlight.js",
  "/static/js/shortcuts.js",
  "/static/js/apps/registry.js",
  "/static/js/apps/file-manager.js",
  "/static/js/apps/web-browser.js",
  "/static/js/apps/ai-assistant.js",
  "/static/js/apps/music-player.js",
  "/static/js/apps/video-player.js",
  "/static/js/apps/image-gallery.js",
  "/static/js/apps/notes.js",
  "/static/js/apps/text-editor.js",
  "/static/js/apps/calculator.js",
  "/static/js/apps/calendar.js",
  "/static/js/apps/clock.js",
  "/static/js/apps/terminal.js",
  "/static/js/apps/app-store.js",
  "/static/js/apps/settings.js",
  "/static/js/apps/task-manager.js",
  "/static/js/apps/mini-apps.js",
  "/static/js/apps/apk-installer.js",
  "/static/js/apps/games-arcade.js",
  "/static/js/apps/stickies.js",
  "/static/js/apps/voice-memos.js",
  "/static/js/apps/reminders.js",
  "/static/js/apps/console.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never intercept non-GET or API requests in SW (API offline caching handled via IndexedDB)
  if (request.method !== "GET" || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((networkResp) => {
          if (networkResp && networkResp.status === 200 && url.origin === self.location.origin) {
            const clone = networkResp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResp;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

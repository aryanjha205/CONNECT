/**
 * CONNECT OS — Main Entry Point & Lifecycle Orchestrator
 */
import { apiRequest, getToken, setToken, flushOfflineQueue } from "./api.js";
import { idbSet, idbGet } from "./storage.js";
import { osState, emit, pushNotification } from "./state.js";
import { audioFX } from "./audio-fx.js";
import { initDesktop, applyPreferencesToDOM } from "./desktop.js";
import { initMenuBar } from "./menubar.js";
import { initDock } from "./dock.js";
import { initSpotlight } from "./spotlight.js";
import { initShortcuts } from "./shortcuts.js";
import { closeWindow } from "./window-manager.js";

let osInitialized = false;
let alarmInterval = null;
let lastFiredAlarmKey = "";

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  window.deferredPWAPrompt = e;
});

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

async function runBootAnimation() {
  const bootEl = document.getElementById("boot-screen");
  const bar = document.getElementById("boot-progress-bar");
  const status = document.getElementById("boot-status-text");
  bootEl.classList.remove("hidden", "fade-out");
  bar.style.width = "0%";

  const steps = [
    [22, "Mounting CONNECT WebCore..."],
    [52, "Initializing IndexedDB & Offline Cache..."],
    [80, "Connecting to Cloud Services..."],
    [100, "Ready."],
  ];

  for (const [pct, msg] of steps) {
    bar.style.width = `${pct}%`;
    status.textContent = msg;
    await new Promise((r) => setTimeout(r, 280));
  }
  bootEl.classList.add("fade-out");
  setTimeout(() => bootEl.classList.add("hidden"), 620);
}

function showAuthScreen() {
  document.getElementById("desktop-shell").classList.add("hidden");
  document.getElementById("lock-screen").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
}

function showLockScreen() {
  if (!osState.user) return showAuthScreen();
  const lockEl = document.getElementById("lock-screen");
  const avatar = document.getElementById("lock-avatar");
  const name = document.getElementById("lock-display-name");
  const err = document.getElementById("lock-error");
  const input = document.getElementById("lock-password-input");

  avatar.textContent = (osState.user.display_name || osState.user.username || "U")[0].toUpperCase();
  name.textContent = osState.user.display_name || osState.user.username;
  err.classList.add("hidden");
  input.value = "";
  lockEl.classList.remove("hidden");
  setTimeout(() => input.focus(), 50);
}

async function enterDesktop(user, preferences) {
  osState.user = user;
  if (preferences) {
    Object.assign(osState.preferences, preferences);
  }
  await idbSet("meta", "session_user", user);
  await idbSet("preferences", "user_prefs", osState.preferences);

  audioFX.setVolume(osState.preferences.volume ?? 75);
  audioFX.setSoundEffects(osState.preferences.sound_effects !== false);

  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("lock-screen").classList.add("hidden");
  document.getElementById("desktop-shell").classList.remove("hidden");

  await preloadWorkspaceData();

  if (!osInitialized) {
    initDesktop();
    initMenuBar({
      onLock: showLockScreen,
      onLogout: handleLogout,
      onReplayBoot: runBootAnimation,
    });
    initDock();
    initSpotlight();
    initShortcuts({ onLock: showLockScreen });
    osInitialized = true;
  } else {
    applyPreferencesToDOM();
    emit("preferences:changed", osState.preferences);
  }

  startAlarmWatcher();
  audioFX.playBootChime();
}

async function preloadWorkspaceData() {
  try {
    const [filesRes, notesRes, eventsRes, alarmsRes] = await Promise.allSettled([
      apiRequest("/api/files?all=true", { cacheStore: "files", cacheKey: "all_files" }),
      apiRequest("/api/notes", { cacheStore: "notes", cacheKey: "all_notes" }),
      apiRequest("/api/calendar/events", { cacheStore: "events", cacheKey: "all_events" }),
      apiRequest("/api/alarms"),
    ]);
    if (filesRes.status === "fulfilled") osState.filesCache = filesRes.value.files || [];
    if (notesRes.status === "fulfilled") osState.notesCache = notesRes.value.notes || [];
    if (eventsRes.status === "fulfilled") osState.eventsCache = eventsRes.value.events || [];
    if (alarmsRes.status === "fulfilled") osState.alarmsCache = alarmsRes.value.alarms || [];
    emit("files:changed");
    emit("notes:changed");
    emit("events:changed");
  } catch {}
}

function startAlarmWatcher() {
  clearInterval(alarmInterval);
  alarmInterval = setInterval(() => {
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const key = `${now.toDateString()}_${hhmm}`;
    if (key === lastFiredAlarmKey) return;
    const match = (osState.alarmsCache || []).find((a) => a.enabled && a.time === hhmm);
    if (match) {
      lastFiredAlarmKey = key;
      audioFX.playAlarm();
      pushNotification({ title: "Alarm", body: `${match.label} (${match.time})`, app: "Clock" });
    }
  }, 15000);
}

async function handleLogout() {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {}
  setToken("");
  osState.user = null;
  [...osState.windows].forEach((w) => closeWindow(w.id));
  clearInterval(alarmInterval);
  showAuthScreen();
}

function setupAuthUI() {
  const tabs = document.querySelectorAll("[data-auth-tab]");
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  const errBox = document.getElementById("auth-error-box");

  const showErr = (msg) => {
    if (!msg) errBox.classList.add("hidden");
    else {
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
    }
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      showErr("");
      const mode = tab.dataset.authTab;
      loginForm.classList.toggle("hidden", mode !== "login");
      regForm.classList.toggle("hidden", mode !== "register");
    });
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showErr("");
    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    try {
      const res = await apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: document.getElementById("login-identifier").value.trim(),
          password: document.getElementById("login-password").value,
        }),
      });
      setToken(res.token);
      await enterDesktop(res.user, res.preferences);
    } catch (err) {
      showErr(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showErr("");
    const btn = document.getElementById("register-submit-btn");
    btn.disabled = true;
    try {
      const res = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: document.getElementById("reg-username").value.trim(),
          display_name: document.getElementById("reg-display").value.trim(),
          email: document.getElementById("reg-email").value.trim(),
          password: document.getElementById("reg-password").value,
        }),
      });
      setToken(res.token);
      await enterDesktop(res.user, res.preferences);
    } catch (err) {
      showErr(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // Lock screen unlock & switch user
  document.getElementById("lock-unlock-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = document.getElementById("lock-password-input").value;
    const lockErr = document.getElementById("lock-error");
    lockErr.classList.add("hidden");
    try {
      await apiRequest("/api/auth/verify-password", {
        method: "POST",
        body: JSON.stringify({ password: pw }),
      });
      document.getElementById("lock-screen").classList.add("hidden");
      audioFX.playNotify();
    } catch (err) {
      lockErr.textContent = err.message || "Incorrect password.";
      lockErr.classList.remove("hidden");
    }
  });

  document.getElementById("lock-switch-user-btn").addEventListener("click", handleLogout);

  // Auth & lock live clocks
  setInterval(() => {
    const now = new Date();
    const t = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const d = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    const ac = document.getElementById("auth-live-clock");
    const lt = document.getElementById("lock-time");
    const ld = document.getElementById("lock-date");
    if (ac) ac.textContent = t;
    if (lt) lt.textContent = t;
    if (ld) ld.textContent = d;
  }, 1000);
}

window.addEventListener("online", async () => {
  const synced = await flushOfflineQueue();
  if (synced > 0) {
    pushNotification({ title: "Back Online", body: `Synced ${synced} offline change(s) to MongoDB Atlas.`, app: "System" });
  }
});

window.addEventListener("offline", () => {
  pushNotification({ title: "Offline Mode", body: "Working from local IndexedDB cache. Changes will sync when reconnected.", app: "System" });
});

async function bootstrap() {
  registerServiceWorker();
  setupAuthUI();
  await runBootAnimation();

  const token = getToken();
  if (!token) {
    showAuthScreen();
    return;
  }

  try {
    const data = await apiRequest("/api/auth/me");
    await enterDesktop(data.user, data.preferences);
  } catch (err) {
    if (!navigator.onLine) {
      const cachedUser = await idbGet("meta", "session_user");
      const cachedPrefs = await idbGet("preferences", "user_prefs");
      if (cachedUser) {
        await enterDesktop(cachedUser, cachedPrefs);
        return;
      }
    }
    setToken("");
    showAuthScreen();
  }
}

bootstrap();

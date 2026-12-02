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
let idleInterval = null;
let idleWatcherBound = false;
let lastActivityTs = Date.now();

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
  bootEl.classList.remove("hidden", "fade-out");
  bar.style.width = "0%";

  for (const pct of [20, 48, 78, 100]) {
    bar.style.width = `${pct}%`;
    await new Promise((r) => setTimeout(r, 270));
  }
  bootEl.classList.add("fade-out");
  setTimeout(() => bootEl.classList.add("hidden"), 560);
}

const LAST_USER_KEY = "connect_os_last_user";

function _renderLoginUserState(forceManual = false) {
  const avatarEl = document.getElementById("mac-login-avatar");
  const titleEl = document.getElementById("mac-login-display-name");
  const idWrap = document.getElementById("mac-identifier-wrap");
  const idInput = document.getElementById("login-identifier");
  const switchBtn = document.getElementById("mac-switch-user-btn");

  let remembered = null;
  if (!forceManual) {
    try {
      remembered = JSON.parse(localStorage.getItem(LAST_USER_KEY) || "null");
    } catch {
      remembered = null;
    }
  }

  if (remembered && remembered.username) {
    const label = remembered.display_name || remembered.username;
    avatarEl.textContent = label[0].toUpperCase();
    avatarEl.style.background = "linear-gradient(135deg, #38bdf8, #818cf8)";
    titleEl.textContent = label;
    idInput.value = remembered.username;
    idWrap.classList.add("hidden");
    switchBtn.classList.remove("hidden");
    setTimeout(() => document.getElementById("login-password")?.focus(), 40);
  } else {
    avatarEl.innerHTML = `<svg viewBox="0 0 64 64" width="46" height="46" fill="none"><circle cx="32" cy="24" r="11" fill="rgba(255,255,255,0.92)"/><path d="M13 52c2-10 10-16 19-16s17 6 19 16" fill="rgba(255,255,255,0.92)"/></svg>`;
    avatarEl.style.background = "";
    titleEl.textContent = "Sign In to Mac";
    idInput.value = "";
    idWrap.classList.remove("hidden");
    switchBtn.classList.add("hidden");
    setTimeout(() => idInput?.focus(), 40);
  }
}

function showAuthScreen(startInSetup = false) {
  document.getElementById("desktop-shell").classList.add("hidden");
  document.getElementById("lock-screen").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  document.getElementById("mac-login-view").classList.toggle("hidden", startInSetup);
  document.getElementById("mac-setup-view").classList.toggle("hidden", !startInSetup);
  if (!startInSetup) _renderLoginUserState(false);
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
  localStorage.setItem(
    LAST_USER_KEY,
    JSON.stringify({ username: user.username, display_name: user.display_name })
  );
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
  startIdleAutoLockWatcher();
  audioFX.playBootChime();
}

async function preloadWorkspaceData() {
  try {
    const [filesRes, notesRes, eventsRes, alarmsRes, apksRes] = await Promise.allSettled([
      apiRequest("/api/files?all=true", { cacheStore: "files", cacheKey: "all_files" }),
      apiRequest("/api/notes", { cacheStore: "notes", cacheKey: "all_notes" }),
      apiRequest("/api/calendar/events", { cacheStore: "events", cacheKey: "all_events" }),
      apiRequest("/api/alarms"),
      apiRequest("/api/apk/installed"),
    ]);
    if (filesRes.status === "fulfilled") osState.filesCache = filesRes.value.files || [];
    if (notesRes.status === "fulfilled") osState.notesCache = notesRes.value.notes || [];
    if (eventsRes.status === "fulfilled") osState.eventsCache = eventsRes.value.events || [];
    if (alarmsRes.status === "fulfilled") osState.alarmsCache = alarmsRes.value.alarms || [];
    if (apksRes.status === "fulfilled") osState.installedApks = apksRes.value.apks || [];
    emit("files:changed");
    emit("notes:changed");
    emit("events:changed");
    emit("apks:changed");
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

function startIdleAutoLockWatcher() {
  lastActivityTs = Date.now();
  if (!idleWatcherBound) {
    idleWatcherBound = true;
    const bump = () => {
      lastActivityTs = Date.now();
    };
    ["mousemove", "mousedown", "keydown", "touchstart"].forEach((ev) =>
      document.addEventListener(ev, bump, { passive: true })
    );
  }
  clearInterval(idleInterval);
  idleInterval = setInterval(() => {
    const mins = Number(osState.preferences.auto_lock_minutes || 0);
    if (!mins || !osState.user) return;
    const lockVisible = !document.getElementById("lock-screen")?.classList.contains("hidden");
    const authVisible = !document.getElementById("auth-screen")?.classList.contains("hidden");
    if (lockVisible || authVisible) return;
    if (Date.now() - lastActivityTs >= mins * 60000) {
      lastActivityTs = Date.now();
      showLockScreen();
    }
  }, 10000);
}

async function handleLogout() {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {}
  setToken("");
  osState.user = null;
  [...osState.windows].forEach((w) => closeWindow(w.id));
  clearInterval(alarmInterval);
  clearInterval(idleInterval);
  showAuthScreen();
}

function setupAuthUI() {
  const loginView = document.getElementById("mac-login-view");
  const setupView = document.getElementById("mac-setup-view");
  const step1 = document.getElementById("setup-step-1");
  const step2 = document.getElementById("setup-step-2");
  const loginForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  const errBox = document.getElementById("auth-error-box");
  const setupErrBox = document.getElementById("setup-error-box");
  let chosenSetupTheme = "dark";

  const showErr = (msg) => {
    if (!msg) errBox.classList.add("hidden");
    else {
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
      loginForm.classList.remove("mac-shake");
      void loginForm.offsetWidth;
      loginForm.classList.add("mac-shake");
    }
  };

  const showSetupErr = (msg) => {
    if (!msg) setupErrBox.classList.add("hidden");
    else {
      setupErrBox.textContent = msg;
      setupErrBox.classList.remove("hidden");
    }
  };

  document.getElementById("mac-switch-user-btn")?.addEventListener("click", () => {
    showErr("");
    _renderLoginUserState(true);
  });

  document.getElementById("mac-open-setup-btn")?.addEventListener("click", () => {
    showErr("");
    showSetupErr("");
    loginView.classList.add("hidden");
    setupView.classList.remove("hidden");
    step1.classList.remove("hidden");
    step2.classList.add("hidden");
  });

  document.getElementById("mac-replay-boot-btn")?.addEventListener("click", async () => {
    await runBootAnimation();
  });

  document.getElementById("setup-back-to-login-1")?.addEventListener("click", () => {
    setupView.classList.add("hidden");
    loginView.classList.remove("hidden");
    _renderLoginUserState(false);
  });

  document.getElementById("setup-next-step-btn")?.addEventListener("click", () => {
    step1.classList.add("hidden");
    step2.classList.remove("hidden");
    setTimeout(() => document.getElementById("reg-display")?.focus(), 40);
  });

  document.getElementById("setup-prev-step-btn")?.addEventListener("click", () => {
    showSetupErr("");
    step2.classList.add("hidden");
    step1.classList.remove("hidden");
  });

  document.querySelectorAll("[data-setup-theme]").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll("[data-setup-theme]").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      chosenSetupTheme = card.dataset.setupTheme;
    });
  });

  // Auto-derive Account Name from Full Name like macOS Setup Assistant
  const fullNameEl = document.getElementById("reg-display");
  const accountNameEl = document.getElementById("reg-username");
  let accountManuallyEdited = false;
  accountNameEl?.addEventListener("input", () => {
    accountManuallyEdited = accountNameEl.value.trim().length > 0;
  });
  fullNameEl?.addEventListener("input", () => {
    if (!accountManuallyEdited && accountNameEl) {
      accountNameEl.value = fullNameEl.value
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 24);
    }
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
      document.getElementById("login-password").value = "";
      await enterDesktop(res.user, res.preferences);
    } catch (err) {
      showErr(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  regForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    showSetupErr("");
    const pw = document.getElementById("reg-password").value;
    const confirmPw = document.getElementById("reg-password-confirm").value;
    if (pw !== confirmPw) {
      showSetupErr("Passwords do not match. Please verify both fields.");
      return;
    }
    const btn = document.getElementById("register-submit-btn");
    btn.disabled = true;
    btn.textContent = "Setting up your Mac...";
    try {
      const res = await apiRequest("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          username: document.getElementById("reg-username").value.trim(),
          display_name: document.getElementById("reg-display").value.trim(),
          email: document.getElementById("reg-email").value.trim(),
          password: pw,
        }),
      });
      setToken(res.token);
      if (chosenSetupTheme && chosenSetupTheme !== "dark") {
        await apiRequest("/api/preferences", {
          method: "PUT",
          body: JSON.stringify({ theme: chosenSetupTheme }),
        }).catch(() => {});
        res.preferences.theme = chosenSetupTheme;
      }
      await enterDesktop(res.user, res.preferences);
    } catch (err) {
      showSetupErr(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Create Account";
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
  const syncAuthClock = () => {
    const now = new Date();
    const tShort = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const t12 = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const dLong = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    const ac = document.getElementById("auth-live-clock");
    const ab = document.getElementById("auth-time-big");
    const ad = document.getElementById("auth-date-big");
    const lt = document.getElementById("lock-time");
    const ld = document.getElementById("lock-date");
    if (ac) ac.textContent = t12;
    if (ab) ab.textContent = tShort;
    if (ad) ad.textContent = dLong;
    if (lt) lt.textContent = tShort;
    if (ld) ld.textContent = dLong;
  };
  syncAuthClock();
  setInterval(syncAuthClock, 1000);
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

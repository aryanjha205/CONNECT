/**
 * CONNECT OS — Central Reactive State & Event Bus
 */
const listeners = new Map();

export const osState = {
  user: null,
  preferences: {
    theme: "dark",
    accent_color: "#0A84FF",
    wallpaper: "aurora-connect",
    custom_wallpaper: "",
    glass_opacity: 0.72,
    reduced_motion: false,
    reduce_transparency: false,
    high_contrast: false,
    font_scale: 100,
    auto_lock_minutes: 0,
    brightness: 100,
    night_shift: false,
    volume: 75,
    sound_effects: true,
    wifi_enabled: true,
    bluetooth_enabled: false,
    dnd_enabled: false,
    dock_size: 48,
    dock_magnification: true,
    show_desktop_widgets: false,
    show_desktop_icons: true,
    widgets: ["clock", "weather", "quick-note", "music"],
    installed_apps: [],
    spaces_count: 3,
    avatar: "aurora-1",
  },
  currentSpace: 1,
  windows: [],
  activeWindowId: null,
  notifications: [
    {
      id: "welcome-notif",
      title: "macOS Ready",
      body: "Welcome back! Your cloud workspace is synced with MongoDB Atlas.",
      app: "System",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ],
  filesCache: [],
  notesCache: [],
  eventsCache: [],
  alarmsCache: [],
  installedApks: [],
  clipboardHistory: [],
  systemLogs: [
    {
      ts: new Date().toLocaleTimeString(),
      category: "System",
      message: "macOS WebCore kernel initialized.",
    },
  ],
  nowPlaying: {
    title: "Aurora Drift",
    artist: "CONNECT Synth",
    playing: false,
  },
  bootTime: Date.now(),
};

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

export function emit(event, payload) {
  const set = listeners.get(event);
  if (!set) return;
  set.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error(`Event error [${event}]:`, err);
    }
  });
}

export function pushNotification({ title, body, app = "System", silent = false }) {
  const notif = {
    id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    body,
    app,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
  osState.notifications.unshift(notif);
  if (osState.notifications.length > 40) osState.notifications.length = 40;
  emit("notifications:changed", notif);
  if (!osState.preferences.dnd_enabled && !silent) {
    emit("toast:show", notif);
  }
  logOSEvent(app, `${title}: ${body}`);
}

export function logOSEvent(category, message) {
  osState.systemLogs.unshift({
    ts: new Date().toLocaleTimeString(),
    category,
    message,
  });
  if (osState.systemLogs.length > 200) osState.systemLogs.length = 200;
  emit("logs:changed");
}

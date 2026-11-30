/**
 * CONNECT OS — Application Registry & Launcher
 */
import { openWindow } from "../window-manager.js";
import { mountFileManager } from "./file-manager.js";
import { mountWebBrowser } from "./web-browser.js";
import { mountAIAssistant } from "./ai-assistant.js";
import { mountMusicPlayer } from "./music-player.js";
import { mountVideoPlayer } from "./video-player.js";
import { mountImageGallery } from "./image-gallery.js";
import { mountNotes } from "./notes.js";
import { mountTextEditor } from "./text-editor.js";
import { mountCalculator } from "./calculator.js";
import { mountCalendar } from "./calendar.js";
import { mountClock } from "./clock.js";
import { mountTerminal } from "./terminal.js";
import { mountAppStore } from "./app-store.js";
import { mountSettings } from "./settings.js";
import { mountTaskManager } from "./task-manager.js";
import { mountMiniApp } from "./mini-apps.js";

const svg = (inner) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const CORE_APPS = [
  {
    id: "file-manager",
    name: "File Manager",
    tagline: "Browse cloud files & folders",
    keywords: "finder files folders upload download",
    color: "linear-gradient(135deg,#38bdf8,#2563eb)",
    iconSvg: svg('<path d="M3 7a2 2 0 012-2h5l2 2h7a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/>'),
    defaultWidth: 880,
    defaultHeight: 540,
    allowMultiple: true,
    dock: true,
    mount: mountFileManager,
  },
  {
    id: "web-browser",
    name: "Connect Surf",
    tagline: "Tabbed web browser & reader",
    keywords: "safari internet web browser url",
    color: "linear-gradient(135deg,#0ea5e9,#6366f1)",
    iconSvg: svg('<circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" fill="#fff"/>'),
    defaultWidth: 940,
    defaultHeight: 580,
    allowMultiple: true,
    dock: true,
    mount: mountWebBrowser,
  },
  {
    id: "ai-assistant",
    name: "Connect AI",
    tagline: "Smart OS assistant & summarizer",
    keywords: "ai assistant chat gpt gemini help",
    color: "linear-gradient(135deg,#7c3aed,#ec4899)",
    iconSvg: svg('<path d="M12 3l2.2 5.3L19.5 10.5l-5.3 2.2L12 18l-2.2-5.3L4.5 10.5l5.3-2.2z"/><circle cx="19" cy="18" r="1.5" fill="#fff"/>'),
    defaultWidth: 780,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountAIAssistant,
  },
  {
    id: "notes",
    name: "Notes",
    tagline: "Rich cloud-synced notes",
    keywords: "notes memo checklist writing",
    color: "linear-gradient(135deg,#fbbf24,#f59e0b)",
    iconSvg: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
    defaultWidth: 820,
    defaultHeight: 520,
    allowMultiple: false,
    dock: true,
    mount: mountNotes,
  },
  {
    id: "text-editor",
    name: "Text Editor",
    tagline: "Code & markdown editor",
    keywords: "textedit code editor python json markdown",
    color: "linear-gradient(135deg,#64748b,#334155)",
    iconSvg: svg('<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><polyline points="14 3 14 9 20 9"/><path d="M9 14h6M9 17h4"/>'),
    defaultWidth: 820,
    defaultHeight: 540,
    allowMultiple: true,
    dock: true,
    mount: mountTextEditor,
  },
  {
    id: "music-player",
    name: "Music Player",
    tagline: "Audio & Web Audio visualizer",
    keywords: "music audio player songs",
    color: "linear-gradient(135deg,#f43f5e,#e11d48)",
    iconSvg: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    dock: true,
    mount: mountMusicPlayer,
  },
  {
    id: "video-player",
    name: "Video Player",
    tagline: "Media & cinema playback",
    keywords: "video movie cinema mp4 player",
    color: "linear-gradient(135deg,#6366f1,#4338ca)",
    iconSvg: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 16 12 10 15 10 9" fill="#fff"/>'),
    defaultWidth: 800,
    defaultHeight: 520,
    allowMultiple: false,
    dock: true,
    mount: mountVideoPlayer,
  },
  {
    id: "image-gallery",
    name: "Image Gallery",
    tagline: "Photos & wallpaper studio",
    keywords: "photos images gallery pictures",
    color: "linear-gradient(135deg,#ec4899,#f97316)",
    iconSvg: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5" fill="#fff"/><path d="M21 16l-5-5L5 20"/>'),
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountImageGallery,
  },
  {
    id: "calculator",
    name: "Calculator",
    tagline: "Standard & scientific math",
    keywords: "calculator math compute",
    color: "linear-gradient(135deg,#fb923c,#ea580c)",
    iconSvg: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>'),
    defaultWidth: 370,
    defaultHeight: 520,
    allowMultiple: false,
    dock: true,
    mount: mountCalculator,
  },
  {
    id: "calendar",
    name: "Calendar",
    tagline: "Events & schedule planner",
    keywords: "calendar schedule events date",
    color: "linear-gradient(135deg,#ef4444,#b91c1c)",
    iconSvg: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountCalendar,
  },
  {
    id: "clock",
    name: "Clock",
    tagline: "World clock, alarms & timer",
    keywords: "clock alarm timer stopwatch world",
    color: "linear-gradient(135deg,#334155,#0f172a)",
    iconSvg: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    defaultWidth: 680,
    defaultHeight: 480,
    allowMultiple: false,
    dock: true,
    mount: mountClock,
  },
  {
    id: "terminal",
    name: "Terminal",
    tagline: "Cloud filesystem shell",
    keywords: "terminal bash shell cli console",
    color: "linear-gradient(135deg,#1e293b,#020617)",
    iconSvg: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l4 3-4 3M13 16h4"/>'),
    defaultWidth: 760,
    defaultHeight: 480,
    allowMultiple: true,
    dock: true,
    mount: mountTerminal,
  },
  {
    id: "app-store",
    name: "App Store",
    tagline: "Discover & install apps",
    keywords: "store apps install download",
    color: "linear-gradient(135deg,#2563eb,#06b6d4)",
    iconSvg: svg('<path d="M6 19L12 5l6 14M8.5 14h7"/>'),
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountAppStore,
  },
  {
    id: "settings",
    name: "Settings",
    tagline: "Personalize CONNECT OS",
    keywords: "settings preferences theme wallpaper account",
    color: "linear-gradient(135deg,#64748b,#475569)",
    iconSvg: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 01-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 01-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 012.8-2.8l.1.1a1.7 1.7 0 001.8.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 012.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v.1a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountSettings,
  },
  {
    id: "task-manager",
    name: "Task Manager",
    tagline: "Activity Monitor & processes",
    keywords: "task manager activity monitor cpu memory processes",
    color: "linear-gradient(135deg,#10b981,#047857)",
    iconSvg: svg('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'),
    defaultWidth: 760,
    defaultHeight: 500,
    allowMultiple: false,
    dock: true,
    mount: mountTaskManager,
  },
];

export const STORE_EXTRA_APPS = [
  {
    id: "kanban-board",
    name: "Connect Kanban",
    tagline: "Visual task boards & sprint columns",
    keywords: "kanban board tasks todo",
    color: "linear-gradient(135deg,#6366f1,#4f46e5)",
    iconSvg: svg('<rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="11" rx="1"/><rect x="16" y="4" width="4" height="14" rx="1"/>'),
    defaultWidth: 780,
    defaultHeight: 500,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("kanban-board", el, win),
  },
  {
    id: "sketch-pad",
    name: "Connect Sketch",
    tagline: "HTML5 canvas drawing studio",
    keywords: "draw paint sketch canvas",
    color: "linear-gradient(135deg,#ec4899,#db2777)",
    iconSvg: svg('<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>'),
    defaultWidth: 780,
    defaultHeight: 520,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("sketch-pad", el, win),
  },
  {
    id: "pomodoro-focus",
    name: "Focus Timer",
    tagline: "Pomodoro intervals & chimes",
    keywords: "pomodoro focus timer study",
    color: "linear-gradient(135deg,#f59e0b,#d97706)",
    iconSvg: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 3h6"/>'),
    defaultWidth: 460,
    defaultHeight: 460,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("pomodoro-focus", el, win),
  },
  {
    id: "weather-pro",
    name: "Connect Weather",
    tagline: "Live city weather forecasts",
    keywords: "weather forecast temperature",
    color: "linear-gradient(135deg,#0ea5e9,#0284c7)",
    iconSvg: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2"/>'),
    defaultWidth: 640,
    defaultHeight: 460,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("weather-pro", el, win),
  },
  {
    id: "json-studio",
    name: "JSON Studio",
    tagline: "Format & validate JSON",
    keywords: "json format validator developer",
    color: "linear-gradient(135deg,#10b981,#059669)",
    iconSvg: svg('<path d="M8 4H6a2 2 0 00-2 2v4a2 2 0 01-2 2 2 2 0 012 2v4a2 2 0 002 2h2M16 4h2a2 2 0 012 2v4a2 2 0 002 2 2 2 0 00-2 2v4a2 2 0 01-2 2h-2"/>'),
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("json-studio", el, win),
  },
];

export function getAllApps(installedExtras = []) {
  const extras = STORE_EXTRA_APPS.filter((a) => installedExtras.includes(a.id));
  return [...CORE_APPS, ...extras];
}

export function getDockApps(installedExtras = []) {
  const core = CORE_APPS.filter((a) => a.dock);
  const extras = STORE_EXTRA_APPS.filter((a) => installedExtras.includes(a.id));
  return [...core, ...extras];
}

export function getAppDef(appId) {
  return [...CORE_APPS, ...STORE_EXTRA_APPS].find((a) => a.id === appId) || null;
}

export function launchApp(appId, args = {}) {
  const def = getAppDef(appId);
  if (!def) return null;
  if (args.forceNew) {
    return openWindow({ ...def, allowMultiple: true }, args);
  }
  return openWindow(def, args);
}

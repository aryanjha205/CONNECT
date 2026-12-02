/**
 * CONNECT OS — Application Registry, Rich macOS Squircle Icons & Launchpad Launcher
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
import { mountApkInstaller } from "./apk-installer.js";
import { mountGamesArcade } from "./games-arcade.js";
import { mountStickies } from "./stickies.js";
import { mountVoiceMemos } from "./voice-memos.js";
import { mountReminders } from "./reminders.js";
import { mountConsole } from "./console.js";
import { toggleLaunchpad } from "../desktop.js";
import { osState } from "../state.js";

const ICON_FINDER = `<svg viewBox="0 0 64 64"><defs><linearGradient id="fL" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5ac8fa"/><stop offset="100%" stop-color="#007aff"/></linearGradient><linearGradient id="fR" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#dbeafe"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#fR)"/><path d="M0 15A15 15 0 0115 0h19c-4 14-5 24-3 34h7l-4 30H15A15 15 0 010 49z" fill="url(#fL)"/><rect x="19" y="20" width="4" height="8" rx="2" fill="#1e293b"/><rect x="41" y="20" width="4" height="8" rx="2" fill="#1e293b"/><path d="M18 43c6 6 22 6 28 0" fill="none" stroke="#1e293b" stroke-width="3.2" stroke-linecap="round"/></svg>`;

const ICON_LAUNCHPAD = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#f1f5f9"/><rect x="11" y="11" width="12" height="12" rx="3.5" fill="#ef4444"/><rect x="26" y="11" width="12" height="12" rx="3.5" fill="#f59e0b"/><rect x="41" y="11" width="12" height="12" rx="3.5" fill="#10b981"/><rect x="11" y="26" width="12" height="12" rx="3.5" fill="#06b6d4"/><rect x="26" y="26" width="12" height="12" rx="3.5" fill="#3b82f6"/><rect x="41" y="26" width="12" height="12" rx="3.5" fill="#8b5cf6"/><rect x="11" y="41" width="12" height="12" rx="3.5" fill="#ec4899"/><rect x="26" y="41" width="12" height="12" rx="3.5" fill="#f97316"/><rect x="41" y="41" width="12" height="12" rx="3.5" fill="#64748b"/></svg>`;

const ICON_STORE = `<svg viewBox="0 0 64 64"><defs><linearGradient id="stG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#stG)"/><path d="M32 15L19 44M32 15l13 29M17 37h30" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

const ICON_AI = `<svg viewBox="0 0 64 64"><defs><linearGradient id="aiG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#16a34a"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#aiG)"/><path d="M32 14c-11 0-19 7-19 16 0 4.5 2.1 8.5 5.6 11.4L16 50l9.2-3.5c2.1.6 4.4 1 6.8 1 11 0 19-7.2 19-17.5S43 14 32 14z" fill="#fff"/><path d="M32 21l1.8 4.4L38 27.2l-4.2 1.8L32 33.4l-1.8-4.4L26 27.2l4.2-1.8z" fill="#16a34a"/></svg>`;

const ICON_MUSIC = `<svg viewBox="0 0 64 64"><defs><linearGradient id="muG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#e11d48"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#muG)"/><path d="M25 43V20l21-4v22" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20.5" cy="44" r="5.5" fill="#fff"/><circle cx="41.5" cy="40" r="5.5" fill="#fff"/></svg>`;

const ICON_TEXTEDIT = `<svg viewBox="0 0 64 64"><defs><linearGradient id="teG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#teG)"/><path d="M16 20h32M16 29h32M16 38h22" stroke="#64748b" stroke-width="3.2" stroke-linecap="round"/><path d="M44 16l6 6-18 18-8 2 2-8z" fill="#3b82f6"/></svg>`;

const ICON_BROWSER = `<svg viewBox="0 0 64 64"><defs><linearGradient id="wbG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#2563eb"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="#f8fafc"/><circle cx="32" cy="32" r="23" fill="url(#wbG)"/><polygon points="44,20 35,35 20,44 29,29" fill="#fff"/><polygon points="44,20 35,35 29,29" fill="#ef4444"/></svg>`;

const ICON_PHOTOS = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#ffffff"/><ellipse cx="32" cy="18" rx="5.5" ry="10" fill="#fb923c" opacity="0.9"/><ellipse cx="42" cy="22" rx="5.5" ry="10" transform="rotate(45 42 22)" fill="#facc15" opacity="0.9"/><ellipse cx="46" cy="32" rx="5.5" ry="10" transform="rotate(90 46 32)" fill="#4ade80" opacity="0.9"/><ellipse cx="42" cy="42" rx="5.5" ry="10" transform="rotate(135 42 42)" fill="#2dd4bf" opacity="0.9"/><ellipse cx="32" cy="46" rx="5.5" ry="10" fill="#38bdf8" opacity="0.9"/><ellipse cx="22" cy="42" rx="5.5" ry="10" transform="rotate(45 22 42)" fill="#818cf8" opacity="0.9"/><ellipse cx="18" cy="32" rx="5.5" ry="10" transform="rotate(90 18 32)" fill="#c084fc" opacity="0.9"/><ellipse cx="22" cy="22" rx="5.5" ry="10" transform="rotate(135 22 22)" fill="#f43f5e" opacity="0.9"/></svg>`;

const ICON_VIDEO = `<svg viewBox="0 0 64 64"><defs><linearGradient id="vdG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#312e81"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#vdG)"/><polygon points="25,20 47,32 25,44" fill="#fff"/></svg>`;

const ICON_CALENDAR = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#ffffff"/><path d="M0 15A15 15 0 0115 0h34a15 15 0 0115 15v6H0z" fill="#ef4444"/><text x="32" y="15" text-anchor="middle" font-size="10" font-weight="700" fill="#fff" font-family="sans-serif">DEC</text><text x="32" y="49" text-anchor="middle" font-size="28" font-weight="700" fill="#0f172a" font-family="sans-serif">1</text></svg>`;

const ICON_CLOCK = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#1e293b"/><circle cx="32" cy="32" r="22" fill="#f8fafc"/><path d="M32 18v14l9 6" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round" fill="none"/><circle cx="32" cy="32" r="2.5" fill="#ef4444"/></svg>`;

const ICON_CALC = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#334155"/><rect x="12" y="10" width="40" height="12" rx="3" fill="#0f172a"/><circle cx="18" cy="30" r="4" fill="#94a3b8"/><circle cx="30" cy="30" r="4" fill="#94a3b8"/><circle cx="44" cy="30" r="4" fill="#f97316"/><circle cx="18" cy="41" r="4" fill="#94a3b8"/><circle cx="30" cy="41" r="4" fill="#94a3b8"/><circle cx="44" cy="41" r="4" fill="#f97316"/><circle cx="18" cy="52" r="4" fill="#94a3b8"/><circle cx="30" cy="52" r="4" fill="#94a3b8"/><rect x="40" y="48" width="8" height="8" rx="4" fill="#f97316"/></svg>`;

const ICON_NOTES = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#fffbeb"/><path d="M0 15A15 15 0 0115 0h34a15 15 0 0115 15v6H0z" fill="#fbbf24"/><path d="M12 31h40M12 41h40M12 51h28" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/></svg>`;

const ICON_TERMINAL = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#e2e8f0"/><rect x="4" y="4" width="56" height="56" rx="12" fill="#0f172a"/><path d="M16 23l10 8-10 8M30 39h14" stroke="#f8fafc" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;

const ICON_SETTINGS = `<svg viewBox="0 0 64 64"><defs><linearGradient id="sgG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#sgG)"/><circle cx="32" cy="32" r="18" fill="none" stroke="#1e293b" stroke-width="6" stroke-dasharray="6 4"/><circle cx="32" cy="32" r="9" fill="none" stroke="#1e293b" stroke-width="4"/><circle cx="32" cy="32" r="3.5" fill="#1e293b"/></svg>`;

const ICON_TASKMGR = `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#0f172a"/><polyline points="10,36 21,36 27,18 35,46 42,28 47,36 54,36" fill="none" stroke="#34d399" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const ICON_ARCADE = `<svg viewBox="0 0 64 64"><defs><linearGradient id="arcG" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f43f5e"/><stop offset="55%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#arcG)"/><rect x="14" y="22" width="36" height="22" rx="10" fill="#fff"/><path d="M23 29v8M19 33h8" stroke="#6366f1" stroke-width="3" stroke-linecap="round"/><circle cx="39" cy="30" r="2.3" fill="#f43f5e"/><circle cx="43" cy="35" r="2.3" fill="#10b981"/></svg>`;

const ICON_APK = `<svg viewBox="0 0 64 64"><defs><linearGradient id="apkG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#16a34a"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#apkG)"/><path d="M22 25h20a4 4 0 014 4v14a4 4 0 01-4 4H22a4 4 0 01-4-4V29a4 4 0 014-4z" fill="#fff"/><path d="M25 18l3 5M39 18l-3 5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="27" cy="34" r="2" fill="#16a34a"/><circle cx="37" cy="34" r="2" fill="#16a34a"/></svg>`;

const svgSimple = (bg, inner) =>
  `<svg viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${bg}"/>${inner}</svg>`;

export const CORE_APPS = [
  {
    id: "file-manager",
    name: "Finder",
    tagline: "Browse cloud files & folders",
    keywords: "finder files folders upload download file manager",
    color: "transparent",
    iconSvg: ICON_FINDER,
    defaultWidth: 880,
    defaultHeight: 540,
    allowMultiple: true,
    dock: true,
    mount: mountFileManager,
  },
  {
    id: "launchpad",
    name: "Launchpad",
    tagline: "View all applications",
    keywords: "launchpad apps grid launcher",
    color: "transparent",
    iconSvg: ICON_LAUNCHPAD,
    dock: true,
    isLauncherOnly: true,
  },
  {
    id: "app-store",
    name: "App Store",
    tagline: "Discover & install apps",
    keywords: "store apps install download",
    color: "transparent",
    iconSvg: ICON_STORE,
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountAppStore,
  },
  {
    id: "ai-assistant",
    name: "Connect AI",
    tagline: "Smart OS assistant & summarizer",
    keywords: "ai assistant chat gpt gemini help",
    color: "transparent",
    iconSvg: ICON_AI,
    defaultWidth: 780,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountAIAssistant,
  },
  {
    id: "music-player",
    name: "Music",
    tagline: "Audio & Web Audio visualizer",
    keywords: "music audio player songs",
    color: "transparent",
    iconSvg: ICON_MUSIC,
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    dock: true,
    mount: mountMusicPlayer,
  },
  {
    id: "text-editor",
    name: "TextEdit",
    tagline: "Code & markdown editor",
    keywords: "textedit code editor python json markdown",
    color: "transparent",
    iconSvg: ICON_TEXTEDIT,
    defaultWidth: 820,
    defaultHeight: 540,
    allowMultiple: true,
    dock: true,
    mount: mountTextEditor,
  },
  {
    id: "web-browser",
    name: "Safari",
    tagline: "Web browser, live search & YouTube",
    keywords: "safari internet web browser youtube search url",
    color: "transparent",
    iconSvg: ICON_BROWSER,
    defaultWidth: 960,
    defaultHeight: 600,
    allowMultiple: true,
    dock: true,
    mount: mountWebBrowser,
  },
  {
    id: "image-gallery",
    name: "Photos",
    tagline: "Photos & wallpaper studio",
    keywords: "photos images gallery pictures",
    color: "transparent",
    iconSvg: ICON_PHOTOS,
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountImageGallery,
  },
  {
    id: "video-player",
    name: "TV & Video",
    tagline: "Media & cinema playback",
    keywords: "video movie cinema mp4 player",
    color: "transparent",
    iconSvg: ICON_VIDEO,
    defaultWidth: 800,
    defaultHeight: 520,
    allowMultiple: false,
    dock: false,
    mount: mountVideoPlayer,
  },
  {
    id: "calendar",
    name: "Calendar",
    tagline: "Events & schedule planner",
    keywords: "calendar schedule events date",
    color: "transparent",
    iconSvg: ICON_CALENDAR,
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
    color: "transparent",
    iconSvg: ICON_CLOCK,
    defaultWidth: 680,
    defaultHeight: 480,
    allowMultiple: false,
    dock: false,
    mount: mountClock,
  },
  {
    id: "calculator",
    name: "Calculator",
    tagline: "Standard & scientific math",
    keywords: "calculator math compute",
    color: "transparent",
    iconSvg: ICON_CALC,
    defaultWidth: 370,
    defaultHeight: 520,
    allowMultiple: false,
    dock: true,
    mount: mountCalculator,
  },
  {
    id: "notes",
    name: "Notes",
    tagline: "Rich cloud-synced notes",
    keywords: "notes memo checklist writing",
    color: "transparent",
    iconSvg: ICON_NOTES,
    defaultWidth: 820,
    defaultHeight: 520,
    allowMultiple: false,
    dock: true,
    mount: mountNotes,
  },
  {
    id: "terminal",
    name: "Terminal",
    tagline: "Cloud filesystem shell",
    keywords: "terminal bash shell cli console",
    color: "transparent",
    iconSvg: ICON_TERMINAL,
    defaultWidth: 760,
    defaultHeight: 480,
    allowMultiple: true,
    dock: true,
    mount: mountTerminal,
  },
  {
    id: "settings",
    name: "System Settings",
    tagline: "Personalize CONNECT OS",
    keywords: "settings preferences theme wallpaper account",
    color: "transparent",
    iconSvg: ICON_SETTINGS,
    defaultWidth: 840,
    defaultHeight: 540,
    allowMultiple: false,
    dock: true,
    mount: mountSettings,
  },
  {
    id: "task-manager",
    name: "Activity Monitor",
    tagline: "Activity Monitor & processes",
    keywords: "task manager activity monitor cpu memory processes",
    color: "transparent",
    iconSvg: ICON_TASKMGR,
    defaultWidth: 760,
    defaultHeight: 500,
    allowMultiple: false,
    dock: false,
    mount: mountTaskManager,
  },
  {
    id: "games-arcade",
    name: "Arcade",
    tagline: "Free API games & classics",
    keywords: "games arcade trivia snake 2048 freetogame",
    color: "transparent",
    iconSvg: ICON_ARCADE,
    defaultWidth: 860,
    defaultHeight: 550,
    allowMultiple: false,
    dock: true,
    mount: mountGamesArcade,
  },
  {
    id: "apk-installer",
    name: "APK Installer",
    tagline: "Install & inspect Android APKs",
    keywords: "apk android installer package",
    color: "transparent",
    iconSvg: ICON_APK,
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    dock: true,
    mount: mountApkInstaller,
  },
  {
    id: "stickies",
    name: "Stickies",
    tagline: "Colorful sticky notes board",
    keywords: "stickies sticky notes memo",
    color: "transparent",
    iconSvg: svgSimple("#fef08a", '<rect x="14" y="14" width="36" height="36" rx="6" fill="#facc15"/><path d="M21 26h22M21 34h16" stroke="#713f12" stroke-width="3" stroke-linecap="round"/>'),
    defaultWidth: 580,
    defaultHeight: 460,
    allowMultiple: false,
    dock: false,
    mount: mountStickies,
  },
  {
    id: "voice-memos",
    name: "Voice Memos",
    tagline: "Record audio & save to Music",
    keywords: "voice memo audio mic record",
    color: "transparent",
    iconSvg: svgSimple("#1e293b", '<path d="M12 32h4l4-10 4 20 4-24 4 26 4-18 4 12 4-6h8" fill="none" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    defaultWidth: 460,
    defaultHeight: 500,
    allowMultiple: false,
    dock: false,
    mount: mountVoiceMemos,
  },
  {
    id: "reminders",
    name: "Reminders",
    tagline: "To-do lists, due dates & flagged tasks",
    keywords: "reminders todo tasks checklist",
    color: "transparent",
    iconSvg: svgSimple("#f8fafc", '<circle cx="20" cy="22" r="4" fill="#ef4444"/><rect x="28" y="20" width="20" height="4" rx="2" fill="#334155"/><circle cx="20" cy="33" r="4" fill="#0a84ff"/><rect x="28" y="31" width="20" height="4" rx="2" fill="#334155"/><circle cx="20" cy="44" r="4" fill="#f59e0b"/><rect x="28" y="42" width="16" height="4" rx="2" fill="#334155"/>'),
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    dock: false,
    mount: mountReminders,
  },
  {
    id: "console",
    name: "Console",
    tagline: "Live OS event logs & diagnostics",
    keywords: "console logs diagnostics events system",
    color: "transparent",
    iconSvg: svgSimple("#111827", '<rect x="14" y="16" width="36" height="32" rx="6" fill="#1e293b" stroke="#64748b" stroke-width="2"/><path d="M21 26l6 5-6 5M30 36h11" stroke="#22c55e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'),
    defaultWidth: 760,
    defaultHeight: 490,
    allowMultiple: false,
    dock: false,
    mount: mountConsole,
  },
];

export const STORE_EXTRA_APPS = [
  {
    id: "kanban-board",
    name: "Connect Kanban",
    tagline: "Visual task boards & sprint columns",
    keywords: "kanban board tasks todo",
    color: "transparent",
    iconSvg: svgSimple("#6366f1", '<rect x="13" y="14" width="10" height="36" rx="3" fill="#fff"/><rect x="27" y="14" width="10" height="24" rx="3" fill="#fff"/><rect x="41" y="14" width="10" height="30" rx="3" fill="#fff"/>'),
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
    color: "transparent",
    iconSvg: svgSimple("#ec4899", '<path d="M40 16l8 8-22 22-10 2 2-10z" fill="#fff"/>'),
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
    color: "transparent",
    iconSvg: svgSimple("#f59e0b", '<circle cx="32" cy="34" r="16" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 25v9l6 4M25 13h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'),
    defaultWidth: 460,
    defaultHeight: 460,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("pomodoro-focus", el, win),
  },
  {
    id: "weather-pro",
    name: "Weather",
    tagline: "Live city weather forecasts",
    keywords: "weather forecast temperature",
    color: "transparent",
    iconSvg: svgSimple("#0ea5e9", '<circle cx="28" cy="28" r="9" fill="#fde047"/><path d="M22 44h24a8 8 0 000-16 10 10 0 00-19-2 7 7 0 00-5 18z" fill="#fff"/>'),
    defaultWidth: 640,
    defaultHeight: 480,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("weather-pro", el, win),
  },
  {
    id: "connect-news",
    name: "Connect News",
    tagline: "Live Hacker News stories",
    keywords: "news tech stories hacker news",
    color: "transparent",
    iconSvg: svgSimple("#f97316", '<rect x="14" y="14" width="36" height="36" rx="6" fill="#fff"/><line x1="21" y1="24" x2="43" y2="24" stroke="#f97316" stroke-width="3.5" stroke-linecap="round"/><line x1="21" y1="32" x2="36" y2="32" stroke="#f97316" stroke-width="3.5" stroke-linecap="round"/><line x1="21" y1="40" x2="43" y2="40" stroke="#f97316" stroke-width="3.5" stroke-linecap="round"/>'),
    defaultWidth: 740,
    defaultHeight: 520,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("connect-news", el, win),
  },
  {
    id: "dictionary-wiki",
    name: "Dictionary",
    tagline: "Definitions & Wikipedia",
    keywords: "dictionary wikipedia reference lookup",
    color: "transparent",
    iconSvg: svgSimple("#8b5cf6", '<rect x="16" y="13" width="32" height="38" rx="4" fill="#fff"/><path d="M23 13v38M29 24h12M29 32h12" stroke="#8b5cf6" stroke-width="3" stroke-linecap="round"/>'),
    defaultWidth: 700,
    defaultHeight: 500,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("dictionary-wiki", el, win),
  },
  {
    id: "currency-fx",
    name: "Stocks & FX",
    tagline: "Live currency & crypto rates",
    keywords: "currency forex crypto bitcoin stocks",
    color: "transparent",
    iconSvg: svgSimple("#10b981", '<polyline points="14,42 26,30 34,36 50,18" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    defaultWidth: 680,
    defaultHeight: 480,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("currency-fx", el, win),
  },
  {
    id: "github-explorer",
    name: "GitHub Explorer",
    tagline: "Search GitHub repos live",
    keywords: "github git repos code open source",
    color: "transparent",
    iconSvg: svgSimple("#1e293b", '<path d="M24 22l-8 10 8 10M40 22l8 10-8 10M35 19l-6 26" fill="none" stroke="#38bdf8" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    defaultWidth: 760,
    defaultHeight: 520,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("github-explorer", el, win),
  },
  {
    id: "json-studio",
    name: "JSON Studio",
    tagline: "Format & validate JSON",
    keywords: "json format validator developer",
    color: "transparent",
    iconSvg: svgSimple("#10b981", '<text x="32" y="41" text-anchor="middle" font-size="24" font-weight="800" fill="#fff" font-family="monospace">{}</text>'),
    defaultWidth: 740,
    defaultHeight: 500,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("json-studio", el, win),
  },
  {
    id: "trivia-quest",
    name: "Trivia Quest",
    tagline: "Open Trivia DB quiz",
    keywords: "game trivia quiz",
    color: "transparent",
    iconSvg: svgSimple("#8b5cf6", '<text x="32" y="42" text-anchor="middle" font-size="30" font-weight="800" fill="#fff" font-family="sans-serif">?</text>'),
    defaultWidth: 640,
    defaultHeight: 480,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("trivia-quest", el, win),
  },
  {
    id: "poke-memory",
    name: "PokeMatch",
    tagline: "Pokemon card match",
    keywords: "game memory pokemon match",
    color: "transparent",
    iconSvg: svgSimple("#f43f5e", '<circle cx="32" cy="32" r="16" fill="#fff"/><path d="M16 32h32" stroke="#f43f5e" stroke-width="4"/><circle cx="32" cy="32" r="5" fill="#f43f5e"/>'),
    defaultWidth: 560,
    defaultHeight: 520,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("poke-memory", el, win),
  },
  {
    id: "word-guess",
    name: "Word Guess",
    tagline: "5-letter word puzzle",
    keywords: "game wordle word puzzle",
    color: "transparent",
    iconSvg: svgSimple("#10b981", '<text x="32" y="41" text-anchor="middle" font-size="26" font-weight="800" fill="#fff" font-family="sans-serif">W</text>'),
    defaultWidth: 520,
    defaultHeight: 520,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("word-guess", el, win),
  },
  {
    id: "game-2048",
    name: "2048 Classic",
    tagline: "Tile sliding puzzle",
    keywords: "game 2048 puzzle",
    color: "transparent",
    iconSvg: svgSimple("#f59e0b", '<text x="32" y="39" text-anchor="middle" font-size="18" font-weight="800" fill="#fff" font-family="sans-serif">2048</text>'),
    defaultWidth: 460,
    defaultHeight: 500,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("game-2048", el, win),
  },
  {
    id: "neon-snake",
    name: "Neon Snake",
    tagline: "Classic Canvas arcade",
    keywords: "game snake arcade",
    color: "transparent",
    iconSvg: svgSimple("#06b6d4", '<path d="M18 42h14V26h14" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="48" cy="26" r="4" fill="#f43f5e"/>'),
    defaultWidth: 440,
    defaultHeight: 460,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("neon-snake", el, win),
  },
  {
    id: "minesweeper",
    name: "Minesweeper",
    tagline: "Classic minefield logic",
    keywords: "game minesweeper logic",
    color: "transparent",
    iconSvg: svgSimple("#64748b", '<circle cx="32" cy="32" r="11" fill="#fff"/><path d="M32 14v36M14 32h36M19 19l26 26M45 19L19 45" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'),
    defaultWidth: 420,
    defaultHeight: 460,
    allowMultiple: false,
    mount: (el, win) => mountMiniApp("minesweeper", el, win),
  },
];

function getApkAppDefs() {
  return (osState.installedApks || []).map((a) => {
    const imgSrc = a.icon_data_url || a.icon_url || "";
    const clipId = `apkC_${String(a.id).replace(/[^a-zA-Z0-9]/g, "")}`;
    return {
      id: `apk_${a.id}`,
      name: a.app_name,
      tagline: `${a.package_name}${a.version ? ` v${a.version}` : ""}`,
      keywords: `apk android ${a.app_name} ${a.package_name} ${a.source || ""}`,
      color: "transparent",
      iconSvg: imgSrc
        ? `<svg viewBox="0 0 64 64"><defs><clipPath id="${clipId}"><rect width="64" height="64" rx="15"/></clipPath></defs><rect width="64" height="64" rx="15" fill="#1e293b"/><image href="${imgSrc.replace(/"/g, "&quot;")}" x="0" y="0" width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/></svg>`
        : ICON_APK,
      defaultWidth: 700,
      defaultHeight: 510,
      allowMultiple: false,
      mount: (el, win) => mountApkInstaller(el, win, { apkId: a.id }),
    };
  });
}

export function getAllApps(installedExtras = []) {
  const extras = STORE_EXTRA_APPS.filter((a) => installedExtras.includes(a.id));
  return [...CORE_APPS.filter((a) => !a.isLauncherOnly), ...extras, ...getApkAppDefs()];
}

export function getDockApps(installedExtras = []) {
  const core = CORE_APPS.filter((a) => a.dock);
  const extras = STORE_EXTRA_APPS.filter((a) => installedExtras.includes(a.id));
  return [...core, ...extras, ...getApkAppDefs()];
}

export function getAppDef(appId) {
  return [...CORE_APPS, ...STORE_EXTRA_APPS, ...getApkAppDefs()].find((a) => a.id === appId) || null;
}

export function launchApp(appId, args = {}) {
  if (appId === "launchpad") {
    toggleLaunchpad();
    return null;
  }
  const def = getAppDef(appId);
  if (!def || def.isLauncherOnly) return null;
  if (args.forceNew) {
    return openWindow({ ...def, allowMultiple: true }, args);
  }
  return openWindow(def, args);
}

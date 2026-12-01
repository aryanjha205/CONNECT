/**
 * CONNECT OS — Crisp SF-Symbol-Style SVG Icons & macOS Artwork Helpers
 */

const s = (inner, size = 16, extra = "") =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" class="sf-icon ${extra}" aria-hidden="true">${inner}</svg>`;

export const SF = {
  home: (sz = 15) => s('<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 001 1h4v-6h4v6h4a1 1 0 001-1V9.5"/>', sz),
  desktop: (sz = 15) => s('<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>', sz),
  doc: (sz = 15) => s('<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>', sz),
  download: (sz = 15) => s('<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-3.5-3.5L12 16l3.5-3.5"/>', sz),
  photo: (sz = 15) => s('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5L5 20"/>', sz),
  music: (sz = 15) => s('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', sz),
  video: (sz = 15) => s('<rect x="2" y="5" width="20" height="14" rx="2"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none"/>', sz),
  star: (sz = 15) => s('<polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/>', sz),
  trash: (sz = 15) => s('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m5-3h4a1 1 0 011 1v2H9V4a1 1 0 011-1z"/>', sz),
  search: (sz = 14) => s('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>', sz),
  plus: (sz = 14) => s('<path d="M12 5v14M5 12h14"/>', sz),
  upload: (sz = 14) => s('<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>', sz),
  grid: (sz = 14) => s('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>', sz),
  list: (sz = 14) => s('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>', sz),
  back: (sz = 14) => s('<polyline points="15 18 9 12 15 6"/>', sz),
  forward: (sz = 14) => s('<polyline points="9 18 15 12 9 6"/>', sz),
  refresh: (sz = 14) => s('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 11-2.12-9.36L23 10"/>', sz),
  sparkles: (sz = 15) => s('<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/>', sz),
  pin: (sz = 14) => s('<path d="M12 17v5M9 3h6l-1 7 3 3v2H7v-2l3-3z"/>', sz),
  wifi: (sz = 15) => s('<path d="M5 12.55a11 11 0 0114.08 0"/><path d="M8.53 16.11a6 6 0 016.95 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/>', sz),
  bluetooth: (sz = 15) => s('<polyline points="6.5 6.5 17.5 17.5 12 22 12 2 17.5 6.5 6.5 17.5"/>', sz),
  moon: (sz = 15) => s('<path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>', sz),
  sun: (sz = 15) => s('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>', sz),
  bellOff: (sz = 15) => s('<path d="M13.73 21a2 2 0 01-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0118 8M6.26 6.26A5.86 5.86 0 006 8c0 7-3 9-3 9h14M18 8a6 6 0 00-9.33-5M1 1l22 22"/>', sz),
  volume: (sz = 15) => s('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14"/>', sz),
  mute: (sz = 15) => s('<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>', sz),
  play: (sz = 15) => s('<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>', sz),
  pause: (sz = 15) => s('<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/>', sz),
  shuffle: (sz = 14) => s('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>', sz),
  repeat: (sz = 14) => s('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/>', sz),
  globe: (sz = 15) => s('<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>', sz),
  clock: (sz = 15) => s('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>', sz),
  alarm: (sz = 15) => s('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M5 3L2 6M22 6l-3-3"/>', sz),
  stopwatch: (sz = 15) => s('<circle cx="12" cy="13" r="8"/><path d="M12 9v4M10 2h4M19 6l-2 2"/>', sz),
  timer: (sz = 15) => s('<path d="M6 2h12M6 22h12M8 2v4l4 4 4-4V2M8 22v-4l4-4 4 4v4"/>', sz),
  settings: (sz = 15) => s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 01-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 01-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 010-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 012.8-2.8l.1.1a1.7 1.7 0 001.8.3h.1a1.7 1.7 0 001-1.5V3a2 2 0 014 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 012.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8v.1a1.7 1.7 0 001.5 1H21a2 2 0 010 4h-.1a1.7 1.7 0 00-1.5 1z"/>', sz),
  user: (sz = 15) => s('<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', sz),
  cloud: (sz = 15) => s('<path d="M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z"/>', sz),
  info: (sz = 15) => s('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8" r="0.8" fill="currentColor" stroke="none"/>', sz),
  layers: (sz = 15) => s('<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>', sz),
  code: (sz = 15) => s('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>', sz),
  news: (sz = 15) => s('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="9" x2="17" y2="9"/><line x1="7" y1="13" x2="13" y2="13"/><line x1="7" y1="17" x2="17" y2="17"/>', sz),
  book: (sz = 15) => s('<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>', sz),
  currency: (sz = 15) => s('<circle cx="12" cy="12" r="9"/><path d="M14.5 9a3 3 0 00-5 0c0 2 5 2 5 4a3 3 0 01-5 0M12 6v12"/>', sz),

  // Authentic macOS Sky-Blue Folder SVG
  macFolder: (sz = 54) => `
    <svg viewBox="0 0 64 56" width="${sz}" height="${Math.round(sz * 0.875)}" aria-hidden="true">
      <defs>
        <linearGradient id="macFldBack" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#60c8ff"/>
          <stop offset="100%" stop-color="#2b8be6"/>
        </linearGradient>
        <linearGradient id="macFldFront" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#76d2ff"/>
          <stop offset="100%" stop-color="#2484e5"/>
        </linearGradient>
      </defs>
      <path d="M4 10a5 5 0 015-5h14l5 5h27a5 5 0 015 5v32a5 5 0 01-5 5H9a5 5 0 01-5-5V10z" fill="url(#macFldBack)"/>
      <rect x="4" y="15" width="56" height="37" rx="5" fill="url(#macFldFront)"/>
      <line x1="5" y1="16.5" x2="59" y2="16.5" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
    </svg>`,

  // Crisp macOS File Document SVGs
  macFile: (sz = 50, badge = "", accent = "#3b82f6") => `
    <svg viewBox="0 0 56 64" width="${sz}" height="${Math.round(sz * 1.14)}" aria-hidden="true">
      <defs>
        <linearGradient id="macDocG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#e2e8f0"/>
        </linearGradient>
      </defs>
      <path d="M8 4h26l14 14v40a4 4 0 01-4 4H8a4 4 0 01-4-4V8a4 4 0 014-4z" fill="url(#macDocG)" stroke="rgba(15,23,42,0.12)" stroke-width="1.2"/>
      <path d="M34 4v10a4 4 0 004 4h10z" fill="#cbd5e1"/>
      <line x1="12" y1="26" x2="38" y2="26" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <line x1="12" y1="33" x2="40" y2="33" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      <line x1="12" y1="40" x2="32" y2="40" stroke="#94a3b8" stroke-width="2" stroke-linecap="round"/>
      ${badge ? `<rect x="10" y="45" width="36" height="12" rx="3" fill="${accent}"/><text x="28" y="54" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" font-family="sans-serif">${badge}</text>` : ""}
    </svg>`,
};

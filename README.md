# CONNECT OS

A complete, web-based operating system inspired by the macOS desktop experience, built with **HTML5, CSS3, Vanilla JavaScript (ES6+), Bootstrap 5**, **Python Flask**, **MongoDB Atlas**, and **PWA Offline Support (IndexedDB + Service Worker)**.

## Key Features

- **Boot, Auth & Lock Screen**: Custom animated CONNECT OS boot screen, user registration & login (`bcrypt` password hashing + `JWT` authentication), and password-protected Lock Screen.
- **Desktop & Window Manager**: Draggable, 8-edge resizable windows, traffic light controls, edge window snapping, floating bottom dock with hover magnification and running indicators, multiple Virtual Desktops (Spaces), desktop icons, widgets, and right-click context menus.
- **System Controls**: Translucent top Menu Bar with dynamic application menus, Control Center (Brightness, Master Volume, Wi-Fi, Bluetooth, Dark/Light Mode, Do Not Disturb), Notification Center, Spotlight Universal Search (`Alt+Space` / `Ctrl+K`), and global keyboard shortcuts.
- **15 Integrated Applications + Installable Mini-Apps**:
  1. File Manager (Finder-inspired with folders, uploads, downloads, rename, star, trash/restore, search, sort, previews)
  2. Connect Surf (Tabbed Web Browser with Bookmarks, History, Live Frame & Server Reader Mode)
  3. Connect AI (Chat assistant with OS navigation, summarization, math, and optional Gemini integration)
  4. Music Player (Web Audio synth tracks + uploaded audio playback + Canvas frequency visualizer)
  5. Video Player (Uploaded video playback + Horizon Demo Reel, speed control, PiP, fullscreen)
  6. Image Gallery (Cloud uploads + curated artworks, lightbox, zoom, rotate, slideshow, Set Wallpaper)
  7. Notes (Rich text, folders, pin, search, AI summarization)
  8. Text Editor (Line numbers, Find, Markdown preview, save directly to MongoDB File Manager)
  9. Calculator (Standard & Scientific modes, history tape, memory)
  10. Calendar (Month & Agenda views, MongoDB-persisted events)
  11. Clock (World Clock, persistent Alarms, Stopwatch, Timer)
  12. Terminal (Interactive shell over your MongoDB virtual filesystem)
  13. App Store (Install/uninstall real mini-apps: Kanban Board, Sketch Pad, Focus Timer, Weather, JSON Studio)
  14. Settings (Profile, Security, Themes, Accent Colors, Wallpapers, Dock, Display, Offline PWA, About)
  15. Task Manager (Activity Monitor with live CPU/Memory graphs & process control)

## Local Development

```bash
python -m venv .venv
.venv\Scripts\activate  # or source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # Configure MONGODB_URI, SECRET_KEY, JWT_SECRET_KEY
python app.py
```

## Deploying to Render

1. Push this repository to GitHub/GitLab (ensure `.env` is ignored via `.gitignore`).
2. Create a new **Web Service** on Render (or import `render.yaml` as a Blueprint).
3. Configure environment variables securely in Render Dashboard:
   - `MONGODB_URI`: Your MongoDB Atlas connection string (`mongodb+srv://...`)
   - `MONGODB_DB_NAME`: `connect_os`
   - `SECRET_KEY` and `JWT_SECRET_KEY` (auto-generated via `render.yaml`)
   - `GEMINI_API_KEY` (optional, for generative LLM responses in Connect AI)
4. Render builds with `pip install -r requirements.txt` and starts with `gunicorn "backend.app:create_app()" --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120`.

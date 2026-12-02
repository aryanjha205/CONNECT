from datetime import datetime, timezone
import requests
from flask import Blueprint, request, jsonify, g
from backend.db import get_db, check_db_health
from backend.auth_utils import token_required

system_bp = Blueprint("system", __name__, url_prefix="/api")

STORE_CATALOG = [
    {
        "id": "weather-pro",
        "name": "Weather",
        "category": "Utilities",
        "version": "2.1.0",
        "size": "1.5 MB",
        "rating": 4.9,
        "accent": "#0EA5E9",
        "api_source": "Open-Meteo Free API",
        "tagline": "Live city weather & 5-day forecast",
        "description": "Real-time atmospheric temperature, humidity, wind speed, and multi-day forecasts powered by the free Open-Meteo API.",
    },
    {
        "id": "connect-news",
        "name": "Connect News",
        "category": "News",
        "version": "1.3.0",
        "size": "1.2 MB",
        "rating": 4.8,
        "accent": "#F97316",
        "api_source": "Hacker News Live API",
        "tagline": "Live top tech & developer stories",
        "description": "Streams real-time top stories, points, and discussions directly from the free Hacker News Firebase API.",
    },
    {
        "id": "dictionary-wiki",
        "name": "Dictionary & Wiki",
        "category": "Reference",
        "version": "1.4.0",
        "size": "1.4 MB",
        "rating": 4.9,
        "accent": "#8B5CF6",
        "api_source": "Free Dictionary + Wikipedia REST API",
        "tagline": "Definitions, audio phonetics & Wikipedia",
        "description": "Look up word definitions, IPA phonetics, audio pronunciation, and instant Wikipedia article summaries.",
    },
    {
        "id": "currency-fx",
        "name": "Currency & Crypto",
        "category": "Finance",
        "version": "1.1.0",
        "size": "1.0 MB",
        "rating": 4.8,
        "accent": "#10B981",
        "api_source": "Frankfurter FX + CoinGecko API",
        "tagline": "Live exchange rates & crypto ticker",
        "description": "Convert global currencies using European Central Bank rates (Frankfurter) and track live Bitcoin, Ethereum, and Solana prices.",
    },
    {
        "id": "github-explorer",
        "name": "GitHub Explorer",
        "category": "Developer",
        "version": "1.2.0",
        "size": "1.6 MB",
        "rating": 4.8,
        "accent": "#334155",
        "api_source": "GitHub Public REST API",
        "tagline": "Search open-source repos & stars",
        "description": "Search GitHub repositories live, inspect star counts, forks, primary languages, and open projects in Connect Surf.",
    },
    {
        "id": "kanban-board",
        "name": "Connect Kanban",
        "category": "Productivity",
        "version": "1.2.0",
        "size": "1.8 MB",
        "rating": 4.9,
        "accent": "#6366F1",
        "api_source": "Local + Cloud Sync",
        "tagline": "Visual task boards & sprint columns",
        "description": "Organize projects into To Do, In Progress, and Done columns with instant status moves and persistent storage.",
    },
    {
        "id": "sketch-pad",
        "name": "Connect Sketch",
        "category": "Creativity",
        "version": "1.4.1",
        "size": "2.4 MB",
        "rating": 4.8,
        "accent": "#EC4899",
        "api_source": "HTML5 Canvas + Cloud FS",
        "tagline": "Canvas drawing & PNG cloud export",
        "description": "Freehand brush, color picker, brush sizing, and instant PNG saving directly into your Pictures folder.",
    },
    {
        "id": "pomodoro-focus",
        "name": "Focus Timer",
        "category": "Productivity",
        "version": "1.0.5",
        "size": "0.9 MB",
        "rating": 4.9,
        "accent": "#F59E0B",
        "api_source": "Web Audio Engine",
        "tagline": "Pomodoro intervals & deep work chimes",
        "description": "25-minute focus sprints with short breaks, session counters, and synthesized macOS chimes.",
    },
    {
        "id": "json-studio",
        "name": "JSON Studio",
        "category": "Developer",
        "version": "1.1.0",
        "size": "1.1 MB",
        "rating": 4.8,
        "accent": "#06B6D4",
        "api_source": "Built-in Parser",
        "tagline": "Format, validate & minify JSON",
        "description": "Developer utility for validating JSON payloads, pretty printing, and minification.",
    },
    {
        "id": "trivia-quest",
        "name": "Trivia Quest",
        "category": "Games",
        "version": "1.0.0",
        "size": "1.1 MB",
        "rating": 4.9,
        "accent": "#8B5CF6",
        "api_source": "Open Trivia DB Free API",
        "tagline": "Live trivia rounds across 20+ topics",
        "description": "Challenge yourself with live multi-category trivia questions fetched from Open Trivia DB with zero API key.",
    },
    {
        "id": "poke-memory",
        "name": "PokeMatch Memory",
        "category": "Games",
        "version": "1.0.0",
        "size": "1.3 MB",
        "rating": 4.9,
        "accent": "#F43F5E",
        "api_source": "PokéAPI Free Sprites",
        "tagline": "Match Pokemon cards with live sprites",
        "description": "Flip cards and match pairs using real character sprites fetched live from PokéAPI.",
    },
    {
        "id": "word-guess",
        "name": "Word Guess",
        "category": "Games",
        "version": "1.0.0",
        "size": "0.8 MB",
        "rating": 4.8,
        "accent": "#10B981",
        "api_source": "Free Dictionary API",
        "tagline": "5-letter word puzzle with definitions",
        "description": "Guess the secret 5-letter word in 6 tries with live Free Dictionary API word definitions.",
    },
    {
        "id": "game-2048",
        "name": "2048 Classic",
        "category": "Games",
        "version": "1.0.0",
        "size": "0.6 MB",
        "rating": 4.9,
        "accent": "#F59E0B",
        "api_source": "Built-in Arcade",
        "tagline": "Merge tiles to reach 2048",
        "description": "Smooth keyboard & button tile-sliding puzzle with persistent high score.",
    },
    {
        "id": "neon-snake",
        "name": "Neon Snake",
        "category": "Games",
        "version": "1.0.0",
        "size": "0.7 MB",
        "rating": 4.8,
        "accent": "#06B6D4",
        "api_source": "HTML5 Canvas Arcade",
        "tagline": "Classic arcade snake at 60fps",
        "description": "Fast retro-modern Canvas snake game with speed levels and high-score tracking.",
    },
    {
        "id": "minesweeper",
        "name": "Minesweeper",
        "category": "Games",
        "version": "1.0.0",
        "size": "0.6 MB",
        "rating": 4.8,
        "accent": "#64748B",
        "api_source": "Built-in Arcade",
        "tagline": "Classic logic grid minefield",
        "description": "Clear the 9x9 board without hitting a mine; right-click to place flags.",
    },
]


@system_bp.route("/ping", methods=["GET"])
def ping():
    """Fast liveness probe for Render healthCheckPath."""
    return jsonify({"status": "ok", "os": "CONNECT OS"}), 200


@system_bp.route("/health", methods=["GET"])
def health():
    db_status = check_db_health()
    status_code = 200 if db_status.get("connected") else 503
    return jsonify({
        "status": "ok" if db_status.get("connected") else "degraded",
        "os": "CONNECT OS",
        "version": "2.4.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "database": db_status,
    }), status_code


@system_bp.route("/system/stats", methods=["GET"])
@token_required
def system_stats():
    db = get_db()
    files = list(db.files.find({"user_id": g.user_id}, {"size": 1, "type": 1, "is_trashed": 1}))
    total_bytes = sum(f.get("size", 0) for f in files)
    active_files = sum(1 for f in files if f.get("type") == "file" and not f.get("is_trashed"))
    folders = sum(1 for f in files if f.get("type") == "folder" and not f.get("is_trashed"))
    trashed = sum(1 for f in files if f.get("is_trashed"))
    notes_count = db.notes.count_documents({"user_id": g.user_id})
    events_count = db.events.count_documents({"user_id": g.user_id})
    return jsonify({
        "storage_bytes": total_bytes,
        "storage_limit_bytes": 100 * 1024 * 1024,
        "active_files": active_files,
        "folders": folders,
        "trashed_items": trashed,
        "notes_count": notes_count,
        "events_count": events_count,
    }), 200


@system_bp.route("/store/apps", methods=["GET"])
@token_required
def list_store_apps():
    db = get_db()
    prefs = db.preferences.find_one({"user_id": g.user_id}) or {}
    installed = set(prefs.get("installed_apps", []))
    catalog = [dict(app, installed=app["id"] in installed) for app in STORE_CATALOG]
    return jsonify({"apps": catalog}), 200


@system_bp.route("/store/discover", methods=["GET"])
@token_required
def discover_mac_store_apps():
    """Fetch live macOS App Store metadata from Apple's free public iTunes Search API."""
    term = (request.args.get("q") or "productivity").strip() or "productivity"
    try:
        resp = requests.get(
            "https://itunes.apple.com/search",
            params={"term": term, "entity": "macSoftware", "limit": 12, "country": "us"},
            timeout=8,
        )
        resp.raise_for_status()
        results = resp.json().get("results", [])
        apps = [
            {
                "trackId": r.get("trackId"),
                "name": r.get("trackName"),
                "developer": r.get("sellerName") or r.get("artistName"),
                "category": r.get("primaryGenreName", "Mac App"),
                "icon": r.get("artworkUrl100") or r.get("artworkUrl60"),
                "rating": round(float(r.get("averageUserRating") or 4.5), 1),
                "price": r.get("formattedPrice") or "Free",
                "version": r.get("version") or "1.0",
                "description": (r.get("description") or "")[:220],
                "url": r.get("trackViewUrl"),
            }
            for r in results
            if r.get("trackName")
        ]
        return jsonify({"apps": apps, "source": "Apple iTunes Mac Software API"}), 200
    except Exception as exc:
        return jsonify({"apps": [], "error": str(exc)}), 200


@system_bp.route("/store/apps/<app_id>/install", methods=["POST"])
@token_required
def install_store_app(app_id):
    valid_ids = {a["id"] for a in STORE_CATALOG}
    if app_id not in valid_ids:
        return jsonify({"error": "App not found in Connect Store."}), 404
    db = get_db()
    db.preferences.update_one(
        {"user_id": g.user_id},
        {"$addToSet": {"installed_apps": app_id}, "$set": {"updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0})
    return jsonify({"installed_apps": prefs.get("installed_apps", [])}), 200


@system_bp.route("/store/apps/<app_id>/uninstall", methods=["POST"])
@token_required
def uninstall_store_app(app_id):
    db = get_db()
    db.preferences.update_one(
        {"user_id": g.user_id},
        {"$pull": {"installed_apps": app_id}, "$set": {"updated_at": datetime.now(timezone.utc)}},
    )
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0}) or {}
    return jsonify({"installed_apps": prefs.get("installed_apps", [])}), 200

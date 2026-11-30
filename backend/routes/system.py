from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g
from backend.db import get_db, check_db_health
from backend.auth_utils import token_required

system_bp = Blueprint("system", __name__, url_prefix="/api")

STORE_CATALOG = [
    {
        "id": "kanban-board",
        "name": "Connect Kanban",
        "category": "Productivity",
        "version": "1.2.0",
        "size": "1.8 MB",
        "rating": 4.9,
        "accent": "#6366F1",
        "tagline": "Visual task boards & sprint columns",
        "description": "Organize projects into To Do, In Progress, and Done columns with drag-free quick moves and persistent local storage.",
    },
    {
        "id": "sketch-pad",
        "name": "Connect Sketch",
        "category": "Creativity",
        "version": "1.4.1",
        "size": "2.4 MB",
        "rating": 4.8,
        "accent": "#EC4899",
        "tagline": "HTML5 canvas drawing & export studio",
        "description": "Freehand brush, shapes, color palette, undo/clear, and instant PNG export or save directly into Pictures.",
    },
    {
        "id": "pomodoro-focus",
        "name": "Focus Timer",
        "category": "Productivity",
        "version": "1.0.5",
        "size": "0.9 MB",
        "rating": 4.9,
        "accent": "#F59E0B",
        "tagline": "Pomodoro intervals & deep work chimes",
        "description": "25-minute focus sprints with short/long breaks, session counters, and gentle synthesized chimes.",
    },
    {
        "id": "weather-pro",
        "name": "Connect Weather",
        "category": "Utilities",
        "version": "2.0.0",
        "size": "1.5 MB",
        "rating": 4.7,
        "accent": "#0EA5E9",
        "tagline": "Forecasts & atmospheric conditions",
        "description": "Live weather lookup via Open-Meteo (with city search), hourly outlook, humidity, wind, and UV metrics.",
    },
    {
        "id": "json-studio",
        "name": "JSON Studio",
        "category": "Developer",
        "version": "1.1.0",
        "size": "1.1 MB",
        "rating": 4.8,
        "accent": "#10B981",
        "tagline": "Format, validate, minify & inspect JSON",
        "description": "Developer utility for validating JSON payloads, tree inspection, pretty printing, and minification.",
    },
]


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

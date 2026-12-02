import logging
from datetime import datetime, timezone
import certifi
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.errors import PyMongoError
from backend.config import Config

logger = logging.getLogger("connect_os.db")

_client = None
_db = None


def get_db():
    """Return the singleton MongoDB database instance, initializing indexes once."""
    global _client, _db
    if _db is not None:
        return _db

    uri = Config.MONGODB_URI
    if not uri:
        raise RuntimeError("MONGODB_URI environment variable is not set.")

    _client = MongoClient(
        uri,
        tlsCAFile=certifi.where(),
        serverSelectionTimeoutMS=8000,
        connectTimeoutMS=8000,
        socketTimeoutMS=15000,
        retryWrites=True,
    )
    # Verify connectivity
    _client.admin.command("ping")
    _db = _client[Config.MONGODB_DB_NAME]
    _ensure_indexes(_db)
    logger.info("Connected to MongoDB Atlas database '%s'", Config.MONGODB_DB_NAME)
    return _db


def check_db_health():
    """Return connection status dictionary for /api/health."""
    try:
        db = get_db()
        db.command("ping")
        return {"connected": True, "database": Config.MONGODB_DB_NAME}
    except Exception as exc:
        return {"connected": False, "error": str(exc)}


def _ensure_indexes(db):
    """Create indexes required for fast queries and uniqueness."""
    try:
        db.users.create_index([("email", ASCENDING)], unique=True)
        db.users.create_index([("username", ASCENDING)], unique=True)

        db.preferences.create_index([("user_id", ASCENDING)], unique=True)

        db.files.create_index([("user_id", ASCENDING), ("parent_id", ASCENDING), ("is_trashed", ASCENDING)])
        db.files.create_index([("user_id", ASCENDING), ("name", ASCENDING)])

        db.notes.create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])
        db.events.create_index([("user_id", ASCENDING), ("date", ASCENDING)])
        db.alarms.create_index([("user_id", ASCENDING)])
        db.ai_chats.create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])
        db.browser_data.create_index([("user_id", ASCENDING)], unique=True)
        db.installed_apks.create_index([("user_id", ASCENDING), ("package_name", ASCENDING)], unique=True)
        db.token_blocklist.create_index([("jti", ASCENDING)], unique=True)
        db.token_blocklist.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
    except PyMongoError as exc:
        logger.warning("Index creation warning: %s", exc)


DEFAULT_PREFERENCES = {
    "theme": "dark",
    "accent_color": "#0A84FF",
    "wallpaper": "aurora-connect",
    "custom_wallpaper": "",
    "glass_opacity": 0.72,
    "reduced_motion": False,
    "brightness": 100,
    "volume": 75,
    "sound_effects": True,
    "wifi_enabled": True,
    "bluetooth_enabled": False,
    "dnd_enabled": False,
    "dock_size": 48,
    "dock_magnification": True,
    "show_desktop_widgets": False,
    "show_desktop_icons": True,
    "widgets": ["clock", "weather", "quick-note", "music"],
    "installed_apps": [],
    "spaces_count": 3,
    "avatar": "aurora-1",
}


def seed_user_workspace(db, user_id, username):
    """Create default preferences, folders, starter files, welcome note, and browser bookmarks."""
    now = datetime.now(timezone.utc)

    # 1. Preferences
    prefs = dict(DEFAULT_PREFERENCES)
    prefs["user_id"] = user_id
    prefs["updated_at"] = now
    db.preferences.update_one({"user_id": user_id}, {"$setOnInsert": prefs}, upsert=True)

    # 2. Root system folders
    starter_folders = [
        {"name": "Desktop", "system_key": "desktop"},
        {"name": "Documents", "system_key": "documents"},
        {"name": "Downloads", "system_key": "downloads"},
        {"name": "Pictures", "system_key": "pictures"},
        {"name": "Music", "system_key": "music"},
        {"name": "Videos", "system_key": "videos"},
    ]
    folder_ids = {}
    for folder in starter_folders:
        res = db.files.insert_one({
            "user_id": user_id,
            "parent_id": "root",
            "name": folder["name"],
            "type": "folder",
            "mime_type": "inode/directory",
            "size": 0,
            "content": "",
            "is_base64": False,
            "is_starred": True,
            "is_trashed": False,
            "system_key": folder["system_key"],
            "created_at": now,
            "updated_at": now,
        })
        folder_ids[folder["system_key"]] = str(res.inserted_id)

    # 3. Starter files
    welcome_txt = (
        f"Welcome to CONNECT OS, {username}!\n"
        "=====================================\n\n"
        "CONNECT OS is your web-based desktop operating system backed by Flask & MongoDB Atlas.\n\n"
        "Quick Tips:\n"
        "- Press Alt+Space (or Ctrl+K) to open Spotlight Universal Search.\n"
        "- Drag any window to the left, right, or top screen edge to snap it.\n"
        "- Open Terminal to explore your cloud-synced virtual filesystem.\n"
        "- Use Connect AI to ask questions, summarize text, or control OS settings.\n"
        "- Install extra apps like Kanban Board, Sketch Pad, and Weather from Connect Store.\n"
    )
    sample_py = (
        "# Sample Python Script in CONNECT OS\n"
        "def greet(name: str) -> str:\n"
        "    return f'Hello, {name}! Welcome to CONNECT OS.'\n\n"
        "if __name__ == '__main__':\n"
        "    print(greet('Explorer'))\n"
    )
    sample_svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500">'
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        '<stop offset="0%" stop-color="#0f172a"/><stop offset="50%" stop-color="#1e3a8a"/>'
        '<stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs>'
        '<rect width="800" height="500" fill="url(#g)"/>'
        '<circle cx="580" cy="150" r="90" fill="#38bdf8" opacity="0.35"/>'
        '<circle cx="240" cy="340" r="140" fill="#f472b6" opacity="0.25"/>'
        '<text x="400" y="265" font-family="sans-serif" font-size="44" font-weight="700" '
        'fill="#ffffff" text-anchor="middle">CONNECT OS</text></svg>'
    )

    starter_files = [
        {
            "parent_id": folder_ids["documents"],
            "name": "Welcome to CONNECT OS.txt",
            "type": "file",
            "mime_type": "text/plain",
            "size": len(welcome_txt.encode("utf-8")),
            "content": welcome_txt,
            "is_base64": False,
        },
        {
            "parent_id": folder_ids["documents"],
            "name": "hello_connect.py",
            "type": "file",
            "mime_type": "text/x-python",
            "size": len(sample_py.encode("utf-8")),
            "content": sample_py,
            "is_base64": False,
        },
        {
            "parent_id": folder_ids["pictures"],
            "name": "Connect_Prism.svg",
            "type": "file",
            "mime_type": "image/svg+xml",
            "size": len(sample_svg.encode("utf-8")),
            "content": sample_svg,
            "is_base64": False,
        },
        {
            "parent_id": folder_ids["desktop"],
            "name": "Quick_Start.md",
            "type": "file",
            "mime_type": "text/markdown",
            "size": len(welcome_txt.encode("utf-8")),
            "content": "# CONNECT OS Quick Start\n\n" + welcome_txt,
            "is_base64": False,
        },
    ]
    for f in starter_files:
        db.files.insert_one({
            "user_id": user_id,
            "parent_id": f["parent_id"],
            "name": f["name"],
            "type": f["type"],
            "mime_type": f["mime_type"],
            "size": f["size"],
            "content": f["content"],
            "is_base64": f["is_base64"],
            "is_starred": False,
            "is_trashed": False,
            "created_at": now,
            "updated_at": now,
        })

    # 4. Starter Notes
    db.notes.insert_many([
        {
            "user_id": user_id,
            "title": "Welcome to Connect Notes",
            "folder": "General",
            "content": (
                "<h2>Welcome to CONNECT OS Notes</h2>"
                "<p>Your notes sync automatically to <b>MongoDB Atlas</b> and cache offline in IndexedDB.</p>"
                "<ul><li>Pin important notes to the top</li>"
                "<li>Use rich formatting, checklists, and code blocks</li>"
                "<li>Click <i>Summarize with AI</i> to distill long notes</li></ul>"
            ),
            "pinned": True,
            "created_at": now,
            "updated_at": now,
        },
        {
            "user_id": user_id,
            "title": "Workspace Checklist",
            "folder": "Tasks",
            "content": (
                "<h3>Getting Started</h3>"
                "<ul><li>Customize wallpaper &amp; accent color in Settings</li>"
                "<li>Try Terminal commands like <code>neofetch</code> and <code>ls</code></li>"
                "<li>Explore extra apps in Connect Store</li></ul>"
            ),
            "pinned": False,
            "created_at": now,
            "updated_at": now,
        },
    ])

    # 5. Starter Calendar Event (today)
    today_str = now.strftime("%Y-%m-%d")
    db.events.insert_one({
        "user_id": user_id,
        "title": "Explore CONNECT OS",
        "date": today_str,
        "time": "10:00",
        "color": "#0A84FF",
        "description": "Personal workspace initialized on CONNECT OS.",
        "created_at": now,
    })

    # 6. Browser bookmarks
    db.browser_data.update_one(
        {"user_id": user_id},
        {
            "$setOnInsert": {
                "user_id": user_id,
                "bookmarks": [
                    {"title": "Wikipedia", "url": "https://en.wikipedia.org/wiki/Operating_system"},
                    {"title": "MDN Web Docs", "url": "https://developer.mozilla.org/en-US/"},
                    {"title": "Python Docs", "url": "https://docs.python.org/3/"},
                    {"title": "Flask Docs", "url": "https://flask.palletsprojects.com/"},
                ],
                "history": [],
                "updated_at": now,
            }
        },
        upsert=True,
    )

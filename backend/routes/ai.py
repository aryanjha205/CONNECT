import math
import re
from datetime import datetime, timezone
import requests
from flask import Blueprint, request, jsonify, g
from bson import ObjectId
from bson.errors import InvalidId
from backend.config import Config
from backend.db import get_db
from backend.auth_utils import token_required

ai_bp = Blueprint("ai", __name__, url_prefix="/api/ai")

APP_CATALOG_MAP = {
    "file manager": "file-manager",
    "finder": "file-manager",
    "files": "file-manager",
    "browser": "web-browser",
    "web browser": "web-browser",
    "safari": "web-browser",
    "connect surf": "web-browser",
    "ai": "ai-assistant",
    "ai assistant": "ai-assistant",
    "music": "music-player",
    "music player": "music-player",
    "video": "video-player",
    "video player": "video-player",
    "gallery": "image-gallery",
    "photos": "image-gallery",
    "image gallery": "image-gallery",
    "notes": "notes",
    "text editor": "text-editor",
    "editor": "text-editor",
    "calculator": "calculator",
    "calc": "calculator",
    "calendar": "calendar",
    "clock": "clock",
    "terminal": "terminal",
    "app store": "app-store",
    "store": "app-store",
    "settings": "settings",
    "system settings": "settings",
    "task manager": "task-manager",
    "activity monitor": "task-manager",
}


def _extractive_summarize(text: str, max_sentences: int = 3) -> str:
    """Summarize arbitrary text by scoring sentence informativeness."""
    clean = re.sub(r"<[^>]+>", " ", text)
    clean = re.sub(r"\s+", " ", clean).strip()
    if len(clean) < 120:
        return f"**Summary:** {clean}"
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if len(s.strip()) > 15]
    if len(sentences) <= max_sentences:
        return "**Summary:**\n" + "\n".join(f"- {s}" for s in sentences)

    words = re.findall(r"[a-zA-Z]{3,}", clean.lower())
    stop = {
        "the", "and", "for", "that", "with", "this", "from", "are", "was", "were",
        "have", "has", "had", "not", "but", "you", "your", "can", "will", "into",
        "about", "which", "when", "what", "there", "their", "they", "been",
    }
    freq = {}
    for w in words:
        if w not in stop:
            freq[w] = freq.get(w, 0) + 1

    scored = []
    for idx, sent in enumerate(sentences):
        s_words = re.findall(r"[a-zA-Z]{3,}", sent.lower())
        score = sum(freq.get(w, 0) for w in s_words) / max(len(s_words), 1)
        if idx == 0:
            score *= 1.25
        scored.append((score, idx, sent))

    top = sorted(sorted(scored, reverse=True)[:max_sentences], key=lambda x: x[1])
    bullets = "\n".join(f"- {item[2]}" for item in top)
    word_count = len(clean.split())
    return f"**Summary** ({word_count} words distilled to {len(top)} key points):\n{bullets}"


def _safe_math_eval(expr: str):
    allowed = {"sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "log": math.log10, "ln": math.log, "pi": math.pi, "e": math.e, "abs": abs, "pow": pow}
    sanitized = expr.replace("^", "**").strip()
    if not re.match(r"^[0-9+\-*/().,%\s a-zA-Z_*]+$", sanitized):
        return None
    try:
        val = eval(sanitized, {"__builtins__": {}}, allowed)  # noqa: S307
        if isinstance(val, (int, float)):
            return round(val, 8) if isinstance(val, float) else val
    except Exception:
        return None
    return None


def _detect_os_actions(prompt: str):
    low = prompt.lower().strip()
    actions = []

    # Open app detection
    open_match = re.search(r"\b(?:open|launch|start|show)\s+(?:the\s+)?([a-z\s]+?)(?:\s+app|\s+window|$|[.,!?])", low)
    if open_match:
        target = open_match.group(1).strip()
        for key, app_id in APP_CATALOG_MAP.items():
            if key == target or key in target:
                actions.append({"type": "open_app", "appId": app_id, "label": key.title()})
                break

    # Theme switching
    if re.search(r"\b(dark mode|dark theme|switch to dark|enable dark)\b", low):
        actions.append({"type": "set_theme", "theme": "dark"})
    elif re.search(r"\b(light mode|light theme|switch to light|enable light)\b", low):
        actions.append({"type": "set_theme", "theme": "light"})

    # Spotlight / Lock / DND
    if "lock screen" in low or "lock the screen" in low:
        actions.append({"type": "lock_screen"})
    if "spotlight" in low and ("open" in low or "show" in low):
        actions.append({"type": "open_spotlight"})
    if "do not disturb" in low:
        enable = "off" not in low and "disable" not in low
        actions.append({"type": "set_dnd", "enabled": enable})

    return actions


def _call_gemini_if_configured(prompt: str, context_summary: str) -> str | None:
    api_key = Config.GEMINI_API_KEY
    if not api_key:
        return None
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
        system_note = (
            "You are Connect AI, the intelligent built-in assistant for CONNECT OS (a macOS-inspired web operating system). "
            "Be concise, helpful, and format with clean Markdown. User workspace context: " + context_summary
        )
        payload = {
            "contents": [{"parts": [{"text": f"{system_note}\n\nUser: {prompt}"}]}],
            "generationConfig": {"temperature": 0.6, "maxOutputTokens": 700},
        }
        resp = requests.post(url, json=payload, timeout=12)
        if resp.status_code == 200:
            data = resp.json()
            candidates = data.get("candidates", [])
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                if parts:
                    return parts[0].get("text")
    except Exception:
        return None
    return None


def _local_ai_response(prompt: str, username: str, stats: dict) -> str:
    low = prompt.lower().strip()

    # Summarization request
    if low.startswith("summarize:") or low.startswith("summarize ") or "summarize the following" in low:
        body = re.sub(r"^(?:please\s+)?summarize(?:\s+the\s+following|\s+this)?[:\s-]*", "", prompt, flags=re.IGNORECASE).strip()
        if len(body) > 30:
            return _extractive_summarize(body)
        return "Paste the text or note content after `summarize:` and I'll distill it into crisp key points!"

    # Math evaluation
    math_match = re.match(r"^(?:calculate|compute|what is|eval|=)\s*(.+)$", low)
    if math_match:
        res = _safe_math_eval(math_match.group(1).rstrip("?"))
        if res is not None:
            return f"The result of `{math_match.group(1).strip()}` is **{res}**."
    direct_math = _safe_math_eval(prompt)
    if direct_math is not None and any(op in prompt for op in "+-*/^"):
        return f"`{prompt.strip()}` = **{direct_math}**"

    # OS navigation & help
    if any(k in low for k in ["shortcut", "keyboard", "hotkey"]):
        return (
            "Here are the main **CONNECT OS** keyboard shortcuts:\n"
            "- `Alt + Space` or `Ctrl + K` — Open Spotlight Universal Search\n"
            "- `Alt + L` — Lock Screen\n"
            "- `Alt + W` — Close active window\n"
            "- `Alt + M` — Minimize active window\n"
            "- `Alt + Tab` — Cycle open windows\n"
            "- `Alt + 1 / 2 / 3` — Switch Virtual Desktops\n"
            "- `Alt + Left / Right` — Snap active window left/right"
        )

    if any(k in low for k in ["storage", "files", "notes", "workspace", "status", "stats"]):
        return (
            f"Here is your live **CONNECT OS** workspace summary, {username}:\n"
            f"- **Cloud Files & Folders:** {stats['files_count']} items ({stats['storage_kb']} KB used in MongoDB Atlas)\n"
            f"- **Saved Notes:** {stats['notes_count']}\n"
            f"- **Calendar Events:** {stats['events_count']}\n"
            f"- **Offline Cache:** IndexedDB + Service Worker active"
        )

    if any(k in low for k in ["what can you do", "help", "features", "apps"]):
        return (
            f"Hi {username}! I'm **Connect AI**, your integrated CONNECT OS assistant. I can:\n"
            "1. **Navigate & Control CONNECT OS** — Try *\"Open Terminal\"*, *\"Switch to dark mode\"*, or *\"Open Settings\"*.\n"
            "2. **Summarize Text & Notes** — Paste text after `summarize:` or click **Summarize with AI** inside Notes.\n"
            "3. **Quick Calculations** — Ask `calculate (24 * 7) + sqrt(144)`.\n"
            "4. **Workspace Insights & Coding Tips** — Ask about your files, shortcuts, Python/Flask, or web tech."
        )

    if any(k in low for k in ["hello", "hi ", "hey", "greetings"]) or low in ("hi", "hello", "hey"):
        return f"Hello {username}! Welcome to **CONNECT OS**. Ask me to open an app, toggle dark mode, summarize text, solve math, or inspect your workspace."

    if "python" in low or "flask" in low:
        return (
            "**Python & Flask in CONNECT OS:**\n"
            "CONNECT OS runs on a modular Python Flask backend (`backend/app.py`) with Blueprints for Auth (`bcrypt` + `JWT`), "
            "Files, Notes, Calendar, AI, and Browser Reader Proxy, backed by **MongoDB Atlas**. "
            "You can also view or edit Python scripts like `hello_connect.py` in **Text Editor** or inspect files from **Terminal**!"
        )

    if "mongodb" in low or "database" in low:
        return (
            "**MongoDB Atlas Integration:**\n"
            f"Your profile, preferences, {stats['files_count']} virtual filesystem items, {stats['notes_count']} notes, "
            f"and {stats['events_count']} calendar events are stored persistently in MongoDB Atlas and cached locally in IndexedDB for offline access."
        )

    # General thoughtful fallback
    return (
        f"I received your prompt: *\"{prompt[:160]}\"*.\n\n"
        "I can help directly with **CONNECT OS navigation** (e.g., *\"open calculator\"*, *\"enable light mode\"*), "
        "**text summarization** (`summarize: <your text>`), **math** (`calculate ...`), and **workspace queries**. "
        "To enable full generative LLM replies via Gemini, set `GEMINI_API_KEY` in your Render/environment variables."
    )


@ai_bp.route("/chats", methods=["GET"])
@token_required
def list_chats():
    db = get_db()
    cursor = db.ai_chats.find({"user_id": g.user_id}).sort("updated_at", -1).limit(20)
    chats = []
    for doc in cursor:
        chats.append({
            "id": str(doc["_id"]),
            "title": doc.get("title", "New Conversation"),
            "messages": doc.get("messages", []),
            "updated_at": doc["updated_at"].isoformat() if doc.get("updated_at") else None,
        })
    return jsonify({"chats": chats}), 200


@ai_bp.route("/chats/<chat_id>", methods=["DELETE"])
@token_required
def delete_chat(chat_id):
    try:
        oid = ObjectId(chat_id)
    except InvalidId:
        return jsonify({"error": "Invalid chat ID."}), 400
    db = get_db()
    db.ai_chats.delete_one({"_id": oid, "user_id": g.user_id})
    return jsonify({"message": "Conversation deleted."}), 200


@ai_bp.route("/chat", methods=["POST"])
@token_required
def chat():
    data = request.get_json(silent=True) or {}
    prompt = (data.get("message") or "").strip()
    chat_id = data.get("chat_id")
    if not prompt:
        return jsonify({"error": "Message cannot be empty."}), 400

    db = get_db()
    files_cursor = list(db.files.find({"user_id": g.user_id, "is_trashed": False}, {"size": 1}))
    stats = {
        "files_count": len(files_cursor),
        "storage_kb": round(sum(f.get("size", 0) for f in files_cursor) / 1024, 1),
        "notes_count": db.notes.count_documents({"user_id": g.user_id}),
        "events_count": db.events.count_documents({"user_id": g.user_id}),
    }

    actions = _detect_os_actions(prompt)
    username = g.current_user.get("display_name") or g.current_user.get("username", "User")
    context_summary = f"User={username}, Files={stats['files_count']}, Notes={stats['notes_count']}, Events={stats['events_count']}"

    reply = _call_gemini_if_configured(prompt, context_summary)
    if not reply:
        if actions:
            action_desc = ", ".join(
                f"opened **{a['label']}**" if a["type"] == "open_app"
                else f"switched to **{a['theme']}** mode" if a["type"] == "set_theme"
                else a["type"].replace("_", " ")
                for a in actions
            )
            reply = f"Done! I've {action_desc} for you on **CONNECT OS**."
        else:
            reply = _local_ai_response(prompt, username, stats)

    now = datetime.now(timezone.utc)
    user_msg = {"role": "user", "text": prompt, "ts": now.isoformat()}
    ai_msg = {"role": "assistant", "text": reply, "actions": actions, "ts": now.isoformat()}

    oid = None
    if chat_id:
        try:
            oid = ObjectId(chat_id)
        except InvalidId:
            oid = None

    if oid and db.ai_chats.find_one({"_id": oid, "user_id": g.user_id}):
        db.ai_chats.update_one(
            {"_id": oid},
            {"$push": {"messages": {"$each": [user_msg, ai_msg]}}, "$set": {"updated_at": now}},
        )
        final_chat_id = str(oid)
    else:
        title = prompt[:45] + ("..." if len(prompt) > 45 else "")
        res = db.ai_chats.insert_one({
            "user_id": g.user_id,
            "title": title,
            "messages": [user_msg, ai_msg],
            "created_at": now,
            "updated_at": now,
        })
        final_chat_id = str(res.inserted_id)

    return jsonify({
        "chat_id": final_chat_id,
        "reply": reply,
        "actions": actions,
    }), 200

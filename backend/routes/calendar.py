from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g
from bson import ObjectId
from bson.errors import InvalidId
from backend.db import get_db
from backend.auth_utils import token_required

calendar_bp = Blueprint("calendar", __name__, url_prefix="/api")


def _oid(val):
    try:
        return ObjectId(val)
    except (InvalidId, TypeError):
        return None


def _serialize_event(doc):
    return {
        "id": str(doc["_id"]),
        "title": doc["title"],
        "date": doc["date"],
        "time": doc.get("time", "09:00"),
        "color": doc.get("color", "#0A84FF"),
        "description": doc.get("description", ""),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
    }


def _serialize_alarm(doc):
    return {
        "id": str(doc["_id"]),
        "time": doc["time"],
        "label": doc.get("label", "Alarm"),
        "enabled": bool(doc.get("enabled", True)),
    }


@calendar_bp.route("/calendar/events", methods=["GET"])
@token_required
def list_events():
    db = get_db()
    cursor = db.events.find({"user_id": g.user_id}).sort([("date", 1), ("time", 1)])
    return jsonify({"events": [_serialize_event(d) for d in cursor]}), 200


@calendar_bp.route("/calendar/events", methods=["POST"])
@token_required
def create_event():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    date = (data.get("date") or "").strip()
    if not title or not date:
        return jsonify({"error": "Event title and date are required."}), 400

    doc = {
        "user_id": g.user_id,
        "title": title[:160],
        "date": date[:20],
        "time": (data.get("time") or "09:00")[:10],
        "color": (data.get("color") or "#0A84FF")[:20],
        "description": (data.get("description") or "")[:500],
        "created_at": datetime.now(timezone.utc),
    }
    db = get_db()
    res = db.events.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"event": _serialize_event(doc)}), 201


@calendar_bp.route("/calendar/events/<event_id>", methods=["PUT", "PATCH"])
@token_required
def update_event(event_id):
    oid = _oid(event_id)
    if not oid:
        return jsonify({"error": "Invalid event ID."}), 400
    db = get_db()
    if not db.events.find_one({"_id": oid, "user_id": g.user_id}):
        return jsonify({"error": "Event not found."}), 404

    data = request.get_json(silent=True) or {}
    updates = {}
    for key in ("title", "date", "time", "color", "description"):
        if key in data:
            updates[key] = str(data[key]).strip()
    if updates:
        db.events.update_one({"_id": oid}, {"$set": updates})
    updated = db.events.find_one({"_id": oid})
    return jsonify({"event": _serialize_event(updated)}), 200


@calendar_bp.route("/calendar/events/<event_id>", methods=["DELETE"])
@token_required
def delete_event(event_id):
    oid = _oid(event_id)
    if not oid:
        return jsonify({"error": "Invalid event ID."}), 400
    db = get_db()
    res = db.events.delete_one({"_id": oid, "user_id": g.user_id})
    if res.deleted_count == 0:
        return jsonify({"error": "Event not found."}), 404
    return jsonify({"message": "Event deleted."}), 200


@calendar_bp.route("/alarms", methods=["GET"])
@token_required
def list_alarms():
    db = get_db()
    cursor = db.alarms.find({"user_id": g.user_id}).sort("time", 1)
    return jsonify({"alarms": [_serialize_alarm(d) for d in cursor]}), 200


@calendar_bp.route("/alarms", methods=["POST"])
@token_required
def create_alarm():
    data = request.get_json(silent=True) or {}
    time_str = (data.get("time") or "").strip()
    if not time_str:
        return jsonify({"error": "Alarm time is required."}), 400

    doc = {
        "user_id": g.user_id,
        "time": time_str[:10],
        "label": (data.get("label") or "Alarm").strip()[:80],
        "enabled": bool(data.get("enabled", True)),
        "created_at": datetime.now(timezone.utc),
    }
    db = get_db()
    res = db.alarms.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"alarm": _serialize_alarm(doc)}), 201


@calendar_bp.route("/alarms/<alarm_id>", methods=["PUT", "PATCH"])
@token_required
def update_alarm(alarm_id):
    oid = _oid(alarm_id)
    if not oid:
        return jsonify({"error": "Invalid alarm ID."}), 400
    db = get_db()
    if not db.alarms.find_one({"_id": oid, "user_id": g.user_id}):
        return jsonify({"error": "Alarm not found."}), 404
    data = request.get_json(silent=True) or {}
    updates = {}
    if "time" in data:
        updates["time"] = str(data["time"]).strip()[:10]
    if "label" in data:
        updates["label"] = str(data["label"]).strip()[:80]
    if "enabled" in data:
        updates["enabled"] = bool(data["enabled"])
    if updates:
        db.alarms.update_one({"_id": oid}, {"$set": updates})
    updated = db.alarms.find_one({"_id": oid})
    return jsonify({"alarm": _serialize_alarm(updated)}), 200


@calendar_bp.route("/alarms/<alarm_id>", methods=["DELETE"])
@token_required
def delete_alarm(alarm_id):
    oid = _oid(alarm_id)
    if not oid:
        return jsonify({"error": "Invalid alarm ID."}), 400
    db = get_db()
    res = db.alarms.delete_one({"_id": oid, "user_id": g.user_id})
    if res.deleted_count == 0:
        return jsonify({"error": "Alarm not found."}), 404
    return jsonify({"message": "Alarm deleted."}), 200


def _serialize_reminder(doc):
    return {
        "id": str(doc["_id"]),
        "title": doc["title"],
        "due_date": doc.get("due_date", ""),
        "priority": doc.get("priority", "normal"),
        "flagged": bool(doc.get("flagged", False)),
        "completed": bool(doc.get("completed", False)),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
    }


@calendar_bp.route("/reminders", methods=["GET"])
@token_required
def list_reminders():
    db = get_db()
    cursor = db.reminders.find({"user_id": g.user_id}).sort([("completed", 1), ("created_at", -1)])
    return jsonify({"reminders": [_serialize_reminder(d) for d in cursor]}), 200


@calendar_bp.route("/reminders", methods=["POST"])
@token_required
def create_reminder():
    data = request.get_json(silent=True) or {}
    title = (data.get("title") or "").strip()
    if not title:
        return jsonify({"error": "Reminder title is required."}), 400
    doc = {
        "user_id": g.user_id,
        "title": title[:200],
        "due_date": (data.get("due_date") or "")[:20],
        "priority": data.get("priority") if data.get("priority") in ("low", "normal", "high") else "normal",
        "flagged": bool(data.get("flagged", False)),
        "completed": False,
        "created_at": datetime.now(timezone.utc),
    }
    db = get_db()
    res = db.reminders.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"reminder": _serialize_reminder(doc)}), 201


@calendar_bp.route("/reminders/<rem_id>", methods=["PUT", "PATCH"])
@token_required
def update_reminder(rem_id):
    oid = _oid(rem_id)
    if not oid:
        return jsonify({"error": "Invalid reminder ID."}), 400
    db = get_db()
    if not db.reminders.find_one({"_id": oid, "user_id": g.user_id}):
        return jsonify({"error": "Reminder not found."}), 404
    data = request.get_json(silent=True) or {}
    updates = {}
    if "title" in data and str(data["title"]).strip():
        updates["title"] = str(data["title"]).strip()[:200]
    if "due_date" in data:
        updates["due_date"] = str(data["due_date"])[:20]
    if "priority" in data and data["priority"] in ("low", "normal", "high"):
        updates["priority"] = data["priority"]
    if "flagged" in data:
        updates["flagged"] = bool(data["flagged"])
    if "completed" in data:
        updates["completed"] = bool(data["completed"])
    if updates:
        db.reminders.update_one({"_id": oid}, {"$set": updates})
    updated = db.reminders.find_one({"_id": oid})
    return jsonify({"reminder": _serialize_reminder(updated)}), 200


@calendar_bp.route("/reminders/<rem_id>", methods=["DELETE"])
@token_required
def delete_reminder(rem_id):
    oid = _oid(rem_id)
    if not oid:
        return jsonify({"error": "Invalid reminder ID."}), 400
    db = get_db()
    res = db.reminders.delete_one({"_id": oid, "user_id": g.user_id})
    if res.deleted_count == 0:
        return jsonify({"error": "Reminder not found."}), 404
    return jsonify({"message": "Reminder deleted."}), 200

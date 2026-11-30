from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g
from backend.db import get_db, DEFAULT_PREFERENCES
from backend.auth_utils import token_required

preferences_bp = Blueprint("preferences", __name__, url_prefix="/api/preferences")

ALLOWED_PREF_KEYS = set(DEFAULT_PREFERENCES.keys())


@preferences_bp.route("", methods=["GET"])
@token_required
def get_preferences():
    db = get_db()
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0})
    if not prefs:
        prefs = dict(DEFAULT_PREFERENCES)
        prefs["user_id"] = g.user_id
        prefs["updated_at"] = datetime.now(timezone.utc)
        db.preferences.insert_one(prefs)
        prefs.pop("_id", None)
    return jsonify({"preferences": prefs}), 200


@preferences_bp.route("", methods=["PUT", "PATCH"])
@token_required
def update_preferences():
    data = request.get_json(silent=True) or {}
    updates = {k: v for k, v in data.items() if k in ALLOWED_PREF_KEYS}
    updates["updated_at"] = datetime.now(timezone.utc)

    db = get_db()
    db.preferences.update_one(
        {"user_id": g.user_id},
        {"$set": updates, "$setOnInsert": {"user_id": g.user_id}},
        upsert=True,
    )
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0})
    return jsonify({"preferences": prefs}), 200

from datetime import datetime, timezone
import re
from flask import Blueprint, request, jsonify, g
from pymongo.errors import DuplicateKeyError
from bson import ObjectId
from backend.db import get_db, seed_user_workspace, DEFAULT_PREFERENCES
from backend.auth_utils import (
    hash_password,
    verify_password,
    create_jwt_token,
    token_required,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _serialize_user(user_doc, prefs_doc=None):
    return {
        "id": str(user_doc["_id"]),
        "username": user_doc["username"],
        "display_name": user_doc.get("display_name", user_doc["username"]),
        "email": user_doc["email"],
        "avatar": (prefs_doc or {}).get("avatar", user_doc.get("avatar", "aurora-1")),
        "created_at": user_doc["created_at"].isoformat() if user_doc.get("created_at") else None,
    }


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    display_name = (data.get("display_name") or username).strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if len(username) < 2 or len(username) > 32:
        return jsonify({"error": "Username must be between 2 and 32 characters."}), 400
    if not re.match(r"^[a-zA-Z0-9_.-]+$", username):
        return jsonify({"error": "Username may only contain letters, numbers, underscores, dots, and hyphens."}), 400
    if not EMAIL_REGEX.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    db = get_db()
    now = datetime.now(timezone.utc)
    user_doc = {
        "username": username,
        "display_name": display_name or username,
        "email": email,
        "password_hash": hash_password(password),
        "avatar": "aurora-1",
        "created_at": now,
        "last_login": now,
    }

    try:
        res = db.users.insert_one(user_doc)
        user_id = str(res.inserted_id)
        user_doc["_id"] = res.inserted_id
        seed_user_workspace(db, user_id, display_name or username)
    except DuplicateKeyError:
        return jsonify({"error": "An account with this email or username already exists."}), 409

    token, _, _ = create_jwt_token(user_id, username, email)
    prefs = db.preferences.find_one({"user_id": user_id}, {"_id": 0}) or dict(DEFAULT_PREFERENCES)
    return jsonify({
        "token": token,
        "user": _serialize_user(user_doc, prefs),
        "preferences": prefs,
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    identifier = (data.get("identifier") or data.get("email") or data.get("username") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Username/email and password are required."}), 400

    db = get_db()
    user = db.users.find_one({
        "$or": [
            {"email": identifier.lower()},
            {"username": identifier},
        ]
    })

    if not user or not verify_password(password, user.get("password_hash", "")):
        return jsonify({"error": "Invalid credentials. Please check your username and password."}), 401

    user_id = str(user["_id"])
    db.users.update_one({"_id": user["_id"]}, {"$set": {"last_login": datetime.now(timezone.utc)}})

    prefs = db.preferences.find_one({"user_id": user_id}, {"_id": 0})
    if not prefs:
        seed_user_workspace(db, user_id, user.get("display_name", user["username"]))
        prefs = db.preferences.find_one({"user_id": user_id}, {"_id": 0}) or dict(DEFAULT_PREFERENCES)

    token, _, _ = create_jwt_token(user_id, user["username"], user["email"])
    return jsonify({
        "token": token,
        "user": _serialize_user(user, prefs),
        "preferences": prefs,
    }), 200


@auth_bp.route("/logout", methods=["POST"])
@token_required
def logout():
    payload = g.jwt_payload
    jti = payload.get("jti")
    exp = payload.get("exp")
    if jti:
        db = get_db()
        expires_at = datetime.fromtimestamp(exp, tz=timezone.utc) if isinstance(exp, (int, float)) else datetime.now(timezone.utc)
        db.token_blocklist.update_one(
            {"jti": jti},
            {"$set": {"jti": jti, "expires_at": expires_at}},
            upsert=True,
        )
    return jsonify({"message": "Logged out successfully."}), 200


@auth_bp.route("/me", methods=["GET"])
@token_required
def me():
    db = get_db()
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0}) or dict(DEFAULT_PREFERENCES)
    return jsonify({
        "user": _serialize_user(g.current_user, prefs),
        "preferences": prefs,
    }), 200


@auth_bp.route("/verify-password", methods=["POST"])
@token_required
def verify_lock_password():
    data = request.get_json(silent=True) or {}
    password = data.get("password") or ""
    if not verify_password(password, g.current_user.get("password_hash", "")):
        return jsonify({"valid": False, "error": "Incorrect password."}), 401
    return jsonify({"valid": True}), 200


@auth_bp.route("/profile", methods=["PUT"])
@token_required
def update_profile():
    data = request.get_json(silent=True) or {}
    updates = {}
    if "display_name" in data and str(data["display_name"]).strip():
        updates["display_name"] = str(data["display_name"]).strip()[:50]
    if "avatar" in data and str(data["avatar"]).strip():
        updates["avatar"] = str(data["avatar"]).strip()[:256]

    db = get_db()
    if updates:
        db.users.update_one({"_id": ObjectId(g.user_id)}, {"$set": updates})
        if "avatar" in updates:
            db.preferences.update_one(
                {"user_id": g.user_id},
                {"$set": {"avatar": updates["avatar"], "updated_at": datetime.now(timezone.utc)}},
                upsert=True,
            )

    user = db.users.find_one({"_id": ObjectId(g.user_id)})
    prefs = db.preferences.find_one({"user_id": g.user_id}, {"_id": 0}) or dict(DEFAULT_PREFERENCES)
    return jsonify({"user": _serialize_user(user, prefs)}), 200


@auth_bp.route("/change-password", methods=["POST"])
@token_required
def change_password():
    data = request.get_json(silent=True) or {}
    current_pw = data.get("current_password") or ""
    new_pw = data.get("new_password") or ""

    if not verify_password(current_pw, g.current_user.get("password_hash", "")):
        return jsonify({"error": "Current password is incorrect."}), 401
    if len(new_pw) < 6:
        return jsonify({"error": "New password must be at least 6 characters long."}), 400

    db = get_db()
    db.users.update_one(
        {"_id": ObjectId(g.user_id)},
        {"$set": {"password_hash": hash_password(new_pw)}},
    )
    return jsonify({"message": "Password updated successfully."}), 200

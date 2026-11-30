from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g
from bson import ObjectId
from bson.errors import InvalidId
from backend.db import get_db
from backend.auth_utils import token_required

notes_bp = Blueprint("notes", __name__, url_prefix="/api/notes")


def _serialize_note(doc):
    return {
        "id": str(doc["_id"]),
        "title": doc.get("title", "Untitled Note"),
        "folder": doc.get("folder", "General"),
        "content": doc.get("content", ""),
        "pinned": bool(doc.get("pinned", False)),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
        "updated_at": doc["updated_at"].isoformat() if doc.get("updated_at") else None,
    }


def _oid(val):
    try:
        return ObjectId(val)
    except (InvalidId, TypeError):
        return None


@notes_bp.route("", methods=["GET"])
@token_required
def list_notes():
    db = get_db()
    q = (request.args.get("q") or "").strip()
    folder = (request.args.get("folder") or "").strip()

    query = {"user_id": g.user_id}
    if folder and folder != "All":
        query["folder"] = folder
    if q:
        query["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"content": {"$regex": q, "$options": "i"}},
        ]

    cursor = db.notes.find(query).sort([("pinned", -1), ("updated_at", -1)])
    return jsonify({"notes": [_serialize_note(d) for d in cursor]}), 200


@notes_bp.route("", methods=["POST"])
@token_required
def create_note():
    data = request.get_json(silent=True) or {}
    now = datetime.now(timezone.utc)
    doc = {
        "user_id": g.user_id,
        "title": (data.get("title") or "Untitled Note").strip()[:200],
        "folder": (data.get("folder") or "General").strip()[:60],
        "content": data.get("content") or "",
        "pinned": bool(data.get("pinned", False)),
        "created_at": now,
        "updated_at": now,
    }
    db = get_db()
    res = db.notes.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"note": _serialize_note(doc)}), 201


@notes_bp.route("/<note_id>", methods=["PUT", "PATCH"])
@token_required
def update_note(note_id):
    oid = _oid(note_id)
    if not oid:
        return jsonify({"error": "Invalid note ID."}), 400
    db = get_db()
    if not db.notes.find_one({"_id": oid, "user_id": g.user_id}):
        return jsonify({"error": "Note not found."}), 404

    data = request.get_json(silent=True) or {}
    updates = {"updated_at": datetime.now(timezone.utc)}
    if "title" in data:
        updates["title"] = (str(data["title"]) or "Untitled Note").strip()[:200]
    if "folder" in data:
        updates["folder"] = (str(data["folder"]) or "General").strip()[:60]
    if "content" in data:
        updates["content"] = str(data["content"])
    if "pinned" in data:
        updates["pinned"] = bool(data["pinned"])

    db.notes.update_one({"_id": oid}, {"$set": updates})
    updated = db.notes.find_one({"_id": oid})
    return jsonify({"note": _serialize_note(updated)}), 200


@notes_bp.route("/<note_id>", methods=["DELETE"])
@token_required
def delete_note(note_id):
    oid = _oid(note_id)
    if not oid:
        return jsonify({"error": "Invalid note ID."}), 400
    db = get_db()
    res = db.notes.delete_one({"_id": oid, "user_id": g.user_id})
    if res.deleted_count == 0:
        return jsonify({"error": "Note not found."}), 404
    return jsonify({"message": "Note deleted."}), 200

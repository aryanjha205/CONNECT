import base64
import mimetypes
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, g, Response
from bson import ObjectId
from bson.errors import InvalidId
from backend.db import get_db
from backend.auth_utils import token_required

files_bp = Blueprint("files", __name__, url_prefix="/api/files")

MAX_FILE_BYTES = 12 * 1024 * 1024  # 12 MB per file for MongoDB document safety


def _serialize_file(doc, include_content=False):
    out = {
        "id": str(doc["_id"]),
        "parent_id": doc.get("parent_id", "root"),
        "name": doc["name"],
        "type": doc["type"],
        "mime_type": doc.get("mime_type", "application/octet-stream"),
        "size": doc.get("size", 0),
        "is_base64": doc.get("is_base64", False),
        "is_starred": doc.get("is_starred", False),
        "is_trashed": doc.get("is_trashed", False),
        "system_key": doc.get("system_key"),
        "created_at": doc["created_at"].isoformat() if doc.get("created_at") else None,
        "updated_at": doc["updated_at"].isoformat() if doc.get("updated_at") else None,
    }
    if include_content:
        out["content"] = doc.get("content", "")
    return out


def _oid(val):
    try:
        return ObjectId(val)
    except (InvalidId, TypeError):
        return None


@files_bp.route("", methods=["GET"])
@token_required
def list_files():
    db = get_db()
    parent_id = request.args.get("parent_id")
    trashed = request.args.get("trashed", "false").lower() == "true"
    starred = request.args.get("starred", "false").lower() == "true"
    search = (request.args.get("q") or "").strip()
    all_files = request.args.get("all", "false").lower() == "true"
    sort_by = request.args.get("sort", "name")
    order = -1 if request.args.get("order", "asc") == "desc" else 1

    query = {"user_id": g.user_id, "is_trashed": trashed}
    if not all_files and not trashed and not starred and not search:
        query["parent_id"] = parent_id or "root"
    if starred:
        query["is_starred"] = True
        query["is_trashed"] = False
    if search:
        query["name"] = {"$regex": search, "$options": "i"}

    sort_field = sort_by if sort_by in ("name", "size", "updated_at", "type") else "name"
    projection = {"content": 0}
    cursor = db.files.find(query, projection).sort([("type", -1), (sort_field, order)])
    items = [_serialize_file(d, include_content=False) for d in cursor]
    return jsonify({"files": items}), 200


@files_bp.route("/<file_id>", methods=["GET"])
@token_required
def get_file(file_id):
    oid = _oid(file_id)
    if not oid:
        return jsonify({"error": "Invalid file ID."}), 400
    db = get_db()
    doc = db.files.find_one({"_id": oid, "user_id": g.user_id})
    if not doc:
        return jsonify({"error": "File not found."}), 404
    return jsonify({"file": _serialize_file(doc, include_content=True)}), 200


@files_bp.route("/folder", methods=["POST"])
@token_required
def create_folder():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    parent_id = data.get("parent_id") or "root"
    if not name:
        return jsonify({"error": "Folder name is required."}), 400

    db = get_db()
    existing = db.files.find_one({
        "user_id": g.user_id,
        "parent_id": parent_id,
        "name": name,
        "is_trashed": False,
    })
    if existing:
        return jsonify({"error": f"'{name}' already exists in this folder."}), 409

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": g.user_id,
        "parent_id": parent_id,
        "name": name[:120],
        "type": "folder",
        "mime_type": "inode/directory",
        "size": 0,
        "content": "",
        "is_base64": False,
        "is_starred": False,
        "is_trashed": False,
        "created_at": now,
        "updated_at": now,
    }
    res = db.files.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"file": _serialize_file(doc)}), 201


@files_bp.route("/file", methods=["POST"])
@token_required
def create_or_upload_file():
    db = get_db()
    now = datetime.now(timezone.utc)

    # Support multipart upload OR JSON file creation
    if request.content_type and "multipart/form-data" in request.content_type:
        uploaded = request.files.get("file")
        if not uploaded or not uploaded.filename:
            return jsonify({"error": "No file uploaded."}), 400
        parent_id = request.form.get("parent_id") or "root"
        raw_bytes = uploaded.read()
        if len(raw_bytes) > MAX_FILE_BYTES:
            return jsonify({"error": "File exceeds 12 MB limit."}), 413

        name = uploaded.filename.strip()[:160]
        mime_type = uploaded.mimetype or mimetypes.guess_type(name)[0] or "application/octet-stream"
        is_text = mime_type.startswith("text/") or mime_type in (
            "application/json",
            "application/javascript",
            "image/svg+xml",
            "application/xml",
        )
        if is_text:
            try:
                content = raw_bytes.decode("utf-8")
                is_base64 = False
            except UnicodeDecodeError:
                content = base64.b64encode(raw_bytes).decode("ascii")
                is_base64 = True
        else:
            content = base64.b64encode(raw_bytes).decode("ascii")
            is_base64 = True
        size = len(raw_bytes)
    else:
        data = request.get_json(silent=True) or {}
        name = (data.get("name") or "").strip()[:160]
        if not name:
            return jsonify({"error": "File name is required."}), 400
        parent_id = data.get("parent_id") or "root"
        content = data.get("content") or ""
        is_base64 = bool(data.get("is_base64", False))
        mime_type = data.get("mime_type") or mimetypes.guess_type(name)[0] or "text/plain"
        size = len(base64.b64decode(content)) if is_base64 and content else len(content.encode("utf-8"))
        if size > MAX_FILE_BYTES:
            return jsonify({"error": "File exceeds 12 MB limit."}), 413

    # Deduplicate filename if collision
    base_name = name
    counter = 1
    while db.files.find_one({"user_id": g.user_id, "parent_id": parent_id, "name": name, "is_trashed": False}):
        if "." in base_name:
            stem, ext = base_name.rsplit(".", 1)
            name = f"{stem} ({counter}).{ext}"
        else:
            name = f"{base_name} ({counter})"
        counter += 1

    doc = {
        "user_id": g.user_id,
        "parent_id": parent_id,
        "name": name,
        "type": "file",
        "mime_type": mime_type,
        "size": size,
        "content": content,
        "is_base64": is_base64,
        "is_starred": False,
        "is_trashed": False,
        "created_at": now,
        "updated_at": now,
    }
    res = db.files.insert_one(doc)
    doc["_id"] = res.inserted_id
    return jsonify({"file": _serialize_file(doc)}), 201


@files_bp.route("/<file_id>", methods=["PUT", "PATCH"])
@token_required
def update_file(file_id):
    oid = _oid(file_id)
    if not oid:
        return jsonify({"error": "Invalid file ID."}), 400
    db = get_db()
    doc = db.files.find_one({"_id": oid, "user_id": g.user_id})
    if not doc:
        return jsonify({"error": "File not found."}), 404

    data = request.get_json(silent=True) or {}
    updates = {"updated_at": datetime.now(timezone.utc)}

    if "name" in data and str(data["name"]).strip():
        updates["name"] = str(data["name"]).strip()[:160]
    if "parent_id" in data:
        updates["parent_id"] = data["parent_id"]
    if "is_starred" in data:
        updates["is_starred"] = bool(data["is_starred"])
    if "is_trashed" in data:
        updates["is_trashed"] = bool(data["is_trashed"])
    if "content" in data and doc["type"] == "file":
        content = data["content"]
        is_base64 = bool(data.get("is_base64", doc.get("is_base64", False)))
        updates["content"] = content
        updates["is_base64"] = is_base64
        updates["size"] = len(base64.b64decode(content)) if is_base64 and content else len(content.encode("utf-8"))

    db.files.update_one({"_id": oid}, {"$set": updates})
    updated = db.files.find_one({"_id": oid})
    return jsonify({"file": _serialize_file(updated, include_content=False)}), 200


@files_bp.route("/<file_id>/download", methods=["GET"])
@token_required
def download_file(file_id):
    oid = _oid(file_id)
    if not oid:
        return jsonify({"error": "Invalid file ID."}), 400
    db = get_db()
    doc = db.files.find_one({"_id": oid, "user_id": g.user_id, "type": "file"})
    if not doc:
        return jsonify({"error": "File not found."}), 404

    content = doc.get("content", "")
    if doc.get("is_base64"):
        raw = base64.b64decode(content)
    else:
        raw = content.encode("utf-8")

    return Response(
        raw,
        mimetype=doc.get("mime_type", "application/octet-stream"),
        headers={"Content-Disposition": f'attachment; filename="{doc["name"]}"'},
    )


@files_bp.route("/<file_id>", methods=["DELETE"])
@token_required
def delete_file(file_id):
    oid = _oid(file_id)
    if not oid:
        return jsonify({"error": "Invalid file ID."}), 400
    db = get_db()
    doc = db.files.find_one({"_id": oid, "user_id": g.user_id})
    if not doc:
        return jsonify({"error": "File not found."}), 404

    permanent = request.args.get("permanent", "false").lower() == "true"
    if permanent or doc.get("is_trashed"):
        # Recursively delete children if folder
        if doc["type"] == "folder":
            _delete_children_recursive(db, g.user_id, str(doc["_id"]))
        db.files.delete_one({"_id": oid})
        return jsonify({"message": "Permanently deleted."}), 200

    db.files.update_one(
        {"_id": oid},
        {"$set": {"is_trashed": True, "updated_at": datetime.now(timezone.utc)}},
    )
    return jsonify({"message": "Moved to Trash."}), 200


def _delete_children_recursive(db, user_id, folder_id):
    children = list(db.files.find({"user_id": user_id, "parent_id": folder_id}, {"_id": 1, "type": 1}))
    for child in children:
        if child["type"] == "folder":
            _delete_children_recursive(db, user_id, str(child["_id"]))
        db.files.delete_one({"_id": child["_id"]})

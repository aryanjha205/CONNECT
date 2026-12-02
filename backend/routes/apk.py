import base64
import io
import ipaddress
import re
import socket
import zipfile
from datetime import datetime, timezone
from urllib.parse import urlparse
import requests
from bson import ObjectId
from bson.errors import InvalidId
from flask import Blueprint, request, jsonify, g
from backend.db import get_db
from backend.auth_utils import token_required

apk_bp = Blueprint("apk", __name__, url_prefix="/api/apk")

MAX_APK_BYTES = 24 * 1024 * 1024


def _is_safe_apk_url(raw_url: str) -> tuple[bool, str]:
    try:
        parsed = urlparse(raw_url)
    except Exception:
        return False, "Invalid URL."
    if parsed.scheme not in ("http", "https"):
        return False, "Only http and https URLs are supported."
    host = parsed.hostname
    if not host or host.lower() in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return False, "Local URLs are blocked."
    try:
        ip = ipaddress.ip_address(socket.gethostbyname(host))
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False, "Private network URLs are blocked."
    except Exception:
        pass
    return True, raw_url


def _extract_manifest_strings(raw_bytes: bytes) -> dict:
    """Extract readable ASCII/UTF-16LE strings from Android binary XML manifest."""
    ascii_strs = re.findall(rb"[a-zA-Z0-9._:/-]{4,80}", raw_bytes)
    utf16_strs = re.findall(rb"(?:[a-zA-Z0-9._:/-]\x00){4,80}", raw_bytes)
    decoded = [s.decode("ascii", errors="ignore") for s in ascii_strs]
    decoded += [s.decode("utf-16le", errors="ignore") for s in utf16_strs]

    pkg_name = None
    for s in decoded:
        if re.match(r"^[a-z][a-z0-9_]*(\.[a-z0-9_]+){2,}$", s) and not s.startswith(("android.", "schemas.")):
            pkg_name = s
            break

    permissions = sorted({
        s.split(".")[-1]
        for s in decoded
        if "android.permission." in s
    })[:20]

    activities = [
        s for s in decoded
        if ("Activity" in s or "Main" in s) and "." in s and len(s) < 70
    ][:6]

    return {
        "package_name": pkg_name,
        "permissions": permissions,
        "activities": activities,
    }


def _inspect_apk_bytes(raw_bytes: bytes, filename: str) -> dict:
    if len(raw_bytes) > MAX_APK_BYTES:
        raise ValueError("APK exceeds 20 MB limit.")

    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("Invalid APK file (not a valid Android ZIP package).") from exc

    names = zf.namelist()
    has_manifest = "AndroidManifest.xml" in names
    has_dex = any(n.endswith(".dex") for n in names)

    manifest_info = {"package_name": None, "permissions": [], "activities": []}
    if has_manifest:
        try:
            manifest_info = _extract_manifest_strings(zf.read("AndroidManifest.xml"))
        except Exception:
            pass

    # Look for app icon PNG inside res/
    icon_b64 = ""
    icon_candidates = [
        n for n in names
        if n.lower().endswith(".png") and ("ic_launcher" in n.lower() or "icon" in n.lower())
    ]
    icon_candidates.sort(key=lambda x: ("xxxhdpi" not in x, "xxhdpi" not in x, "xhdpi" not in x, len(x)))
    if icon_candidates:
        try:
            icon_bytes = zf.read(icon_candidates[0])
            if len(icon_bytes) < 250_000:
                icon_b64 = "data:image/png;base64," + base64.b64encode(icon_bytes).decode("ascii")
        except Exception:
            icon_b64 = ""

    clean_title = re.sub(r"\.apk$", "", filename, flags=re.IGNORECASE).replace("_", " ").replace("-", " ").strip() or "Android App"
    return {
        "app_name": clean_title[:60],
        "filename": filename,
        "size": len(raw_bytes),
        "package_name": manifest_info["package_name"] or f"com.connectos.apk.{re.sub(r'[^a-z0-9]', '', clean_title.lower()) or 'app'}",
        "has_manifest": has_manifest,
        "has_dex": has_dex,
        "permissions": manifest_info["permissions"],
        "activities": manifest_info["activities"],
        "entry_count": len(names),
        "sample_entries": names[:35],
        "icon_data_url": icon_b64,
    }


def _serialize_apk(doc):
    return {
        "id": str(doc["_id"]),
        "app_name": doc["app_name"],
        "filename": doc["filename"],
        "package_name": doc["package_name"],
        "size": doc.get("size", 0),
        "permissions": doc.get("permissions", []),
        "activities": doc.get("activities", []),
        "entry_count": doc.get("entry_count", 0),
        "sample_entries": doc.get("sample_entries", []),
        "icon_data_url": doc.get("icon_data_url", ""),
        "installed_at": doc["installed_at"].isoformat() if doc.get("installed_at") else None,
    }


@apk_bp.route("/inspect", methods=["POST"])
@token_required
def inspect_apk():
    db = get_db()
    if request.content_type and "multipart/form-data" in request.content_type:
        uploaded = request.files.get("file")
        if not uploaded or not uploaded.filename:
            return jsonify({"error": "No .apk file uploaded."}), 400
        raw = uploaded.read()
        filename = uploaded.filename
    else:
        data = request.get_json(silent=True) or {}
        file_id = data.get("file_id")
        if not file_id:
            return jsonify({"error": "Provide an .apk file upload or file_id."}), 400
        try:
            oid = ObjectId(file_id)
        except InvalidId:
            return jsonify({"error": "Invalid file ID."}), 400
        doc = db.files.find_one({"_id": oid, "user_id": g.user_id, "type": "file"})
        if not doc:
            return jsonify({"error": "APK file not found in Finder."}), 404
        raw = base64.b64decode(doc["content"]) if doc.get("is_base64") else doc.get("content", "").encode("utf-8")
        filename = doc["name"]

    try:
        meta = _inspect_apk_bytes(raw, filename)
        return jsonify({"apk": meta}), 200
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@apk_bp.route("/fetch-url", methods=["POST"])
@token_required
def fetch_apk_from_url():
    """Download an .apk from a public URL, inspect it, and optionally install it."""
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    ok, err = _is_safe_apk_url(url)
    if not ok:
        return jsonify({"error": err}), 400
    try:
        resp = requests.get(url, timeout=15, headers={"User-Agent": "CONNECT-OS-APK/1.0"})
        resp.raise_for_status()
        raw = resp.content
        filename = url.split("?")[0].rstrip("/").split("/")[-1] or "downloaded.apk"
        if not filename.lower().endswith(".apk"):
            filename += ".apk"
        meta = _inspect_apk_bytes(raw, filename)
        return jsonify({"apk": meta}), 200
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Unable to download APK: {exc}"}), 502


@apk_bp.route("/sample", methods=["POST"])
@token_required
def create_sample_apk():
    """Generate a valid sample Android APK archive for testing APK inspection & install."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(
            "AndroidManifest.xml",
            b"com.connect.androidnotes\x00android.permission.INTERNET\x00"
            b"android.permission.ACCESS_NETWORK_STATE\x00MainActivity\x00",
        )
        zf.writestr("classes.dex", b"dex\n035\x00")
        zf.writestr("resources.arsc", b"ARSC_SAMPLE")
    raw = buf.getvalue()
    meta = _inspect_apk_bytes(raw, "Connect_Android_Demo.apk")
    return jsonify({"apk": meta}), 200


@apk_bp.route("/installed", methods=["GET"])
@token_required
def list_installed_apks():
    db = get_db()
    cursor = db.installed_apks.find({"user_id": g.user_id}).sort("installed_at", -1)
    return jsonify({"apks": [_serialize_apk(d) for d in cursor]}), 200


@apk_bp.route("/install", methods=["POST"])
@token_required
def install_apk():
    db = get_db()
    raw = None
    filename = "app.apk"

    if request.content_type and "multipart/form-data" in request.content_type:
        uploaded = request.files.get("file")
        if not uploaded or not uploaded.filename:
            return jsonify({"error": "No .apk file uploaded."}), 400
        raw = uploaded.read()
        filename = uploaded.filename
    else:
        data = request.get_json(silent=True) or {}
        if data.get("file_id"):
            try:
                oid = ObjectId(data["file_id"])
            except InvalidId:
                return jsonify({"error": "Invalid file ID."}), 400
            fdoc = db.files.find_one({"_id": oid, "user_id": g.user_id, "type": "file"})
            if not fdoc:
                return jsonify({"error": "APK file not found."}), 404
            raw = base64.b64decode(fdoc["content"]) if fdoc.get("is_base64") else fdoc.get("content", "").encode("utf-8")
            filename = fdoc["name"]
        elif data.get("apk_meta"):
            meta = data["apk_meta"]
        else:
            return jsonify({"error": "Missing APK payload."}), 400

    if raw is not None:
        try:
            meta = _inspect_apk_bytes(raw, filename)
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400

    now = datetime.now(timezone.utc)
    doc = {
        "user_id": g.user_id,
        "app_name": meta.get("app_name", "Android App"),
        "filename": meta.get("filename", "app.apk"),
        "package_name": meta.get("package_name", "com.connectos.apk"),
        "size": meta.get("size", 0),
        "permissions": meta.get("permissions", []),
        "activities": meta.get("activities", []),
        "entry_count": meta.get("entry_count", 0),
        "sample_entries": meta.get("sample_entries", []),
        "icon_data_url": meta.get("icon_data_url", ""),
        "installed_at": now,
    }
    db.installed_apks.update_one(
        {"user_id": g.user_id, "package_name": doc["package_name"]},
        {"$set": doc},
        upsert=True,
    )
    saved = db.installed_apks.find_one({"user_id": g.user_id, "package_name": doc["package_name"]})
    return jsonify({"apk": _serialize_apk(saved)}), 201


@apk_bp.route("/<apk_id>", methods=["DELETE"])
@token_required
def uninstall_apk(apk_id):
    try:
        oid = ObjectId(apk_id)
    except InvalidId:
        return jsonify({"error": "Invalid APK ID."}), 400
    db = get_db()
    db.installed_apks.delete_one({"_id": oid, "user_id": g.user_id})
    return jsonify({"message": "APK uninstalled."}), 200

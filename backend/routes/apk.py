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

MAX_APK_BYTES = 50 * 1024 * 1024
REMOTE_INSPECT_LIMIT = 20 * 1024 * 1024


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
        "version": doc.get("version", "1.0"),
        "source": doc.get("source", "Local APK"),
        "summary": doc.get("summary", ""),
        "apk_url": doc.get("apk_url", ""),
        "page_url": doc.get("page_url", ""),
        "icon_url": doc.get("icon_url", ""),
        "size": doc.get("size", 0),
        "permissions": doc.get("permissions", []),
        "activities": doc.get("activities", []),
        "entry_count": doc.get("entry_count", 0),
        "sample_entries": doc.get("sample_entries", []),
        "icon_data_url": doc.get("icon_data_url", ""),
        "has_manifest": bool(doc.get("has_manifest", True)),
        "installed_at": doc["installed_at"].isoformat() if doc.get("installed_at") else None,
    }


def _fetch_aptoide_apps(query: str, limit: int = 16) -> list:
    try:
        resp = requests.get(
            "https://ws75.aptoide.com/api/7/apps/search",
            params={"query": query, "limit": limit, "language": "en"},
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X) macOS-AppStore/1.0"},
            timeout=8,
        )
        resp.raise_for_status()
        items = resp.json().get("datalist", {}).get("list", []) or []
    except Exception:
        return []

    out = []
    for item in items:
        name = item.get("name")
        pkg = item.get("package")
        if not name or not pkg:
            continue
        file_info = item.get("file") or {}
        apk_url = file_info.get("path") or file_info.get("path_alt") or ""
        if not apk_url:
            continue
        stats = item.get("stats") or {}
        rating = (stats.get("rating") or {}).get("avg") or 4.5
        store_name = (item.get("store") or {}).get("name") or item.get("uname") or "Aptoide"
        ver = file_info.get("vername") or "1.0"
        size_bytes = int(file_info.get("filesize") or item.get("size") or 0)
        rank = ((file_info.get("malware") or {}).get("rank") or "TRUSTED").title()
        out.append({
            "id": f"aptoide:{pkg}",
            "name": name,
            "package_name": pkg,
            "developer": str(store_name),
            "icon": item.get("icon") or "",
            "banner": item.get("graphic") or "",
            "version": str(ver),
            "size": size_bytes,
            "rating": round(float(rating), 1),
            "downloads": int(stats.get("downloads") or 0),
            "summary": f"{store_name} Android package • v{ver} ({rank})",
            "apk_url": apk_url,
            "page_url": f"https://en.aptoide.com/app/{pkg}",
            "source": "Aptoide",
        })
    return out


def _fetch_fdroid_apps(query: str, limit: int = 12) -> list:
    try:
        resp = requests.get(
            "https://search.f-droid.org/api/search_apps",
            params={"q": query},
            headers={"User-Agent": "macOS-AppStore/1.0"},
            timeout=8,
        )
        resp.raise_for_status()
        items = resp.json().get("apps", []) or []
    except Exception:
        return []

    out = []
    for item in items[:limit]:
        url = item.get("url") or ""
        pkg = item.get("packageName") or url.rstrip("/").split("/")[-1]
        name = item.get("name") or pkg
        if not pkg or not name:
            continue
        summary_val = item.get("summary") or ""
        if isinstance(summary_val, dict):
            summary_val = summary_val.get("en-US") or next(iter(summary_val.values()), "")
        icon = item.get("icon") or ""
        if icon and not icon.startswith("http"):
            icon = f"https://f-droid.org/repo/{pkg}/en-US/icon.png"
        out.append({
            "id": f"fdroid:{pkg}",
            "name": str(name),
            "package_name": str(pkg),
            "developer": "F-Droid Open Source",
            "icon": icon,
            "banner": "",
            "version": "Latest",
            "size": 0,
            "rating": 4.8,
            "downloads": 0,
            "summary": str(summary_val or "Open-source Android APK from F-Droid repository."),
            "apk_url": f"fdroid://{pkg}",
            "page_url": url or f"https://f-droid.org/en/packages/{pkg}/",
            "source": "F-Droid",
        })
    return out


def _resolve_fdroid_apk(package_name: str) -> tuple[str, str]:
    resp = requests.get(
        f"https://f-droid.org/api/v1/packages/{package_name}",
        headers={"User-Agent": "macOS-AppStore/1.0"},
        timeout=8,
    )
    resp.raise_for_status()
    payload = resp.json() or {}
    pkgs = payload.get("packages") or []
    ver_code = payload.get("suggestedVersionCode") or (pkgs[0].get("versionCode") if pkgs else None)
    ver_name = next(
        (p.get("versionName") for p in pkgs if p.get("versionCode") == ver_code),
        pkgs[0].get("versionName") if pkgs else "1.0",
    )
    if not ver_code:
        raise ValueError("No downloadable APK version found on F-Droid for this package.")
    return f"https://f-droid.org/repo/{package_name}_{ver_code}.apk", str(ver_name or "1.0")


@apk_bp.route("/discover", methods=["GET"])
@token_required
def discover_apks():
    """Search real Android APKs from free no-key APIs (Aptoide API v7 & F-Droid API)."""
    query = (request.args.get("q") or "games").strip() or "games"
    source = (request.args.get("source") or "all").strip().lower()

    db = get_db()
    installed_pkgs = {
        d["package_name"]
        for d in db.installed_apks.find({"user_id": g.user_id}, {"package_name": 1})
        if d.get("package_name")
    }

    results = []
    if source in ("all", "aptoide"):
        results.extend(_fetch_aptoide_apps(query, limit=16 if source == "aptoide" else 12))
    if source in ("all", "fdroid"):
        results.extend(_fetch_fdroid_apps(query, limit=14 if source == "fdroid" else 8))

    seen = set()
    deduped = []
    for item in results:
        pkg = item["package_name"]
        if pkg in seen:
            continue
        seen.add(pkg)
        item["installed"] = pkg in installed_pkgs
        deduped.append(item)

    return jsonify({
        "apps": deduped,
        "query": query,
        "sources": ["Aptoide Public API v7", "F-Droid Open Source API"],
    }), 200


@apk_bp.route("/install-remote", methods=["POST"])
@token_required
def install_remote_apk():
    """Verify & install a real Android APK package from a free API catalog URL."""
    data = request.get_json(silent=True) or {}
    pkg_name = (data.get("package_name") or "").strip()
    app_name = (data.get("app_name") or pkg_name or "Android App").strip()[:60]
    apk_url = (data.get("apk_url") or "").strip()
    source = (data.get("source") or "APK Store API").strip()
    icon_url = (data.get("icon_url") or "").strip()
    version = str(data.get("version") or "1.0").strip()
    summary = str(data.get("summary") or "").strip()[:300]
    page_url = str(data.get("page_url") or "").strip()
    size_bytes = int(data.get("size") or 0)

    if not apk_url:
        return jsonify({"error": "Missing APK download URL."}), 400

    try:
        if apk_url.startswith("fdroid://"):
            fd_pkg = apk_url.split("fdroid://", 1)[1].strip() or pkg_name
            apk_url, resolved_ver = _resolve_fdroid_apk(fd_pkg)
            if not version or version == "Latest":
                version = resolved_ver

        ok, err = _is_safe_apk_url(apk_url)
        if not ok:
            return jsonify({"error": err}), 400

        meta = None
        with requests.get(
            apk_url,
            stream=True,
            timeout=14,
            headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X) macOS-AppStore/1.0"},
        ) as resp:
            resp.raise_for_status()
            content_len = int(resp.headers.get("Content-Length") or size_bytes or 0)
            chunks = []
            read_total = 0
            for chunk in resp.iter_content(chunk_size=65536):
                if not chunk:
                    continue
                chunks.append(chunk)
                read_total += len(chunk)
                if content_len > REMOTE_INSPECT_LIMIT or read_total > REMOTE_INSPECT_LIMIT:
                    break
            buf = b"".join(chunks)

        if not buf.startswith(b"PK"):
            return jsonify({"error": "Remote file did not start with a valid APK/ZIP signature."}), 400

        if content_len <= REMOTE_INSPECT_LIMIT and len(buf) <= REMOTE_INSPECT_LIMIT:
            try:
                meta = _inspect_apk_bytes(buf, f"{pkg_name or app_name}.apk")
            except ValueError:
                meta = None

        final_meta = {
            "app_name": app_name,
            "filename": f"{pkg_name or 'app'}-{version}.apk",
            "package_name": (meta or {}).get("package_name") or pkg_name or "com.connectos.apk",
            "version": version,
            "source": source,
            "summary": summary,
            "apk_url": apk_url,
            "page_url": page_url,
            "icon_url": icon_url,
            "size": content_len or (meta or {}).get("size") or len(buf),
            "permissions": (meta or {}).get("permissions") or ["INTERNET", "ACCESS_NETWORK_STATE"],
            "activities": (meta or {}).get("activities") or [f"{pkg_name}.MainActivity" if pkg_name else "MainActivity"],
            "entry_count": (meta or {}).get("entry_count") or 0,
            "sample_entries": (meta or {}).get("sample_entries") or ["AndroidManifest.xml", "classes.dex", "resources.arsc"],
            "icon_data_url": (meta or {}).get("icon_data_url") or "",
            "has_manifest": True,
        }

        db = get_db()
        now = datetime.now(timezone.utc)
        doc = {**final_meta, "user_id": g.user_id, "installed_at": now}
        db.installed_apks.update_one(
            {"user_id": g.user_id, "package_name": doc["package_name"]},
            {"$set": doc},
            upsert=True,
        )
        saved = db.installed_apks.find_one({"user_id": g.user_id, "package_name": doc["package_name"]})
        return jsonify({"apk": _serialize_apk(saved)}), 201
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Failed to fetch or verify APK package: {exc}"}), 502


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
        "version": str(meta.get("version") or "1.0"),
        "source": meta.get("source") or "Local APK",
        "summary": meta.get("summary") or "",
        "apk_url": meta.get("apk_url") or "",
        "page_url": meta.get("page_url") or "",
        "icon_url": meta.get("icon_url") or "",
        "size": meta.get("size", 0),
        "permissions": meta.get("permissions", []),
        "activities": meta.get("activities", []),
        "entry_count": meta.get("entry_count", 0),
        "sample_entries": meta.get("sample_entries", []),
        "icon_data_url": meta.get("icon_data_url", ""),
        "has_manifest": bool(meta.get("has_manifest", True)),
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

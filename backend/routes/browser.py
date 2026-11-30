from datetime import datetime, timezone
from urllib.parse import urlparse
import ipaddress
import socket
import requests
from bs4 import BeautifulSoup
from flask import Blueprint, request, jsonify, g
from backend.db import get_db
from backend.auth_utils import token_required

browser_bp = Blueprint("browser", __name__, url_prefix="/api/browser")


def _is_safe_public_url(raw_url: str) -> tuple[bool, str]:
    try:
        parsed = urlparse(raw_url)
    except Exception:
        return False, "Invalid URL."
    if parsed.scheme not in ("http", "https"):
        return False, "Only http and https URLs are supported."
    host = parsed.hostname
    if not host:
        return False, "URL is missing a hostname."
    if host.lower() in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        return False, "Local addresses are blocked for security."
    try:
        ip = ipaddress.ip_address(socket.gethostbyname(host))
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return False, "Private network addresses cannot be fetched."
    except Exception:
        pass
    return True, raw_url


@browser_bp.route("/data", methods=["GET"])
@token_required
def get_browser_data():
    db = get_db()
    doc = db.browser_data.find_one({"user_id": g.user_id}, {"_id": 0})
    if not doc:
        doc = {"bookmarks": [], "history": []}
    return jsonify({"bookmarks": doc.get("bookmarks", []), "history": doc.get("history", [])[:50]}), 200


@browser_bp.route("/bookmarks", methods=["POST"])
@token_required
def add_bookmark():
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    title = (data.get("title") or url).strip()[:100]
    if not url:
        return jsonify({"error": "Bookmark URL is required."}), 400
    db = get_db()
    db.browser_data.update_one(
        {"user_id": g.user_id},
        {"$push": {"bookmarks": {"title": title, "url": url}}, "$set": {"updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    doc = db.browser_data.find_one({"user_id": g.user_id}, {"_id": 0})
    return jsonify({"bookmarks": doc.get("bookmarks", [])}), 201


@browser_bp.route("/bookmarks", methods=["DELETE"])
@token_required
def remove_bookmark():
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    db = get_db()
    db.browser_data.update_one(
        {"user_id": g.user_id},
        {"$pull": {"bookmarks": {"url": url}}, "$set": {"updated_at": datetime.now(timezone.utc)}},
    )
    doc = db.browser_data.find_one({"user_id": g.user_id}, {"_id": 0}) or {}
    return jsonify({"bookmarks": doc.get("bookmarks", [])}), 200


@browser_bp.route("/history", methods=["POST"])
@token_required
def push_history():
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    title = (data.get("title") or url).strip()[:120]
    if not url:
        return jsonify({"error": "URL required."}), 400
    db = get_db()
    entry = {"title": title, "url": url, "visited_at": datetime.now(timezone.utc).isoformat()}
    db.browser_data.update_one(
        {"user_id": g.user_id},
        {
            "$push": {"history": {"$each": [entry], "$position": 0, "$slice": 50}},
            "$set": {"updated_at": datetime.now(timezone.utc)},
        },
        upsert=True,
    )
    return jsonify({"ok": True}), 200


@browser_bp.route("/fetch", methods=["GET"])
@token_required
def fetch_reader_page():
    """Fetch a webpage server-side for Reader Mode preview when iframes are blocked."""
    url = (request.args.get("url") or "").strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    ok, msg = _is_safe_public_url(url)
    if not ok:
        return jsonify({"error": msg}), 400

    try:
        resp = requests.get(
            url,
            timeout=10,
            headers={"User-Agent": "Mozilla/5.0 (CONNECT OS ConnectSurf/1.0)"},
        )
        content_type = resp.headers.get("Content-Type", "")
        if "text/html" not in content_type and "application/xhtml" not in content_type:
            return jsonify({
                "url": resp.url,
                "title": resp.url,
                "excerpt": resp.text[:3000],
                "links": [],
                "content_type": content_type,
            }), 200

        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "iframe"]):
            tag.decompose()
        title = soup.title.string.strip() if soup.title and soup.title.string else resp.url
        paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all(["h1", "h2", "h3", "p", "li"]) if len(p.get_text(strip=True)) > 25]
        links = []
        for a in soup.find_all("a", href=True)[:20]:
            href = a["href"]
            text = a.get_text(" ", strip=True)
            if href.startswith("http") and text:
                links.append({"text": text[:80], "url": href})

        return jsonify({
            "url": resp.url,
            "title": title[:160],
            "paragraphs": paragraphs[:40],
            "links": links,
        }), 200
    except Exception as exc:
        return jsonify({"error": f"Unable to reach {url}: {exc}"}), 502

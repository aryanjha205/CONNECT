from datetime import datetime, timezone
from urllib.parse import urlparse, urljoin, parse_qs
import ipaddress
import json
import re
import socket
import requests
from bs4 import BeautifulSoup
from flask import Blueprint, request, jsonify, g, Response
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


@browser_bp.route("/search", methods=["GET"])
@token_required
def search_web():
    """Free web search via DuckDuckGo & Wikipedia (zero API keys)."""
    q = (request.args.get("q") or "").strip()
    engine = (request.args.get("engine") or "ddg").lower()
    if not q:
        return jsonify({"results": []}), 200

    results = []

    if engine == "ddg":
        try:
            resp = requests.get(
                "https://html.duckduckgo.com/html/",
                params={"q": q},
                timeout=8,
                headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"},
            )
            soup = BeautifulSoup(resp.text, "html.parser")
            for res in soup.select(".result")[:12]:
                a = res.select_one(".result__a")
                snip = res.select_one(".result__snippet")
                if not a:
                    continue
                href = a.get("href", "")
                if "uddg=" in href:
                    qs = parse_qs(urlparse(href).query)
                    href = qs.get("uddg", [href])[0]
                if href.startswith("http"):
                    results.append({
                        "title": a.get_text(" ", strip=True)[:120],
                        "url": href,
                        "snippet": snip.get_text(" ", strip=True)[:240] if snip else "",
                        "source": urlparse(href).hostname or "Web",
                    })
        except Exception:
            pass

    if engine == "wiki" or len(results) < 3:
        try:
            wresp = requests.get(
                "https://en.wikipedia.org/w/api.php",
                params={"action": "query", "list": "search", "srsearch": q, "format": "json", "srlimit": 10},
                timeout=7,
                headers={"User-Agent": "macOS-Safari/18.0"},
            ).json()
            for item in wresp.get("query", {}).get("search", []):
                title = item.get("title", "")
                clean_snip = BeautifulSoup(item.get("snippet", ""), "html.parser").get_text(" ", strip=True)
                results.append({
                    "title": f"{title} - Wikipedia",
                    "url": f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}",
                    "snippet": clean_snip[:220],
                    "source": "en.wikipedia.org",
                })
        except Exception:
            pass

    seen = set()
    deduped = []
    for r in results:
        if r["url"] not in seen:
            seen.add(r["url"])
            deduped.append(r)

    return jsonify({"query": q, "engine": engine, "results": deduped[:15]}), 200


@browser_bp.route("/youtube", methods=["GET"])
@token_required
def search_youtube():
    """Fetch real YouTube video listings without any API key by parsing ytInitialData."""
    q = (request.args.get("q") or "trending music tech 2026").strip()
    try:
        resp = requests.get(
            "https://www.youtube.com/results",
            params={"search_query": q},
            timeout=9,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
                "Accept-Language": "en-US,en;q=0.9",
            },
        )
        html = resp.text
        match = re.search(r"var ytInitialData\s*=\s*(\{.*?\});</script>", html, re.DOTALL)
        videos = []
        if match:
            data = json.loads(match.group(1))
            contents = (
                data.get("contents", {})
                .get("twoColumnSearchResultsRenderer", {})
                .get("primaryContents", {})
                .get("sectionListRenderer", {})
                .get("contents", [])
            )
            for section in contents:
                items = section.get("itemSectionRenderer", {}).get("contents", [])
                for item in items:
                    vr = item.get("videoRenderer")
                    if not vr or not vr.get("videoId"):
                        continue
                    vid = vr["videoId"]
                    title = "".join(r.get("text", "") for r in vr.get("title", {}).get("runs", []))
                    channel = "".join(r.get("text", "") for r in vr.get("ownerText", {}).get("runs", []))
                    duration = vr.get("lengthText", {}).get("simpleText", "")
                    views = vr.get("shortViewCountText", {}).get("simpleText", "")
                    videos.append({
                        "videoId": vid,
                        "title": title or "YouTube Video",
                        "channel": channel or "YouTube",
                        "duration": duration,
                        "views": views,
                        "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                    })
                    if len(videos) >= 18:
                        break
                if len(videos) >= 18:
                    break

        if not videos:
            # Fallback regex extraction if YouTube layout shifts
            for vid in list(dict.fromkeys(re.findall(r'"videoId":"([a-zA-Z0-9_-]{11})"', html)))[:14]:
                videos.append({
                    "videoId": vid,
                    "title": f"YouTube Video ({vid})",
                    "channel": "YouTube",
                    "duration": "",
                    "views": "",
                    "thumbnail": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
                })

        return jsonify({"query": q, "videos": videos}), 200
    except Exception as exc:
        return jsonify({"query": q, "videos": [], "error": str(exc)}), 200


@browser_bp.route("/proxy", methods=["GET"])
@token_required
def proxy_webpage():
    """Render live websites visually inside Safari by stripping frame-blocking headers and rewriting links."""
    url = (request.args.get("url") or "").strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    ok, msg = _is_safe_public_url(url)
    if not ok:
        return Response(f"<h3>Blocked</h3><p>{msg}</p>", status=400, mimetype="text/html")

    try:
        resp = requests.get(
            url,
            timeout=12,
            headers={
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
            },
        )
        ct = resp.headers.get("Content-Type", "text/html")
        if "text/html" not in ct and "application/xhtml" not in ct:
            return Response(resp.content, status=resp.status_code, mimetype=ct.split(";")[0])

        soup = BeautifulSoup(resp.text, "html.parser")
        # Remove meta CSP frame-ancestors or refresh redirects if restrictive
        for meta in soup.find_all("meta"):
            if (meta.get("http-equiv") or "").lower() in ("content-security-policy", "x-frame-options"):
                meta.decompose()

        base_url = resp.url
        head = soup.head or soup.new_tag("head")
        if not soup.head and soup.html:
            soup.html.insert(0, head)

        base_tag = soup.find("base")
        if base_tag:
            base_tag["href"] = base_url
        else:
            bt = soup.new_tag("base", href=base_url)
            head.insert(0, bt)

        # Inject navigation bridge so clicking links/forms updates Safari's address bar & loads via Safari
        bridge = soup.new_tag("script")
        bridge.string = """
        (function(){
          document.addEventListener('click', function(e){
            var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
            if(!a) return;
            var href = a.href;
            if(!href || href.startsWith('javascript:') || href.startsWith('#')) return;
            e.preventDefault();
            window.parent.postMessage({ type: 'safari-navigate', url: href }, '*');
          }, true);
          document.addEventListener('submit', function(e){
            var f = e.target;
            if(!f || !f.action) return;
            if((f.method || 'get').toLowerCase() === 'get'){
              e.preventDefault();
              var fd = new FormData(f);
              var qs = new URLSearchParams(fd).toString();
              var u = f.action + (f.action.includes('?') ? '&' : '?') + qs;
              window.parent.postMessage({ type: 'safari-navigate', url: u }, '*');
            }
          }, true);
        })();
        """
        if soup.body:
            soup.body.append(bridge)
        else:
            head.append(bridge)

        out = Response(str(soup), status=200, mimetype="text/html")
        out.headers["X-Frame-Options"] = "ALLOWALL"
        return out
    except Exception as exc:
        return Response(
            f"<div style='font-family:-apple-system,sans-serif;padding:40px;text-align:center'>"
            f"<h2>Safari Can't Open the Page</h2><p style='color:#64748b'>{exc}</p></div>",
            status=200,
            mimetype="text/html",
        )


@browser_bp.route("/fetch", methods=["GET"])
@token_required
def fetch_reader_page():
    """Optional Reader View text extraction."""
    url = (request.args.get("url") or "").strip()
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    ok, msg = _is_safe_public_url(url)
    if not ok:
        return jsonify({"error": msg}), 400
    try:
        resp = requests.get(url, timeout=10, headers={"User-Agent": "Mozilla/5.0"})
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "iframe"]):
            tag.decompose()
        title = soup.title.string.strip() if soup.title and soup.title.string else resp.url
        paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all(["h1", "h2", "h3", "p", "li"]) if len(p.get_text(strip=True)) > 25]
        return jsonify({"url": resp.url, "title": title[:160], "paragraphs": paragraphs[:40]}), 200
    except Exception as exc:
        return jsonify({"error": f"Unable to reach {url}: {exc}"}), 502

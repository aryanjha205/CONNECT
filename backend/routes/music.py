import requests
from flask import Blueprint, request, jsonify
from backend.auth_utils import token_required

music_bp = Blueprint("music", __name__, url_prefix="/api/music")

GENRE_SEEDS = {
    "pop": "top pop hits 2025",
    "chill": "lofi chill beats",
    "electronic": "daft punk electronic",
    "hiphop": "kendrick drake hip hop",
    "rock": "classic rock hits",
    "indian": "arijit singh bollywood",
}


def _map_itunes_tracks(results):
    tracks = []
    for r in results:
        if not r.get("previewUrl"):
            continue
        art = r.get("artworkUrl100") or ""
        art_hq = art.replace("100x100bb", "300x300bb") if art else ""
        tracks.append({
            "id": f"itunes_{r.get('trackId')}",
            "title": r.get("trackName") or "Unknown Track",
            "artist": r.get("artistName") or "Unknown Artist",
            "album": r.get("collectionName") or "",
            "genre": r.get("primaryGenreName") or "Music",
            "artwork": art_hq,
            "preview_url": r.get("previewUrl"),
            "duration": 30,
            "source": "Apple Music / iTunes Preview",
        })
    return tracks


@music_bp.route("/search", methods=["GET"])
@token_required
def search_apple_music():
    """Search songs & playable previews via Apple's free no-key iTunes Music API."""
    q = (request.args.get("q") or "top hits").strip()
    limit = min(30, max(5, int(request.args.get("limit", "20"))))
    try:
        resp = requests.get(
            "https://itunes.apple.com/search",
            params={"term": q, "media": "music", "entity": "song", "limit": limit, "country": "us"},
            timeout=8,
        )
        resp.raise_for_status()
        tracks = _map_itunes_tracks(resp.json().get("results", []))
        return jsonify({"tracks": tracks, "query": q}), 200
    except Exception as exc:
        return jsonify({"tracks": [], "error": str(exc)}), 200


@music_bp.route("/charts", methods=["GET"])
@token_required
def music_charts():
    genre = (request.args.get("genre") or "pop").lower()
    term = GENRE_SEEDS.get(genre, "top hits")
    try:
        resp = requests.get(
            "https://itunes.apple.com/search",
            params={"term": term, "media": "music", "entity": "song", "limit": 20, "country": "us"},
            timeout=8,
        )
        resp.raise_for_status()
        tracks = _map_itunes_tracks(resp.json().get("results", []))
        return jsonify({"tracks": tracks, "genre": genre}), 200
    except Exception as exc:
        return jsonify({"tracks": [], "error": str(exc)}), 200

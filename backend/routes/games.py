import requests
from flask import Blueprint, request, jsonify
from backend.auth_utils import token_required

games_bp = Blueprint("games", __name__, url_prefix="/api/games")


@games_bp.route("/catalog", methods=["GET"])
@token_required
def freetogame_catalog():
    """Fetch free-to-play games from FreeToGame Public API (no API key needed)."""
    platform = request.args.get("platform", "browser")
    category = (request.args.get("category") or "").strip().lower()
    params = {}
    if platform in ("browser", "pc", "all"):
        params["platform"] = platform
    if category and category != "all":
        params["category"] = category

    try:
        resp = requests.get(
            "https://www.freetogame.com/api/games",
            params=params,
            timeout=8,
            headers={"User-Agent": "CONNECT-OS/2.4"},
        )
        resp.raise_for_status()
        data = resp.json()
        if not isinstance(data, list):
            data = []
        games = [
            {
                "id": g.get("id"),
                "title": g.get("title"),
                "thumbnail": g.get("thumbnail"),
                "short_description": g.get("short_description"),
                "game_url": g.get("game_url"),
                "genre": g.get("genre"),
                "platform": g.get("platform"),
                "publisher": g.get("publisher"),
            }
            for g in data[:36]
        ]
        return jsonify({"games": games, "source": "FreeToGame Public API"}), 200
    except Exception as exc:
        return jsonify({"games": [], "error": str(exc)}), 200


@games_bp.route("/trivia", methods=["GET"])
@token_required
def trivia_questions():
    """Fetch trivia questions from Open Trivia DB (no API key needed)."""
    amount = min(20, max(5, int(request.args.get("amount", "10"))))
    category = request.args.get("category", "")
    difficulty = request.args.get("difficulty", "")
    params = {"amount": amount, "type": "multiple"}
    if category:
        params["category"] = category
    if difficulty in ("easy", "medium", "hard"):
        params["difficulty"] = difficulty

    try:
        resp = requests.get("https://opentdb.com/api.php", params=params, timeout=8)
        resp.raise_for_status()
        payload = resp.json()
        return jsonify({"results": payload.get("results", []), "source": "Open Trivia DB"}), 200
    except Exception as exc:
        return jsonify({"results": [], "error": str(exc)}), 200

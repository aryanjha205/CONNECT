import os
from flask import Flask, render_template, send_from_directory, jsonify
from flask_cors import CORS
from backend.config import Config
from backend.routes.auth import auth_bp
from backend.routes.preferences import preferences_bp
from backend.routes.files import files_bp
from backend.routes.notes import notes_bp
from backend.routes.calendar import calendar_bp
from backend.routes.ai import ai_bp
from backend.routes.browser import browser_bp
from backend.routes.system import system_bp
from backend.routes.apk import apk_bp
from backend.routes.music import music_bp
from backend.routes.games import games_bp

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def create_app() -> Flask:
    """Create and configure the CONNECT OS Flask application."""
    app = Flask(
        __name__,
        template_folder=os.path.join(BASE_DIR, "templates"),
        static_folder=os.path.join(BASE_DIR, "static"),
        static_url_path="/static",
    )
    app.config.from_object(Config)
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    # Register API blueprints
    app.register_blueprint(auth_bp)
    app.register_blueprint(preferences_bp)
    app.register_blueprint(files_bp)
    app.register_blueprint(notes_bp)
    app.register_blueprint(calendar_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(browser_bp)
    app.register_blueprint(system_bp)
    app.register_blueprint(apk_bp)
    app.register_blueprint(music_bp)
    app.register_blueprint(games_bp)

    @app.route("/")
    def index():
        return render_template("index.html")

    # Service worker must be served from root scope for full PWA offline control
    @app.route("/sw.js")
    def service_worker():
        resp = send_from_directory(app.static_folder, "sw.js", mimetype="application/javascript")
        resp.headers["Cache-Control"] = "no-cache"
        resp.headers["Service-Worker-Allowed"] = "/"
        return resp

    @app.route("/manifest.webmanifest")
    def manifest():
        return send_from_directory(app.static_folder, "manifest.webmanifest", mimetype="application/manifest+json")

    @app.errorhandler(404)
    def not_found(err):
        if "/api/" in getattr(err, "description", ""):
            return jsonify({"error": "Endpoint not found."}), 404
        return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(413)
    def too_large(_err):
        return jsonify({"error": "Uploaded file exceeds maximum allowed size (25 MB)."}), 413

    @app.errorhandler(500)
    def server_error(_err):
        return jsonify({"error": "Internal server error."}), 500

    return app


if __name__ == "__main__":
    application = create_app()
    port = int(os.getenv("PORT", "5000"))
    application.run(host="0.0.0.0", port=port, debug=Config.FLASK_ENV == "development")

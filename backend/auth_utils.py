import uuid
from datetime import datetime, timezone
from functools import wraps
import bcrypt
import jwt
from flask import request, jsonify, g
from bson import ObjectId
from backend.config import Config
from backend.db import get_db


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def create_jwt_token(user_id: str, username: str, email: str) -> tuple[str, str, datetime]:
    """Generate a signed JWT token and return (token, jti, expires_at)."""
    now = datetime.now(timezone.utc)
    expires_at = now + Config.JWT_EXPIRY_DELTA
    jti = str(uuid.uuid4())
    payload = {
        "sub": str(user_id),
        "username": username,
        "email": email,
        "jti": jti,
        "iat": now,
        "exp": expires_at,
    }
    token = jwt.encode(payload, Config.JWT_SECRET_KEY, algorithm=Config.JWT_ALGORITHM)
    return token, jti, expires_at


def decode_jwt_token(token: str) -> dict:
    """Decode and validate a JWT token."""
    return jwt.decode(token, Config.JWT_SECRET_KEY, algorithms=[Config.JWT_ALGORITHM])


def extract_bearer_token() -> str | None:
    """Read Bearer token from Authorization header or query parameter."""
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    token_param = request.args.get("token")
    if token_param:
        return token_param.strip()
    return None


def token_required(fn):
    """Decorator enforcing valid, non-revoked JWT authentication."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        token = extract_bearer_token()
        if not token:
            return jsonify({"error": "Authentication required."}), 401

        try:
            payload = decode_jwt_token(token)
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired. Please sign in again."}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Invalid authentication token."}), 401

        try:
            db = get_db()
            jti = payload.get("jti")
            if jti and db.token_blocklist.find_one({"jti": jti}):
                return jsonify({"error": "Token has been revoked. Please sign in again."}), 401

            user = db.users.find_one({"_id": ObjectId(payload["sub"])})
            if not user:
                return jsonify({"error": "User account not found."}), 401

            g.current_user = user
            g.user_id = str(user["_id"])
            g.jwt_payload = payload
        except Exception as exc:
            return jsonify({"error": f"Authentication verification failed: {exc}"}), 500

        return fn(*args, **kwargs)

    return wrapper

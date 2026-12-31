"""Accounts: PBKDF2-HMAC-SHA256 password hashing + HS256 JWT (stdlib only)."""
import base64, hashlib, hmac, json, secrets, time
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session
from .config import settings
from .db import get_db
from .models import User

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 240_000)
    return f"pbkdf2$240000${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"

def verify_password(password: str, stored: str) -> bool:
    try:
        algo, iters, salt_s, dk_s = stored.strip().split("$")
        if algo == "pbkdf2-sha256":  # static tools owner hash: hex salt/dk
            salt, expected = bytes.fromhex(salt_s), bytes.fromhex(dk_s)
        elif algo == "pbkdf2":  # app format: base64 salt/dk
            salt, expected = base64.b64decode(salt_s), base64.b64decode(dk_s)
        else:
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(iters), dklen=len(expected))
        return hmac.compare_digest(dk, expected)
    except Exception:
        return False

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def create_token(user: User) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = _b64(json.dumps({"sub": user.id, "email": user.email,
                                "exp": int(time.time()) + 7 * 24 * 3600}).encode())
    sig = _b64(hmac.new(settings.secret_key.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"

def decode_token(token: str):
    try:
        header, payload, sig = token.split(".")
        expected = _b64(hmac.new(settings.secret_key.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if data.get("exp", 0) < time.time():
            return None
        return data
    except Exception:
        return None

def user_out(u: User):
    return {"id": u.id, "email": u.email, "name": u.name, "plan": u.plan,
            "plan_name": u.plan_name, "is_paid": u.is_paid}

def current_user(authorization: str = Header(default=""), db: Session = Depends(get_db)) -> User:
    token = authorization[7:] if authorization.lower().startswith("bearer ") else ""
    data = decode_token(token) if token else None
    user = db.get(User, data["sub"]) if data else None
    if user is None:
        raise HTTPException(401, "Login required")
    return user

def create_magic_token(user: User, minutes=30) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "MAGIC"}).encode())
    payload = _b64(json.dumps({"sub": user.id, "email": user.email, "purpose": "magic_login",
                                "exp": int(time.time()) + minutes * 60}).encode())
    sig = _b64(hmac.new(settings.secret_key.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"

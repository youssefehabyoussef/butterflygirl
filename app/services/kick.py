import requests
from flask import current_app
from app.services.cache import get, set_value

TOKEN_CACHE_KEY = "kick:app_token"
TOKEN_URL = "https://id.kick.com/oauth/token"
API_BASE = "https://api.kick.com/public/v1"


def _channel_url():
    return current_app.config["SOCIALS"].get("kick", "#")


def _token():
    cached = get(TOKEN_CACHE_KEY)
    if cached:
        return cached

    client_id = current_app.config.get("KICK_CLIENT_ID")
    client_secret = current_app.config.get("KICK_CLIENT_SECRET")
    if not client_id or not client_secret:
        return None

    r = requests.post(
        TOKEN_URL,
        data={
            "grant_type": "client_credentials",
            "client_id": client_id,
            "client_secret": client_secret,
        },
        timeout=8,
    )
    r.raise_for_status()
    body = r.json()
    token = body.get("access_token")
    if token:
        ttl = max(60, int(body.get("expires_in") or 3600) - 300)
        set_value(TOKEN_CACHE_KEY, token, ttl)
    return token


def check_live():
    """Official Kick public API (app access token). Link-only if no keys."""
    slug = current_app.config.get("KICK_CHANNEL_SLUG")
    base = {"name": "kick", "url": _channel_url()}

    if (not slug
            or not current_app.config.get("KICK_CLIENT_ID")
            or not current_app.config.get("KICK_CLIENT_SECRET")):
        return {**base, "configured": False, "is_live": False}

    try:
        token = _token()
        if not token:
            raise RuntimeError("Kick token could not be created")

        r = requests.get(
            f"{API_BASE}/channels",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            params={"slug": slug},
            timeout=8,
        )
        if r.status_code == 401:
            set_value(TOKEN_CACHE_KEY, None, 0)   # token expired -> new one next time
        r.raise_for_status()

        items = r.json().get("data") or []
        if not items:
            return {**base, "configured": True, "is_live": False,
                    "error": "Kick channel not found"}

        channel = items[0]
        stream = channel.get("stream") or {}
        if not stream.get("is_live"):
            return {**base, "configured": True, "is_live": False}

        return {
            **base,
            "configured": True,
            "is_live": True,
            "title": channel.get("stream_title"),
            "category": (channel.get("category") or {}).get("name"),
            "viewer_count": stream.get("viewer_count"),
            "started_at": stream.get("start_time"),
        }
    except Exception as exc:
        current_app.logger.warning("Kick live check failed (%s)", type(exc).__name__)
        return {**base, "configured": True, "is_live": False, "availability": "check-failed", "error": "provider_unavailable"}

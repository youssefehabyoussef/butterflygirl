import re
import time
import requests
from concurrent.futures import ThreadPoolExecutor
from flask import current_app
from app.services.cache import get, set_value

TOKEN_CACHE_KEY = "twitch:app_token"

# --- Keyless fallback (no Twitch developer keys) ---------------------------
# DecAPI is a free public service for Twitch chatbots. /twitch/uptime answers
# with the stream uptime ("1 hour, 3 minutes") when the channel is live, or
# with our own marker text when it is offline. Title, game and viewer count come
# from its /title, /game and /viewercount endpoints (no keys needed).
DECAPI_UPTIME = "https://decapi.me/twitch/uptime"
OFFLINE_MARK = "__bg_offline__"
UPTIME_RE = re.compile(r"^\d+\s+(second|minute|hour|day|week|month|year)s?\b", re.I)


def _decapi_text(path, login):
    """One plain-text answer from DecAPI, or None if anything is wrong."""
    try:
        r = requests.get(
            f"https://decapi.me/twitch/{path}",
            params={"channel": login},
            headers={"User-Agent": "ButterflyGirlSite/1.0"},
            timeout=8,
        )
        r.raise_for_status()
        return r.text.strip() or None
    except Exception:
        return None


def _keyless_check(login):
    base = {"name": "twitch", "url": current_app.config["SOCIALS"].get("twitch", "#"),
            "configured": True, "source": "decapi"}
    try:
        r = requests.get(
            DECAPI_UPTIME,
            params={"channel": login, "offline_msg": OFFLINE_MARK},
            headers={"User-Agent": "ButterflyGirlSite/1.0"},
            timeout=8,
        )
        r.raise_for_status()
        text = r.text.strip()
        if text == OFFLINE_MARK:
            return {**base, "is_live": False}
        if not UPTIME_RE.match(text):
            raise RuntimeError(f"Unexpected answer from DecAPI: {text[:80]}")
    except Exception as exc:
        current_app.logger.warning("Twitch keyless status check failed (%s)", type(exc).__name__)
        return {**base, "is_live": False, "availability": "check-failed", "error": "provider_unavailable"}

    # She is live. Title / game / viewers are "nice to have": if one of these
    # extra calls fails, she is still shown as live, just without that detail.
    with ThreadPoolExecutor(max_workers=3) as pool:
        title, game, viewers = pool.map(
            lambda path: _decapi_text(path, login),
            ["title", "game", "viewercount"],
        )

    viewer_count = None
    if viewers:
        digits = viewers.replace(",", "").replace(".", "").strip()
        if digits.isdigit():
            viewer_count = int(digits)

    return {
        **base,
        "is_live": True,
        "uptime": text,
        "title": title[:200] if title else None,
        "category": game[:80] if game else None,
        "viewer_count": viewer_count,
    }


def _token():
    cached = get(TOKEN_CACHE_KEY)
    if cached:
        return cached

    client_id = current_app.config.get("TWITCH_CLIENT_ID")
    client_secret = current_app.config.get("TWITCH_CLIENT_SECRET")
    if not client_id or not client_secret:
        return None

    r = requests.post(
        "https://id.twitch.tv/oauth2/token",
        params={
            "client_id": client_id,
            "client_secret": client_secret,
            "grant_type": "client_credentials",
        },
        timeout=8,
    )
    r.raise_for_status()
    token = r.json().get("access_token")
    if token:
        set_value(TOKEN_CACHE_KEY, token, 50 * 60)
    return token

def check_live():
    login = current_app.config.get("TWITCH_USER_LOGIN")
    has_keys = bool(current_app.config.get("TWITCH_CLIENT_ID")
                    and current_app.config.get("TWITCH_CLIENT_SECRET"))
    if login and not has_keys and current_app.config.get("TWITCH_KEYLESS_FALLBACK"):
        return _keyless_check(login)

    if (not login
            or not current_app.config.get("TWITCH_CLIENT_ID")
            or not current_app.config.get("TWITCH_CLIENT_SECRET")):
        return {
            "name": "twitch",
            "configured": False,
            "is_live": False,
            "url": current_app.config["SOCIALS"].get("twitch", "#"),
        }

    try:
        token = _token()
        if not token:
            raise RuntimeError("Twitch credentials are missing")

        r = requests.get(
            "https://api.twitch.tv/helix/streams",
            headers={
                "Client-ID": current_app.config["TWITCH_CLIENT_ID"],
                "Authorization": f"Bearer {token}",
            },
            params={"user_login": login},
            timeout=8,
        )
        r.raise_for_status()
        data = r.json().get("data", [])
        if not data:
            return {
                "name": "twitch",
                "configured": True,
                "is_live": False,
                "url": current_app.config["SOCIALS"].get("twitch", "#"),
            }

        stream = data[0]
        return {
            "name": "twitch",
            "configured": True,
            "is_live": True,
            "url": current_app.config["SOCIALS"].get("twitch", "#"),
            "title": stream.get("title"),
            "category": stream.get("game_name"),
            "viewer_count": stream.get("viewer_count"),
            "started_at": stream.get("started_at"),
        }
    except Exception as exc:
        current_app.logger.warning("Twitch live check failed (%s)", type(exc).__name__)
        return {
            "name": "twitch",
            "configured": bool(login),
            "is_live": False,
            "availability": "check-failed",
            "error": "provider_unavailable",
            "url": current_app.config["SOCIALS"].get("twitch", "#"),
        }

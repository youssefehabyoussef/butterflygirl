from concurrent.futures import ThreadPoolExecutor
from flask import current_app
from app.services.cache import get, set_value
from app.services.twitch import check_live as twitch_live
from app.services.kick import check_live as kick_live
from app.services.youtube import check_live as youtube_live, recent_vods
from app.services.tiktok import check_live as tiktok_live

PROVIDERS = [
    ("twitch", twitch_live),
    ("kick", kick_live),
    ("youtube", youtube_live),
    ("tiktok", tiktok_live),
]

def _collect_live():
    app = current_app._get_current_object()

    def run(item):
        name, check = item
        # Each provider runs in its own thread, so one slow/broken platform
        # cannot delay or break the others.
        with app.app_context():
            try:
                return check()
            except Exception as exc:
                app.logger.warning("Live provider %s failed (%s)", name, type(exc).__name__)
                return {
                    "name": name,
                    "configured": True,
                    "is_live": False,
                    "availability": "check-failed",
                    "error": "provider_unavailable",
                    "url": app.config["SOCIALS"].get(name, "#"),
                }

    with ThreadPoolExecutor(max_workers=len(PROVIDERS)) as pool:
        platforms = list(pool.map(run, PROVIDERS))

    return {
        "is_live": any(p.get("is_live") for p in platforms),
        "platforms": platforms,
    }

def get_live():
    key = "aggregate:live"
    cached = get(key)
    if cached is not None:
        return cached
    return set_value(
        key,
        _collect_live(),
        current_app.config["LIVE_CACHE_SECONDS"]
    )

def get_vods():
    key = "youtube:recent_vods"
    cached = get(key)
    if cached is not None:
        return cached
    return set_value(
        key,
        recent_vods(4),
        current_app.config["VOD_CACHE_SECONDS"]
    )

def get_status():
    data = dict(get_live())
    data["recent_vods"] = get_vods()
    return data

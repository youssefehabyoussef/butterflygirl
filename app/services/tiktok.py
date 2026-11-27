"""TikTok LIVE status using the community TikTokLive client.

TikTok does not provide a public official endpoint for checking LIVE status.
This integration therefore uses the unofficial TikTokLive package and may
need maintenance when TikTok changes its private Webcast interface.
"""
import asyncio
from flask import current_app


def check_live():
    url = current_app.config["SOCIALS"].get("tiktok", "#")
    unique_id = current_app.config.get("TIKTOK_UNIQUE_ID", "butt3rfllygirl")
    base = {"name": "tiktok", "url": url}

    if not unique_id:
        return {**base, "configured": False, "is_live": False,
                "availability": "missing-username"}

    try:
        from TikTokLive import TikTokLiveClient

        async def query_status():
            client = TikTokLiveClient(unique_id=unique_id)
            return await asyncio.wait_for(client.is_live(), timeout=12)

        # This service runs inside the provider thread, so it normally has no
        # active event loop. Keep asyncio isolated from Flask's request loop.
        is_live = bool(asyncio.run(query_status()))
        return {
            **base,
            "configured": True,
            "is_live": is_live,
            "availability": "tracked",
        }
    except Exception as exc:
        # A failed lookup is UNKNOWN, not OFFLINE. Never expose upstream details.
        current_app.logger.warning("TikTok live check failed (%s)", type(exc).__name__)
        return {
            **base,
            "configured": True,
            "is_live": False,
            "availability": "check-failed",
            "error": "provider_unavailable",
        }

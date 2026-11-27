import xml.etree.ElementTree as ET
import requests
from flask import current_app

FEED_URL = "https://www.youtube.com/feeds/videos.xml"
NS = {
    "a": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "media": "http://search.yahoo.com/mrss/",
}


def _feed(channel_id, limit):
    """Latest videos of a channel from its public RSS feed (free, no API key, no quota)."""
    r = requests.get(FEED_URL, params={"channel_id": channel_id}, timeout=8)
    r.raise_for_status()
    root = ET.fromstring(r.content)
    videos = []
    for entry in root.findall("a:entry", NS)[:limit]:
        video_id = entry.findtext("yt:videoId", namespaces=NS)
        if not video_id:
            continue
        thumb = entry.find("media:group/media:thumbnail", NS)
        videos.append({
            "id": video_id,
            "title": entry.findtext("a:title", namespaces=NS),
            "published": (entry.findtext("a:published", namespaces=NS) or "")[:10],
            "thumbnail": thumb.get("url") if thumb is not None else None,
        })
    return videos


def check_live():
    """
    Is the main channel live now?
    RSS feed gives the newest video ids (free), then ONE videos.list call
    (1 quota unit) tells us which of them is live. search.list would cost
    100 units per call and burn the free daily quota.
    """
    api_key = current_app.config.get("YOUTUBE_API_KEY")
    channel_id = current_app.config.get("YOUTUBE_CHANNEL_ID")
    # Live status belongs to the main edited-video YouTube channel.
    # The separate YouTube VODs channel remains a normal social link.
    channel_url = current_app.config["SOCIALS"].get("youtube", "#")
    base = {"name": "youtube", "url": channel_url}

    if not api_key or not channel_id:
        return {**base, "configured": False, "is_live": False}

    try:
        ids = [v["id"] for v in _feed(channel_id, 10)]
        if not ids:
            return {**base, "configured": True, "is_live": False}

        r = requests.get(
            "https://www.googleapis.com/youtube/v3/videos",
            params={
                "part": "snippet,liveStreamingDetails",
                "id": ",".join(ids),
                "key": api_key,
            },
            timeout=8,
        )
        r.raise_for_status()

        for item in r.json().get("items", []):
            details = item.get("liveStreamingDetails") or {}
            is_live = (item.get("snippet", {}).get("liveBroadcastContent") == "live"
                       and not details.get("actualEndTime"))
            if is_live:
                viewers = details.get("concurrentViewers")
                return {
                    **base,
                    "configured": True,
                    "is_live": True,
                    "url": f"https://www.youtube.com/watch?v={item['id']}",
                    "channel_url": channel_url,
                    "title": item.get("snippet", {}).get("title"),
                    "category": None,
                    "viewer_count": int(viewers) if viewers is not None else None,
                    "started_at": details.get("actualStartTime"),
                }

        return {**base, "configured": True, "is_live": False}
    except Exception as exc:
        current_app.logger.warning("YouTube live check failed (%s)", type(exc).__name__)
        return {**base, "configured": True, "is_live": False, "availability": "check-failed", "error": "provider_unavailable"}


def recent_vods(limit=3):
    """Newest uploads of the VODs channel (RSS, no API key needed)."""
    channel_id = current_app.config.get("YOUTUBE_VODS_CHANNEL_ID")
    if not channel_id:
        return []
    try:
        return [
            {
                "title": v["title"],
                "platform": "youtube_vods",
                "date": v["published"],
                "url": f"https://www.youtube.com/watch?v={v['id']}",
                "thumbnail": v["thumbnail"],
            }
            for v in _feed(channel_id, min(limit, 10))
        ]
    except Exception:
        return []

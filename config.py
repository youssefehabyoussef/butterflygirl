import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

# Load .env automatically (if python-dotenv is installed) so the values you put
# in .env are really used. Without this, os.getenv() never sees the .env file.
try:
    from dotenv import load_dotenv
    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass


def _url(env_name, default="#"):
    """
    Return a clean, safe URL for a social card.
    - Empty value in .env  -> use the default.
    - Missing http/https   -> add https:// (so "kick.com/name" still works).
    - Anything that is not http(s) (e.g. "javascript:") is rejected -> "#".
    "#" means "not set yet": the card is shown as "coming soon" and is not clickable.
    """
    value = (os.getenv(env_name) or "").strip() or default
    if value in ("", "#"):
        return "#"
    if not value.lower().startswith(("http://", "https://")):
        if "://" in value or value.lower().startswith(("javascript:", "data:")):
            return "#"
        value = "https://" + value.lstrip("/")
    return value


SOCIALS = {
    "youtube":      _url("YOUTUBE_CHANNEL_URL", "https://www.youtube.com/@ButterfllyGirl"),
    "youtube_vods": _url("YOUTUBE_VODS_URL",    "https://www.youtube.com/@ButterflyGirlVODs"),
    "twitch":       _url("TWITCH_CHANNEL_URL",  "https://www.twitch.tv/butt3rflygirl"),
    "kick":         _url("KICK_URL",            "https://kick.com/ButterflyGirl"),
    "tiktok":       _url("TIKTOK_URL",          "https://www.tiktok.com/@butt3rfllygirl"),
    "instagram":    _url("INSTAGRAM_URL",       "https://www.instagram.com/butt3rflygirl97"),
    "discord":      _url("DISCORD_URL",         "https://discord.gg/K3eMf7kyKH"),
}

class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "")
    DISCORD_CLIENT_ID = os.getenv("DISCORD_CLIENT_ID", "")
    DISCORD_CLIENT_SECRET = os.getenv("DISCORD_CLIENT_SECRET", "")
    DISCORD_REDIRECT_URI = os.getenv("DISCORD_REDIRECT_URI", "")
    BUTTERFLYGIRL_ADMIN_API = os.getenv("BUTTERFLYGIRL_ADMIN_API", "")
    BUTTERFLYGIRL_ADMIN_API_TOKEN = os.getenv("BUTTERFLYGIRL_ADMIN_API_TOKEN", "")
    CLOUDFLARE_WORKER_URL = os.getenv("CLOUDFLARE_WORKER_URL", "")
    SITE_NAME = "ButterflyGirl"
    SOCIALS = SOCIALS
    TWITCH_CLIENT_ID = os.getenv("TWITCH_CLIENT_ID", "")
    TWITCH_CLIENT_SECRET = os.getenv("TWITCH_CLIENT_SECRET", "")
    TWITCH_USER_LOGIN = os.getenv("TWITCH_USER_LOGIN") or "butt3rflygirl"
    # No Twitch keys? Use the free public DecAPI "uptime" service to know if she is live.
    # Set TWITCH_KEYLESS_FALLBACK=0 to turn it off.
    TWITCH_KEYLESS_FALLBACK = os.getenv("TWITCH_KEYLESS_FALLBACK", "1").strip().lower() not in ("0", "false", "no")
    KICK_CLIENT_ID = os.getenv("KICK_CLIENT_ID", "")
    KICK_CLIENT_SECRET = os.getenv("KICK_CLIENT_SECRET", "")
    KICK_CHANNEL_SLUG = os.getenv("KICK_CHANNEL_SLUG") or "butterflygirl"
    # TikTok username used by the unofficial TikTokLive status checker.
    TIKTOK_UNIQUE_ID = (os.getenv("TIKTOK_UNIQUE_ID") or "butt3rfllygirl").lstrip("@")
    YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "")
    # Main channel (@ButterfllyGirl) -> used for "is she live on YouTube?"
    YOUTUBE_CHANNEL_ID = os.getenv("YOUTUBE_CHANNEL_ID") or "UCU6M3FKKzW7zb7_n7TGlZwQ"
    # VODs channel (@ButterflyGirlVODs) -> used for the "Recent VODs" list
    YOUTUBE_VODS_CHANNEL_ID = os.getenv("YOUTUBE_VODS_CHANNEL_ID") or "UCn3Wy1BV0dh_37Vx7uz0Gxg"
    LIVE_CACHE_SECONDS = int(os.getenv("LIVE_CACHE_SECONDS", "30"))
    VOD_CACHE_SECONDS = int(os.getenv("VOD_CACHE_SECONDS", "300"))
    ALLOWED_ORIGINS = {
        x.strip() for x in os.getenv(
            "ALLOWED_ORIGINS",
            "http://127.0.0.1:5000,http://localhost:5000"
        ).split(",") if x.strip()
    }

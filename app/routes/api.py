from flask import Blueprint, jsonify, request, current_app
from app.services.live import get_status
from app.services.cloudflare import public_worker_request

api_bp = Blueprint("api", __name__)

ALL_PLATFORMS = ("twitch", "kick", "youtube", "tiktok")
TEST_MODES = {"offline", "twitch", "kick", "youtube", "tiktok", "multi", "vods"}

def _platform(name, live=False, title=None, viewers=None):
    # Mock data: point to the real channel so the chips can be click-tested offline.
    url = current_app.config["SOCIALS"].get(name, "#")
    return {
        "name": name,
        "configured": True,
        "is_live": live,
        "url": url if url != "#" else "#streams",
        "title": title,
        "category": "Just Chatting" if live else None,
        "viewer_count": viewers,
        "started_at": None,
    }

def _all(**live):
    """Every platform; `live` maps name -> (title, viewers) for the ones that are live."""
    return [
        _platform(n, True, *live[n]) if n in live else _platform(n)
        for n in ALL_PLATFORMS
    ]

def _mock_status(mode):
    vods = [
        {"title": "Previous Stream", "platform": "youtube_vods", "date": "Offline test", "url": "#"},
        {"title": "Late Night Chat", "platform": "youtube_vods", "date": "Offline test", "url": "#"},
        {"title": "Gaming Night", "platform": "youtube_vods", "date": "Offline test", "url": "#"},
    ]
    modes = {
        "offline": {"is_live": False, "platforms": _all(), "recent_vods": []},
        "twitch": {"is_live": True, "platforms": _all(twitch=("ButterflyGirl — Offline Test on Twitch", 128)), "recent_vods": []},
        "kick": {"is_live": True, "platforms": _all(kick=("ButterflyGirl — Offline Test on Kick", 57)), "recent_vods": []},
        "youtube": {"is_live": True, "platforms": _all(youtube=("ButterflyGirl — Offline Test on YouTube", 84)), "recent_vods": []},
        "tiktok": {"is_live": True, "platforms": _all(tiktok=("ButterflyGirl — Offline Test on TikTok", 391)), "recent_vods": []},
        "multi": {
            "is_live": True,
            "platforms": _all(
                twitch=("ButterflyGirl — Multi-platform Test", 128),
                kick=("ButterflyGirl — Multi-platform Test", 57),
                youtube=("ButterflyGirl — Multi-platform Test", 84),
                tiktok=("ButterflyGirl — Multi-platform Test", 391),
            ),
            "recent_vods": vods[:2],
        },
        "vods": {"is_live": False, "platforms": _all(), "recent_vods": vods},
    }
    return modes.get(mode, modes["offline"])

@api_bp.route("/status")
def status():
    test_mode = request.args.get("test", "").lower()
    if test_mode in TEST_MODES:
        return jsonify({"status": "success", "data": _mock_status(test_mode), "mode": "mock"})

    try:
        return jsonify({"status": "success", "data": get_status(), "mode": "live-providers"})
    except Exception as exc:
        current_app.logger.warning("Aggregate live status failed (%s)", type(exc).__name__)
        return jsonify({
            "status": "degraded",
            "data": {
                "is_live": False,
                "platforms": [dict(p, availability="check-failed", error="status_unavailable") for p in _all()],
                "recent_vods": [],
            },
            "mode": "fallback",
            "error": "status_unavailable",
        })

@api_bp.route("/health")
def health():
    return jsonify({
        "status": "ok",
        "service": "butterfly-girl",
        "live_providers": list(ALL_PLATFORMS),
        "mock_tests": sorted(TEST_MODES),
    })


@api_bp.route("/museum-images")
def museum_images():
    payload = public_worker_request("/v1/public/museum-images")
    if payload is None:
        return jsonify({"error": "museum_service_unavailable"}), 503
    return jsonify(payload)


@api_bp.route("/events/active")
def active_event():
    payload = public_worker_request("/v1/public/events/active")
    if payload is None:
        return jsonify({"error": "event_service_unavailable"}), 503
    return jsonify(payload)


@api_bp.route("/events/<event_id>")
def event_details(event_id):
    from urllib.parse import quote
    payload = public_worker_request("/v1/public/events/" + quote(event_id, safe=""))
    if payload is None:
        return jsonify({"error": "event_service_unavailable"}), 503
    return jsonify(payload)

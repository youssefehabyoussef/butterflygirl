from flask import Blueprint, render_template, Response, current_app, request
from config import SOCIALS
import json, os, re
from urllib.parse import urlparse, parse_qs
from app.services.cloudflare import public_worker_request

main_bp = Blueprint("main", __name__)

def _embed_url(platform, video_url, video_id=""):
    """Return a safe official embed URL for supported collaboration providers."""
    from urllib.parse import urlparse
    platform = (platform or "youtube").lower()
    parsed = urlparse(video_url or "")
    host = (parsed.hostname or "").lower().removeprefix("www.")
    if platform == "youtube":
        video_id = video_id or (parse_qs(parsed.query).get("v", [""])[0] if host in {"youtube.com", "m.youtube.com"} else parsed.path.strip("/").split("/")[-1])
        if re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id or ""):
            return f"https://www.youtube-nocookie.com/embed/{video_id}"
    elif platform == "instagram" and host in {"instagram.com", "instagr.am"}:
        parts = [part for part in parsed.path.split("/") if part]
        if len(parts) >= 2 and parts[0] in {"p", "reel", "tv"}:
            return f"https://www.instagram.com/{parts[0]}/{parts[1]}/embed"
    elif platform == "tiktok" and host in {"tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"}:
        match = re.search(r"/video/(\d+)", parsed.path)
        if match:
            return f"https://www.tiktok.com/embed/v2/{match.group(1)}"
    return ""

@main_bp.route("/")
def index():
    """Render the homepage with the five most recently added published collaborations."""
    data_file = os.path.join(current_app.root_path, 'static', 'data', 'collaborations.json')
    latest_videos = []
    payload = public_worker_request('/v1/public/collaborations')
    try:
        if payload is not None:
            raw_items = payload.get('items', []) if isinstance(payload, dict) else []
        else:
            with open(data_file, 'r', encoding='utf-8') as handle:
                data = json.load(handle)
            raw_items = data.get('collaborations', []) if isinstance(data, dict) else data
        if isinstance(raw_items, list):
            for item in raw_items:
                if not isinstance(item, dict) or item.get('published', True) is False:
                    continue
                platform = str(item.get('platform') or 'youtube').lower()
                video_url = str(item.get('video_url') or item.get('youtube_url') or '').strip()
                video_id = str(item.get('provider_id') or item.get('video_id') or '').strip()
                thumbnail_url = str(item.get('thumbnail_url') or '').strip()
                if platform == 'youtube' and not thumbnail_url and re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id):
                    thumbnail_url = f'https://i.ytimg.com/vi/{video_id}/hqdefault.jpg'
                if platform not in {'youtube', 'instagram', 'tiktok'} or not video_url or not thumbnail_url:
                    continue
                latest_videos.append({
                    'platform': platform,
                    'video_id': video_id,
                    'video_url': video_url,
                    'thumbnail_url': thumbnail_url,
                    'embed_url': _embed_url(platform, video_url, video_id),
                    'title': str(item.get('title', 'Untitled collaboration'))[:180],
                    'partner': str(item.get('partner', 'ButterflyGirl'))[:120],
                })
            latest_videos = latest_videos[:5]
    except (OSError, ValueError, TypeError) as exc:
        current_app.logger.warning('Could not load homepage collaborations: %s', exc)
    return render_template('index.html', show_loading=True, socials=SOCIALS, latest_videos=latest_videos)


@main_bp.route('/easter-eggs')
def easter_eggs():
    """Show the dedicated Easter Eggs discovery page without revealing secret codes."""
    return render_template('easter_eggs.html', show_loading=False, socials=SOCIALS)


@main_bp.route('/museum')
def museum():
    return render_template('museum.html', show_loading=False, socials=SOCIALS)


@main_bp.route('/collaborations')
def collaborations():
    """Render every published collaboration, supporting YouTube, Instagram and TikTok."""
    data_file = os.path.join(current_app.root_path, 'static', 'data', 'collaborations.json')
    videos = []
    payload = public_worker_request('/v1/public/collaborations')
    try:
        if payload is not None:
            raw_items = payload.get('items', []) if isinstance(payload, dict) else []
        else:
            with open(data_file, 'r', encoding='utf-8') as handle:
                data = json.load(handle)
            raw_items = data.get('collaborations', []) if isinstance(data, dict) else data
        if not isinstance(raw_items, list):
            raise ValueError('"collaborations" must be a JSON array')
        for item in raw_items:
            if not isinstance(item, dict) or item.get('published', True) is False:
                continue
            platform = str(item.get('platform') or 'youtube').lower()
            video_url = str(item.get('video_url') or item.get('youtube_url') or '').strip()
            video_id = str(item.get('provider_id') or item.get('video_id') or '').strip()
            thumbnail_url = str(item.get('thumbnail_url') or '').strip()
            if platform == 'youtube' and not thumbnail_url and re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id):
                thumbnail_url = f'https://i.ytimg.com/vi/{video_id}/hqdefault.jpg'
            if platform not in {'youtube', 'instagram', 'tiktok'} or not video_url or not thumbnail_url:
                current_app.logger.warning('Skipping collaboration with incomplete media metadata')
                continue
            videos.append({
                'id': str(item.get('id', video_id))[:80], 'platform': platform,
                'video_id': video_id, 'video_url': video_url, 'thumbnail_url': thumbnail_url,
                'embed_url': _embed_url(platform, video_url, video_id),
                'title': str(item.get('title', 'Untitled collaboration'))[:180],
                'partner': str(item.get('partner', 'ButterflyGirl'))[:120],
                'category': str(item.get('category', 'Other'))[:60],
                'date': str(item.get('date', ''))[:40],
                'description': str(item.get('description', ''))[:1200],
                'tags': [str(tag)[:40] for tag in item.get('tags', []) if isinstance(tag, (str, int, float))][:20] if isinstance(item.get('tags', []), list) else [],
            })
    except (OSError, ValueError, TypeError) as exc:
        current_app.logger.error('Could not load collaboration data: %s', exc)

    categories = sorted({v['category'] for v in videos if v.get('category')})
    return render_template('collaborations.html', show_loading=False, socials=SOCIALS, videos=videos, categories=categories)

@main_bp.route("/robots.txt")
def robots():
    body = render_template("robots.txt").replace(
        "Sitemap: /sitemap.xml", f"Sitemap: {request.url_root.rstrip('/')}/sitemap.xml"
    )
    return Response(body, mimetype="text/plain")

@main_bp.route("/sitemap.xml")
def sitemap():
    base = request.url_root.rstrip("/")
    pages = ("/", "/collaborations", "/museum")
    locations = "\n".join(f"    <url><loc>{base}{path}</loc></url>" for path in pages)
    xml = f'''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{locations}
</urlset>'''
    return Response(xml, mimetype="application/xml")

@main_bp.app_errorhandler(404)
def page_not_found(error):
    return render_template("404.html", show_loading=False, socials=SOCIALS), 404

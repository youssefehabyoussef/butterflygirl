from __future__ import annotations

import csv
import io
import json
import secrets
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from functools import wraps
from pathlib import Path
from urllib.parse import urlencode, quote

import requests
from flask import (
    Blueprint, Response, abort, current_app, flash, jsonify, redirect, render_template,
    request, session, url_for,
)
from app.services.cloudflare import WorkerAPIError, worker_request

admin_bp = Blueprint("admin", __name__)
DISCORD_API = "https://discord.com/api/v10"


def _roles_config():
    path = Path(current_app.root_path).parent / "config" / "discord_roles.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    discord = data.get("discord") if isinstance(data.get("discord"), dict) else {}
    role_map = discord.get("roles") if isinstance(discord.get("roles"), dict) else {}
    developer = data.get("developer") if isinstance(data.get("developer"), dict) else {}
    def role_ids(key, legacy=None):
        values = role_map.get(key, role_map.get(legacy, []) if legacy else [])
        if isinstance(values, (str, int)):
            values = [values]
        return [str(value).strip() for value in values if str(value).strip()]
    return {
        "guild_id": str(discord.get("server_id", "")).strip(),
        "admin_roles": role_ids("admin"),
        "co_owner_roles": role_ids("co_owner", "co-owner"),
        "webmaster_roles": role_ids("webmaster", "moderator"),
        "developer_id": str(developer.get("discord_user_id", "")).strip(),
        "developer_bypass": developer.get("bypass_role_check") is True,
    }


FULL_ACCESS_ROLES = ("developer", "admin", "co_owner")
ALL_SITE_ROLES = (*FULL_ACCESS_ROLES, "webmaster")


def _is_revoked_user(user_id):
    """Fail closed if the Worker cannot confirm the site's access-revocation state."""
    try:
        result = worker_request("/v1/admin/access-revocations/" + quote(str(user_id), safe=""))
        return bool(result.get("revoked"))
    except WorkerAPIError:
        current_app.logger.warning("Unable to verify access-revocation status")
        return True


def _record_team_member(user, role):
    try:
        worker_request("/v1/admin/team-members/record", "POST", json_body={
            "user_id": str(user.get("id", "")),
            "username": user.get("global_name") or user.get("username") or "Discord user",
            "role": role,
        })
    except WorkerAPIError:
        current_app.logger.exception("Unable to update the Developer team directory")


def _redirect_uri():
    configured = current_app.config.get("DISCORD_REDIRECT_URI", "").strip()
    return configured or url_for("admin.callback", _external=True)


def _csrf():
    if not session.get("csrf_token"):
        session["csrf_token"] = secrets.token_urlsafe(32)
    return session["csrf_token"]


def _check_csrf():
    supplied = request.headers.get("X-CSRF-Token") or request.form.get("csrf", "")
    expected = session.get("csrf_token", "")
    if not expected or not secrets.compare_digest(expected, supplied):
        abort(400, description="CSRF validation failed")


def _discord_request(path: str, access_token: str):
    try:
        response = requests.get(DISCORD_API + path, headers={"Authorization": f"Bearer {access_token}"}, timeout=12)
    except requests.RequestException:
        return None
    if not response.ok:
        return None
    try:
        return response.json()
    except ValueError:
        return None


def _exchange_code(code: str):
    client_id = current_app.config.get("DISCORD_CLIENT_ID", "")
    client_secret = current_app.config.get("DISCORD_CLIENT_SECRET", "")
    if not client_id or not client_secret:
        raise RuntimeError("Discord OAuth credentials are not configured")
    response = requests.post(
        "https://discord.com/api/oauth2/token",
        data={
            "client_id": client_id,
            "client_secret": client_secret,
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": _redirect_uri(),
        },
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=15,
    )
    response.raise_for_status()
    return response.json()


def _refresh_tokens(record):
    refresh_token = record.get("refresh_token", "")
    if not refresh_token:
        return None
    try:
        response = requests.post(
            "https://discord.com/api/oauth2/token",
            data={
                "client_id": current_app.config.get("DISCORD_CLIENT_ID", ""),
                "client_secret": current_app.config.get("DISCORD_CLIENT_SECRET", ""),
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
            timeout=15,
        )
        if not response.ok:
            return None
        payload = response.json()
    except (requests.RequestException, ValueError):
        return None
    return {
        **record,
        "access_token": payload.get("access_token", ""),
        "refresh_token": payload.get("refresh_token", refresh_token),
        "expires_at": int(time.time()) + int(payload.get("expires_in", 604800)),
    }


def _authorize_user(user, access_token):
    if not user or not user.get("id"):
        return None
    cfg = _roles_config()
    user_id = str(user["id"])
    if cfg["developer_bypass"] and cfg["developer_id"] not in ("", "YOUR_DISCORD_USER_ID") and secrets.compare_digest(user_id, cfg["developer_id"]):
        return "developer"
    if not cfg["guild_id"]:
        return None
    member = _discord_request(f"/users/@me/guilds/{cfg['guild_id']}/member", access_token)
    if not member or not isinstance(member.get("roles"), list):
        return None
    held = {str(role) for role in member["roles"]}
    # Prioritize Full Access in case Discord accounts hold more than one mapped role.
    if held.intersection(cfg["co_owner_roles"]):
        return "co_owner"
    if held.intersection(cfg["admin_roles"]):
        return "admin"
    if held.intersection(cfg["webmaster_roles"]):
        return "webmaster"
    return None


def _store_oauth_session(record):
    worker_request("/v1/admin/oauth-sessions", "POST", json_body=record)


def _verified_session():
    """Fetch server-side OAuth tokens and re-check Discord identity/roles on every request."""
    session_id = session.get("admin_session_id")
    if not session_id:
        return None
    try:
        record = worker_request("/v1/admin/oauth-sessions/" + quote(str(session_id), safe=""))
    except WorkerAPIError:
        return None
    record = record.get("session") if isinstance(record, dict) else None
    if not record or not record.get("access_token"):
        return None
    if int(record.get("expires_at", 0)) <= int(time.time()) + 60:
        refreshed = _refresh_tokens(record)
        if not refreshed:
            try:
                worker_request("/v1/admin/oauth-sessions/" + quote(str(session_id), safe=""), "DELETE")
            except WorkerAPIError:
                pass
            return None
        record = refreshed
        try:
            worker_request("/v1/admin/oauth-sessions/" + quote(str(session_id), safe=""), "PUT", json_body=record)
        except WorkerAPIError:
            return None
    user = _discord_request("/users/@me", record["access_token"])
    if not user or str(user.get("id", "")) != str(record.get("user_id", "")):
        return None
    if _is_revoked_user(user.get("id", "")):
        return None
    role = _authorize_user(user, record["access_token"])
    if not role:
        return None
    return role, user, record


def _actor():
    return {"id": session.get("discord_user_id", ""), "name": session.get("discord_username", "Discord user"), "role": session.get("role", "")}




_AUDIT_ACTION_LABELS = {
    "ADMIN_LOGIN": "تسجيل الدخول", "ADMIN_LOGOUT": "تسجيل الخروج",
    "COLLABORATION_SAVED": "إضافة أو تعديل تعاون", "COLLABORATION_DELETED": "حذف تعاون",
    "COLLABORATION_VISIBILITY_CHANGED": "تغيير حالة نشر تعاون", "MUSEUM_IMAGE_PUBLISHED": "رفع صورة للمتحف",
    "MUSEUM_IMAGE_DELETED": "حذف صورة من المتحف", "MUSEUM_IMAGE_UPDATED": "تعديل صورة المتحف",
    "COLLABORATIONS_POST": "إضافة أو تعديل تعاون", "COLLABORATIONS_DELETE": "حذف تعاون",
    "COLLABORATIONS_PATCH": "تغيير حالة نشر تعاون", "MUSEUM_IMAGES_POST": "رفع صورة للمتحف",
    "MUSEUM_IMAGES_DELETE": "حذف صورة من المتحف", "MUSEUM_IMAGES_PATCH": "تعديل صورة المتحف",
    "SITE_SETTINGS_PUT": "تغيير إعدادات الأمان", "EVENTS_POST": "إنشاء إيفنت",
    "EVENT_PARTICIPANTS_POST": "إضافة مشارك للإيفنت", "EVENT_ACTION_POST": "تنفيذ إجراء على إيفنت",
    "KICK_SUBSCRIBE_POST": "ربط Kick Webhook",
    "COLLABORATION_APPROVALS_POST": "طلب موافقة على تعاون",
    "COLLABORATION_REQUESTS_POST": "إنشاء طلب تعاون",
    "COLLABORATION_REQUEST_REJECTED": "رفض طلب تعاون",
    "COLLABORATION_REQUEST_APPROVED": "الموافقة على طلب تعاون",
    "TEAM_ACCESS_REVOKED": "إيقاف وصول حساب إلى الموقع",
    "TEAM_ACCESS_RESTORED": "استعادة وصول حساب إلى الموقع",
}

def _audit_safe_request_details(api_path):
    """Capture useful submitted fields without recording credentials or raw file contents."""
    excluded = {"actor", "csrf", "access_token", "refresh_token", "token", "secret", "password", "authorization", "cookie"}
    is_sensitive = lambda key: any(part in str(key).lower() for part in ("token", "secret", "password", "authorization", "cookie")) or str(key).lower() in excluded
    if request.files:
        details = {key: value for key, value in request.form.items() if not is_sensitive(key)}
        uploaded = request.files.get("file")
        if uploaded:
            details["file"] = {"name": uploaded.filename or "", "content_type": uploaded.mimetype or "", "size_bytes": request.content_length}
        return details
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return {}
    details = {}
    for key, value in payload.items():
        if is_sensitive(key):
            continue
        if isinstance(value, (str, int, float, bool)) or value is None:
            details[key] = str(value)[:1200] if isinstance(value, str) else value
        elif isinstance(value, list):
            details[key] = [str(item)[:160] for item in value[:30]]
        elif isinstance(value, dict):
            details[key] = {str(k)[:60]: str(v)[:240] for k, v in list(value.items())[:20] if not is_sensitive(k)}
    return details

def _record_proxy_audit(api_path, status, error=""):
    method = request.method.upper()
    key = api_path.replace("v1/admin/", "").replace("/", "_").upper()
    action_key = f"{key.replace('-', '_')}_{method}"
    action = _AUDIT_ACTION_LABELS.get(action_key)
    if not action and key.startswith("EVENTS_") and key.endswith("_ACTION"):
        action = "تنفيذ إجراء على إيفنت"
    if not action and key.startswith("EVENTS_") and key.endswith("_PARTICIPANTS"):
        action = "إضافة مشارك للإيفنت"
    action = action or action_key.replace("_", " ").title()
    details = {
        "endpoint": "/" + api_path, "method": method,
        "submitted": _audit_safe_request_details(api_path),
        "http_status": int(status), "outcome": "success" if 200 <= int(status) < 400 else "failure",
    }
    if error:
        details["error"] = str(error)[:500]
    try:
        worker_request("/v1/admin/audit-logs/record", "POST", json_body={
            "actor": _actor(), "action": "ADMIN_ACTION_ATTEMPT", "details": {"action_label": action, **details},
        })
    except WorkerAPIError:
        current_app.logger.exception("Unable to persist audit entry for %s", api_path)

def _present_admin_log(item):
    try:
        details = json.loads(item.get("details_json") or "{}")
    except (TypeError, ValueError):
        details = {}
    outcome = details.get("outcome")
    action = details.get("action_label") or _AUDIT_ACTION_LABELS.get(item.get("action"), item.get("action", "عملية"))
    if item.get("action") == "ADMIN_ACTION_ATTEMPT":
        submitted = details.get("submitted") or {}
        summary_parts = []
        field_labels = {"title": "العنوان", "video_url": "رابط الفيديو", "youtube_url": "رابط الفيديو", "thumbnail_url": "رابط الغلاف", "partner": "الشريك", "published": "الحالة", "reason": "السبب", "name": "الاسم", "display_name": "اسم المشارك", "artist": "الفنان", "category": "التصنيف", "description": "الوصف", "sort_order": "ترتيب العرض", "seconds": "مدة التصويت بالثواني"}
        event_actions = {"start": "بدء الإيفنت", "pause": "إيقاف مؤقت", "resume": "استكمال الإيفنت", "next": "الانتقال للمشارك التالي", "skip": "تخطي المشارك", "open_vote": "فتح التصويت", "close_vote": "إغلاق التصويت", "end": "إنهاء الإيفنت", "show_participant": "عرض مشارك"}
        if submitted.get("action"):
            summary_parts.append("الإجراء: " + event_actions.get(str(submitted["action"]), str(submitted["action"])))
        for key, label in field_labels.items():
            if key in submitted and submitted[key] not in (None, ""):
                value = submitted[key]
                if key == "published": value = "نشر" if value in (True, "True", "true", 1, "1") else "إخفاء"
                summary_parts.append(f"{label}: {value}")
        if submitted.get("file"):
            summary_parts.append("الملف: " + str(submitted["file"].get("name", "صورة")))
        summary = " · ".join(summary_parts) or "تم تنفيذ إجراء إداري على أحد عناصر الموقع."
    else:
        summary = details.get("title") or details.get("reason") or "تم تسجيل الحدث"
    if details.get("error"):
        error_labels = {
            "valid_supported_video_url_and_title_required": "رابط YouTube أو Instagram أو TikTok غير صالح أو عنوان الفيديو مفقود.",
            "thumbnail_required_or_unavailable": "صورة الغلاف غير موجودة أو لا يمكن الوصول إليها عبر HTTPS.",
            "thumbnail_no_longer_available": "تعذر الوصول إلى صورة الغلاف وقت الموافقة؛ أعد إرسال الطلب بغلاف صالح.",
            "not_found": "العنصر المطلوب غير موجود.",
            "unsupported_image_type": "نوع ملف الصورة غير مدعوم.",
            "image_too_large_max_4mb": "حجم الصورة أكبر من الحد المسموح (4MB).",
            "rights_confirmation_required": "لم يتم تأكيد حقوق استخدام الصورة.",
            "source_url_must_be_http_or_https": "رابط المصدر غير صالح.",
            "site_locked": "النظام في وضع القراءة فقط.",
            "unauthorized": "لم يتم السماح بالعملية.",
        }
        error_text = error_labels.get(str(details["error"]), str(details["error"]))
        summary += " · السبب: " + error_text
    item["admin_action_label"] = action
    item["admin_summary"] = summary
    item["admin_actor_role"] = {"developer": "مطوّر", "admin": "مدير", "co_owner": "مدير مشارك", "webmaster": "مسؤول محتوى", "moderator": "مسؤول محتوى", "system": "النظام"}.get(item.get("actor_role"), item.get("actor_role", ""))
    try:
        local_zone = ZoneInfo("Africa/Cairo")
        created = datetime.strptime(item.get("created_at", ""), "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        item["admin_created_at"] = created.astimezone(local_zone).strftime("%Y-%m-%d %I:%M:%S %p")
    except (ValueError, TypeError):
        item["admin_created_at"] = item.get("created_at", "")
    item["admin_outcome"] = outcome or ("success" if item.get("action") in ("ADMIN_LOGIN", "ADMIN_LOGOUT") else "recorded")
    return item


def _role_required(*allowed):
    def decorator(fn):
        @wraps(fn)
        def wrapped(*args, **kwargs):
            verified = _verified_session()
            if not verified:
                session.clear()
                if request.path.endswith("/logout"):
                    return redirect(url_for("admin.login"))
                return redirect(url_for("admin.login"))
            role, user, record = verified
            session["role"] = role
            session["discord_user_id"] = str(user.get("id", ""))
            session["discord_username"] = user.get("global_name") or user.get("username") or "Discord user"
            if allowed and role not in allowed:
                abort(403)
            request.admin_role = role
            request.admin_user = user
            return fn(*args, **kwargs)
        return wrapped
    return decorator


@admin_bp.route("/login")
def login():
    if session.get("admin_session_id"):
        verified = _verified_session()
        if verified:
            return redirect(url_for("admin.dashboard"))
        session.clear()
    error = None
    if not current_app.config.get("DISCORD_CLIENT_ID") or not current_app.config.get("DISCORD_CLIENT_SECRET"):
        error = "أضف Discord Client ID وClient Secret في إعدادات Vercel أولًا."
    return render_template("admin_login.html", csrf=_csrf(), error=error)


@admin_bp.route("/oauth/start")
def oauth_login():
    client_id = current_app.config.get("DISCORD_CLIENT_ID", "")
    if not client_id or not current_app.config.get("DISCORD_CLIENT_SECRET", ""):
        flash("Discord OAuth غير مضبوط. أضف Client ID وClient Secret في Vercel.", "error")
        return redirect(url_for("admin.login"))
    state = secrets.token_urlsafe(32)
    session["discord_oauth_state"] = state
    params = {
        "client_id": client_id,
        "redirect_uri": _redirect_uri(),
        "response_type": "code",
        "scope": "identify guilds.members.read",
        "state": state,
    }
    return redirect("https://discord.com/oauth2/authorize?" + urlencode(params))


@admin_bp.route("/callback")
def callback():
    state = request.args.get("state", "")
    expected = session.pop("discord_oauth_state", "")
    if not expected or not secrets.compare_digest(expected, state):
        abort(400, description="Discord OAuth state validation failed")
    code = request.args.get("code", "")
    if not code:
        flash("لم يكتمل تسجيل الدخول من Discord.", "error")
        return redirect(url_for("admin.login"))
    try:
        tokens = _exchange_code(code)
    except (requests.RequestException, ValueError, RuntimeError) as exc:
        current_app.logger.warning("Discord OAuth exchange failed: %s", exc)
        flash("تعذر إكمال تسجيل الدخول من Discord. راجع إعدادات OAuth.", "error")
        return redirect(url_for("admin.login"))
    access = tokens.get("access_token", "")
    user = _discord_request("/users/@me", access)
    role = _authorize_user(user, access)
    if not role or _is_revoked_user(user.get("id", "")):
        session.clear()
        flash("حسابك لا يمتلك صلاحية دخول لوحة التحكم أو تم إيقاف وصوله من الموقع.", "error")
        return redirect(url_for("admin.login"))
    if not access or not tokens.get("refresh_token"):
        session.clear()
        flash("Discord لم يُرجع بيانات جلسة مكتملة. جرّب تسجيل الدخول مرة أخرى.", "error")
        return redirect(url_for("admin.login"))
    session_id = secrets.token_urlsafe(36)
    record = {
        "id": session_id,
        "user_id": str(user["id"]),
        "username": user.get("global_name") or user.get("username") or "Discord user",
        "access_token": access,
        "refresh_token": tokens.get("refresh_token", ""),
        "expires_at": int(time.time()) + int(tokens.get("expires_in", 604800)),
        "role": role,
    }
    try:
        _store_oauth_session(record)
    except WorkerAPIError as exc:
        current_app.logger.warning("Could not store Discord admin session: %s", exc)
        session.clear()
        flash("خدمة الجلسات الآمنة في Cloudflare غير متاحة. راجع إعداد D1 وWorker.", "error")
        return redirect(url_for("admin.login"))
    session.clear()
    session["admin_session_id"] = session_id
    session["role"] = role
    session["discord_user_id"] = str(user["id"])
    session["discord_username"] = record["username"]
    session["csrf_token"] = secrets.token_urlsafe(32)
    session.permanent = True
    _record_team_member(user, role)
    return redirect(url_for("admin.dashboard"))


@admin_bp.route("/logout", methods=["POST"])
@_role_required(*ALL_SITE_ROLES)
def logout():
    _check_csrf()
    session_id = session.get("admin_session_id")
    if session_id:
        try:
            worker_request("/v1/admin/oauth-sessions/" + quote(str(session_id), safe=""), "DELETE")
        except WorkerAPIError:
            current_app.logger.warning("Unable to revoke Cloudflare-backed session")
    session.clear()
    return redirect(url_for("admin.login"))


@admin_bp.route("/")
@_role_required(*ALL_SITE_ROLES)
def dashboard():
    role = session.get("role")
    try:
        stats = worker_request("/v1/admin/stats")
        collabs = worker_request("/v1/admin/collaborations").get("items", [])
        museum = worker_request("/v1/admin/museum-images").get("items", [])
        if role in FULL_ACCESS_ROLES:
            events = worker_request("/v1/admin/events").get("items", [])
            approval_requests = worker_request("/v1/admin/collaboration-requests").get("items", [])
            filters = {key: request.args.get(key, "").strip() for key in ("from", "to", "user", "action", "q")}
            has_filters = any(filters.values())
            query = {key: value for key, value in filters.items() if value and key not in ("from", "to")}
            try:
                local_zone = ZoneInfo("Africa/Cairo")
                if filters["from"]:
                    start_local = datetime.strptime(filters["from"], "%Y-%m-%d").replace(tzinfo=local_zone)
                    query["from_ts"] = start_local.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
                if filters["to"]:
                    end_local = (datetime.strptime(filters["to"], "%Y-%m-%d") + timedelta(days=1)).replace(tzinfo=local_zone)
                    query["to_ts"] = end_local.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            except ValueError:
                pass
            if not has_filters:
                query["since_hours"] = "48"
            logs = worker_request("/v1/admin/audit-logs?" + urlencode(query)).get("items", [])
            if role in FULL_ACCESS_ROLES:
                logs = [_present_admin_log(item) for item in logs]
            settings = worker_request("/v1/admin/site-settings")
            team_data = worker_request("/v1/admin/team-members") if role == "developer" else {"items": [], "revoked": []}
        else:
            events, logs, settings, approval_requests, team_data = [], [], {"lockdown": False}, [], {"items": [], "revoked": []}
    except WorkerAPIError as exc:
        stats, collabs, museum, events, logs, settings, approval_requests, team_data = {}, [], [], [], [], {"lockdown": False}, [], {"items": [], "revoked": []}
        flash(f"خدمة Cloudflare: {exc.message}", "error")
    return render_template(
        "admin_dashboard.html", role=role, username=session.get("discord_username"),
        csrf=_csrf(), stats=stats, collabs=collabs, museum_images=museum,
        events=events, logs=logs, settings=settings, roles_config=_roles_config(),
        approval_requests=approval_requests, team_members=team_data.get("items", []), revoked_members=team_data.get("revoked", []),
        audit_filters=request.args, audit_filtered=bool(any(request.args.get(k) for k in ("from", "to", "user", "action", "q"))),
        worker_configured=bool(current_app.config.get("BUTTERFLYGIRL_ADMIN_API") and current_app.config.get("BUTTERFLYGIRL_ADMIN_API_TOKEN")),
    )


@admin_bp.route("/api/<path:api_path>", methods=["GET", "POST", "PATCH", "DELETE", "PUT"])
@_role_required(*ALL_SITE_ROLES)
def api_proxy(api_path):
    if not api_path.startswith("v1/admin/"):
        abort(404)
    role = session.get("role")
    is_museum = api_path.startswith("v1/admin/museum-images")
    is_collabs = api_path.startswith("v1/admin/collaborations")
    is_full_access = role in FULL_ACCESS_ROLES
    if role == "webmaster" and not (
        (api_path == "v1/admin/collaborations" and request.method in ("GET", "POST"))
        or (api_path == "v1/admin/collaborations/preview" and request.method == "GET")
        or (is_collabs and request.method == "DELETE")
        or (api_path == "v1/admin/museum-images" and request.method in ("GET", "POST"))
        or (api_path == "v1/admin/stats" and request.method == "GET")
    ):
        _record_proxy_audit(api_path, 403, "غير مصرح لهذا الدور بتنفيذ العملية")
        abort(403)
    if not is_full_access:
        # A Webmaster may create/delete requests and upload Museum images, but may
        # not edit/publish content, review requests, read Audit Logs, or manage events.
        if api_path == "v1/admin/collaborations" and request.method == "POST":
            submitted = request.get_json(silent=True) or {}
            if submitted.get("id"):
                _record_proxy_audit(api_path, 403, "تعديل التعاون يتطلب صلاحية Full Access")
                abort(403)
    if api_path.startswith("v1/admin/team-members") or api_path.startswith("v1/admin/access-revocations"):
        if role != "developer":
            _record_proxy_audit(api_path, 403, "إدارة حسابات الفريق متاحة للمطور فقط")
            abort(403)
    if api_path.startswith("v1/admin/collaboration-requests") and role not in FULL_ACCESS_ROLES:
        _record_proxy_audit(api_path, 403, "مراجعة طلبات التعاون تتطلب Full Access")
        abort(403)
    if request.method != "GET":
        try:
            _check_csrf()
        except Exception:
            _record_proxy_audit(api_path, 400, "فشل التحقق من CSRF")
            raise
    path = "/" + api_path
    if request.query_string:
        path += "?" + request.query_string.decode("utf-8", errors="ignore")
    actor = _actor()
    try:
        if request.files:
            file = request.files.get("file")
            if not file:
                abort(400)
            form = {key: request.form.get(key, "") for key in request.form}
            form["created_by"] = actor["id"]
            form["created_role"] = actor["role"]
            payload = file.read(4 * 1024 * 1024 + 1)
            if len(payload) > 4 * 1024 * 1024:
                return jsonify({"error": "image_too_large_max_4mb"}), 413
            result = worker_request(path, request.method, files={"file": (file.filename, payload, file.mimetype or "application/octet-stream")}, data=form)
        else:
            body = request.get_json(silent=True)
            if request.method in ("POST", "PATCH", "PUT", "DELETE"):
                body = body if isinstance(body, dict) else {}
                body["actor"] = actor
                if request.method == "POST":
                    body.setdefault("created_by", actor["id"])
            result = worker_request(path, request.method, json_body=body)
        if request.method != "GET":
            _record_proxy_audit(api_path, 200)
        return jsonify(result)
    except WorkerAPIError as exc:
        if request.method != "GET":
            _record_proxy_audit(api_path, exc.status_code, exc.message)
        return jsonify({"error": exc.message}), exc.status_code


@admin_bp.route("/audit-logs.csv")
@_role_required(*FULL_ACCESS_ROLES)
def download_audit_logs():
    try:
        logs = worker_request("/v1/admin/audit-logs?all=1").get("items", [])
    except WorkerAPIError as exc:
        return jsonify({"error": exc.message}), exc.status_code
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(["created_at", "actor_id", "actor_name", "actor_role", "action", "details_json"])
    def safe_csv_cell(value):
        value = str(value or "")
        # Prevent spreadsheet formula execution when exported audit data is opened.
        if value.startswith(("=", "+", "-", "@", "\t", "\r")):
            return "'" + value
        return value

    for item in logs:
        writer.writerow([
            safe_csv_cell(item.get("created_at", "")), safe_csv_cell(item.get("actor_id", "")),
            safe_csv_cell(item.get("actor_name", "")), safe_csv_cell(item.get("actor_role", "")),
            safe_csv_cell(item.get("action", "")), safe_csv_cell(item.get("details_json", "")),
        ])
    csv_text = "\ufeff" + output.getvalue()
    return Response(
        csv_text, mimetype="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=butterflygirl-audit-logs.csv", "Cache-Control": "no-store"},
    )


@admin_bp.route("/kick/subscribe", methods=["POST"])
@_role_required(*FULL_ACCESS_ROLES)
def kick_subscribe():
    _check_csrf()
    try:
        result = worker_request("/v1/admin/kick/subscribe", "POST", json_body={"actor": _actor()})
        return jsonify(result), 200 if result.get("ok") else 502
    except WorkerAPIError as exc:
        return jsonify({"error": exc.message}), exc.status_code


@admin_bp.route("/events/overlay/<event_id>")
def event_overlay(event_id):
    return render_template("event_overlay.html", event_id=event_id)

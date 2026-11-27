"""Server-side client for the private ButterflyGirl Cloudflare Worker API."""
from __future__ import annotations

import os
from typing import Any
from urllib.parse import quote

import requests
from flask import current_app


class WorkerAPIError(RuntimeError):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def worker_request(path: str, method: str = "GET", *, json_body: Any = None,
                   files: Any = None, data: Any = None, timeout: int = 20):
    base = (current_app.config.get("BUTTERFLYGIRL_ADMIN_API") or "").rstrip("/")
    token = current_app.config.get("BUTTERFLYGIRL_ADMIN_API_TOKEN") or ""
    if not base or not token:
        raise WorkerAPIError(503, "Cloudflare Worker غير مضبوط بعد. راجع إعدادات النشر.")
    if not path.startswith("/v1/"):
        raise WorkerAPIError(400, "مسار API غير مسموح.")
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    try:
        response = requests.request(
            method.upper(), base + path, headers=headers, json=json_body,
            files=files, data=data, timeout=timeout,
        )
    except requests.RequestException as exc:
        current_app.logger.warning("Cloudflare Worker request failed: %s", exc)
        raise WorkerAPIError(502, "تعذر الاتصال بخدمة Cloudflare.") from exc
    try:
        payload = response.json()
    except ValueError:
        payload = {"error": "invalid_worker_response"}
    if not response.ok:
        message = payload.get("message") or payload.get("error") or "فشل تنفيذ العملية."
        raise WorkerAPIError(response.status_code, str(message))
    return payload


def public_worker_request(path: str, timeout: int = 10):
    base = (current_app.config.get("CLOUDFLARE_WORKER_URL") or "").rstrip("/")
    if not base:
        return None
    try:
        response = requests.get(base + path, timeout=timeout, headers={"Accept": "application/json"})
        response.raise_for_status()
        return response.json()
    except (requests.RequestException, ValueError) as exc:
        current_app.logger.warning("Public Cloudflare request failed: %s", exc)
        return None

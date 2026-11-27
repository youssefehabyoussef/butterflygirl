import os
import secrets
from datetime import timedelta
from flask import Flask, abort, request
from config import Config


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    is_production = bool(os.getenv('VERCEL') or os.getenv('FLASK_ENV') == 'production')
    app.config['SESSION_COOKIE_SECURE'] = is_production
    app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=8)
    if not app.config.get('SECRET_KEY'):
        if is_production:
            raise RuntimeError('SECRET_KEY must be configured as a persistent production secret.')
        app.secret_key = secrets.token_urlsafe(64)
        app.logger.warning('SECRET_KEY is missing; using an ephemeral development-only key.')

    from app.routes.main import main_bp
    from app.routes.api import api_bp
    from app.routes.admin import admin_bp

    app.register_blueprint(main_bp)
    app.register_blueprint(api_bp, url_prefix='/api/v1')
    app.register_blueprint(admin_bp, url_prefix='/control')

    @app.before_request
    def _block_private_upload_paths():
        # Museum uploads are served only by the private-GitHub Worker proxy.
        # Do not let Flask's built-in static route bypass the D1 published flag.
        if request.path.startswith('/static/uploads/'):
            abort(404)

    app.after_request(_security_headers)
    return app


def _security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; img-src 'self' data: https:; "
        "style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; "
        "font-src 'self' data:; connect-src 'self' https:; "
        "frame-src https://www.youtube.com https://youtube.com "
        "https://www.youtube-nocookie.com https://youtube-nocookie.com "
        "https://www.instagram.com https://instagram.com "
        "https://www.tiktok.com https://tiktok.com; "
        "frame-ancestors 'self'; base-uri 'self'; form-action 'self' https://discord.com;"
    )
    return response

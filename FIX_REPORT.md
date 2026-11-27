# ButterflyGirl — Source Repair Report

This report describes the changes made to the supplied `butterflygirl-main(3).zip` source archive. The project design and existing Flask + Vercel + Cloudflare Worker + D1 architecture were retained.

## Implemented changes

### Security and application configuration

- Removed raw upstream exception messages from Twitch, Kick, YouTube, TikTok, aggregate live-status results, and public status fallbacks. Provider failures now return stable generic error identifiers rather than request URLs or provider response details.
- Made Flask's session-cookie settings explicit (`HttpOnly`, `SameSite=Lax`, and `Secure` for production deployments).
- Production startup now requires a stable `SECRET_KEY`; only local development receives an ephemeral fallback key.
- Added Instagram and TikTok to the restrictive iframe `frame-src` allowlist while retaining the existing YouTube entries.
- Added `.gitignore`, `.env.example`, and `.python-version`.

### Museum storage and reliability

- Added a public Cloudflare Worker image route that checks the D1 publication state, validates the stored Museum path, retrieves the image from the private GitHub repository with the Worker secret, and streams the image without exposing the token.
- Added edge caching for public Museum image responses, while checking that the image remains published before serving a cached object.
- Changed Museum listing and upload responses to use the Worker image route for repository-backed images.
- Museum deletion now hides the image first, then deletes its GitHub object, and finally removes the D1 record. Failures leave a non-public record for recovery rather than a broken public image.
- The upload cap is consistently 4 MiB in Flask, the Worker, and the Admin UI. This leaves headroom below Vercel's documented default 4.5 MB Function request-body limit.
- The Worker health endpoint now probes D1 and the configured GitHub repository rather than treating the presence of a token as proof that storage works.
- Documentation now states that the current implementation uses GitHub storage and does not require R2.

### Collaborations, events, and Admin

- Public collaborations now respect `sort_order`.
- Collaboration approval recovery checks whether create/update/delete effects already landed before retrying. Create and delete retries are idempotent, and mismatched/duplicate payloads are handled as terminal outcomes.
- Starting or resuming an event now uses a conditional database update that refuses to activate an event while another event is live or paused.
- Human-readable audit formatting is applied to every role in `FULL_ACCESS_ROLES`.
- Public Museum and active-event API routes now return a service-unavailable response when Cloudflare cannot be reached instead of disguising an outage as an empty content list.

### Deployment and source cleanup

- Worker configuration uses the previously identified service name `butterflygirl-admin-worker` while preserving the D1 database name and ID found in the supplied project configuration. The migration scripts now target that same configured D1 database name.
- Added a Vercel build script in `pyproject.toml` to synchronize `app/static/` into `public/static/` during builds, while explicitly excluding the private `uploads/` directory.
- Added a Flask request guard that returns 404 for `/static/uploads/...`, preventing the built-in static route from bypassing the Worker’s Museum publication check.
- Removed the unused, incomplete Jinja template copies from `public/templates/`. Flask renders the real templates from `app/templates/`; Vercel's `public/` directory is reserved for static assets.
- Updated template references to use the existing WebP assets where available.
- Added Node.js Worker tests.

## Verification performed

| Check | Result |
|---|---|
| ZIP integrity of supplied archive | Passed before editing |
| `node --check cloudflare-worker/src/index.js` | Passed |
| `npm test` inside `cloudflare-worker/` | Passed: 5 tests |
| `python -m unittest tests.test_sync_static -v` | Passed: 1 test |
| Python AST parsing of application, config, entrypoints, and provider tests | Passed: 24 files |
| `python scripts/sync_static.py` | Passed: 59 static files synchronized |
| Compare public assets after sync | All shared static assets identical; Museum uploads excluded; no `public/templates/` directory remains |
| Search for the old migration database name in executable config | No remaining reference |
| Parse Worker package JSON, Wrangler TOML, and Vercel build configuration | Passed |
| Full Flask unit test suite (including the Flask static-upload 404 regression test) | Not run: Flask is not installed in the repair environment and package installation was unavailable |
| Live Vercel / Cloudflare / GitHub integration | Not run: this environment has no access to the owner's accounts or production secrets |

## Required owner actions before production deployment

1. Review `cloudflare-worker/wrangler.toml` against the actual Cloudflare dashboard. The existing D1 database ID was preserved rather than guessed or replaced. The source names that database `butterflygirl-admin-staging-db`; confirm that it is the intended live database before running a remote migration or deployment.
2. Confirm that the Cloudflare Worker has the required secrets: `ADMIN_API_TOKEN`, `SESSION_ENCRYPTION_KEY`, and `GITHUB_TOKEN`. The GitHub token should have only the required Contents read/write permission on the selected private media repository.
3. The current GitHub media repository is also the code repository (`Butt3rflyGirl`). Each Museum upload/delete creates a Git commit and may trigger a Vercel deployment. The source now documents the safer follow-up: move Museum files into a separate private GitHub media repository and update `GITHUB_REPO` after verifying the migrated images. This account-side migration was not performed here.
4. Set the same `ADMIN_API_TOKEN` in Vercel as `BUTTERFLYGIRL_ADMIN_API_TOKEN`, set a persistent `SECRET_KEY`, and configure the Discord OAuth values and Worker URLs.
5. Install Python dependencies and run the Flask tests locally with `python -m pip install -r requirements.txt` followed by `python -m unittest tests.test_providers -v`.
6. Run `npm install` and `npm test` inside `cloudflare-worker`, then verify `/health`, login, role checks, Museum upload/display/delete, collaboration approval, and event actions against a non-production environment before promoting.
7. Inspect existing D1 event rows for multiple `live` or `paused` events. The new guard prevents new conflicts but does not automatically change existing event records.

## Important limits

This is a source-level repair. The direct Flask static-upload 404 regression test has been added but could not be executed here because Flask is unavailable. It does not deploy the Worker, migrate the production database, create a separate GitHub media repository, rotate credentials, or test live third-party APIs. Do not treat the project as production-approved until the owner-side checks above pass.

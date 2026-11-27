#!/usr/bin/env python3
"""Sync Flask static assets into Vercel's public CDN directory."""
from __future__ import annotations

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "app" / "static"
TARGET = ROOT / "public" / "static"


def _ignore_private_uploads(directory: str, names: list[str]) -> set[str]:
    """Never copy Museum uploads into Vercel's public CDN directory."""
    if Path(directory).resolve() == SOURCE.resolve() and "uploads" in names:
        return {"uploads"}
    return set()


def main() -> None:
    if not SOURCE.is_dir():
        raise SystemExit(f"Missing static source directory: {SOURCE}")
    if TARGET.exists():
        shutil.rmtree(TARGET)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(SOURCE, TARGET, ignore=_ignore_private_uploads)
    count = sum(1 for item in TARGET.rglob("*") if item.is_file())
    print(f"Synced {count} static files: app/static -> public/static")


if __name__ == "__main__":
    main()

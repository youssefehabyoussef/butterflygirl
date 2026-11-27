#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python3}"
if [[ -x .venv/bin/python ]]; then PYTHON=".venv/bin/python"; fi
if ! "$PYTHON" -c 'import flask, requests' >/dev/null 2>&1; then
  echo "Dependencies are missing. Install them once with:"
  echo "  python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt"
  exit 1
fi
echo "ButterflyGirl is starting at http://127.0.0.1:5000/?test=offline&intro=1"
exec "$PYTHON" run.py

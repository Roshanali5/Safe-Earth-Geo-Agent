#!/usr/bin/env bash
# Start the SafeEarth backend API on http://127.0.0.1:8000
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 -m backend.app

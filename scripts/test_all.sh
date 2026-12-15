#!/usr/bin/env bash
# Offline checks: CLI intent test plus the full Python test suite.
# Frontend checks are separate: cd frontend && npm run typecheck && npm run build
set -euo pipefail
cd "$(dirname "$0")/.."
python3 safeearth.py --test
python3 -m unittest discover -s tests -v

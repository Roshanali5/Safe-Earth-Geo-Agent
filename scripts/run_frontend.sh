#!/usr/bin/env bash
# Start the SafeEarth web app on http://localhost:3000
set -euo pipefail
cd "$(dirname "$0")/../frontend"
if [ ! -d node_modules ]; then
  npm install
fi
exec npm run dev

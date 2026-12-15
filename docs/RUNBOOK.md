# Runbook, how to run SafeEarth GeoAgent locally

## Requirements

- Python 3.10 or newer for the backend and CLI. No pip installs, standard library only.
- Node.js 20 or newer and npm for the frontend.

## Run the backend

From the project root:

```bash
python3 -m backend.app
```

Backend listens on http://127.0.0.1:8000 by default. Change with environment variables `SAFEEARTH_HOST` and `SAFEEARTH_PORT`. See `.env.example`.

Check it:

```bash
curl http://127.0.0.1:8000/health
curl -X POST http://127.0.0.1:8000/api/intent -H 'Content-Type: application/json' -d '{"text":"I am sick in Rawalpindi"}'
curl -X POST http://127.0.0.1:8000/api/search -H 'Content-Type: application/json' -d '{"text":"Flood in Lisbon, nearest shelter"}'
curl -X POST http://127.0.0.1:8000/api/search -H 'Content-Type: application/json' -d '{"text":"I am sick, nearest hospital","lat":33.5973,"lon":73.0479,"accuracy_m":25}'
curl -X POST http://127.0.0.1:8000/api/route -H 'Content-Type: application/json' -d '{"from_lat":33.5973,"from_lon":73.0479,"to_lat":33.60,"to_lon":73.05}'
curl 'http://127.0.0.1:8000/api/guidance?q=flood'
```

A live search needs internet for Nominatim, Overpass and Open-Meteo. Nearby help aims for at
least four options, expanding the radius from 8 km to 16 km to 25 km when needed, and labels
the shortfall plainly when OpenStreetMap holds fewer. If Overpass times out, the answer uses
the labelled, widening Nominatim search fallback. If every help search fails, help status is
`unavailable`, never a fake empty list. First live search can be slow while Overpass retries,
later searches reuse the 24 hour cache in `cache/`.

Browser location is optional and validated: send `lat` and `lon` together, with optional
`accuracy_m`. Invalid coordinates answer HTTP 400. The location centre is used only when the
sentence names no place. Exact coordinates are never written to the transparency log.

`POST /api/route` returns walking, bike/motorcycle and car routes from the OSRM FOSSGIS
public routers, no API key, each with distance, estimated minutes and route geometry. If a
router fails, that mode returns a labelled straight-line estimate instead.

## Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. Tap Use my location and allow permission, or tap an example such
as I am sick. Click a result card or numbered map pin, then Start travel for the full-screen
route view with walking, bike and car times. With no `NEXT_PUBLIC_API_BASE`
set, this is static demo mode and the browser calls the public open-data
services directly. To use the Python backend instead, set
`NEXT_PUBLIC_API_BASE=http://127.0.0.1:8000` in `frontend/.env.local`.

Windows: backend from the project root is `py -m backend.app`. If PowerShell blocks
`npm.ps1` with an execution policy error, use `npm.cmd install` and `npm.cmd run dev` in the
frontend folder. Do not change the execution policy for this project. To point it elsewhere, set `NEXT_PUBLIC_API_BASE` before starting, for example in `frontend/.env.local`:

```bash
NEXT_PUBLIC_API_BASE=https://your-backend.example.org
```

Production build check:

```bash
cd frontend
npm run typecheck
npm run build
npm run build:static
npm run start
```

## Run the original CLI

```bash
python3 safeearth.py --test
python3 safeearth.py "I am sick in Rawalpindi, nearest hospital"
```

## Run all tests, offline

```bash
python3 -m unittest discover -s tests -v
```

Or `scripts/test_all.sh`, which runs the CLI intent test and the full test suite.

## Deployment, optional live link

Not deployed yet. Nothing in this project needs a secret for the MVP. Two modes exist:

**Static live demo (recommended for the CV link).** With `NEXT_PUBLIC_API_BASE`
unset, the frontend runs entirely in the visitor's browser: keyword intent,
guardrails and cited guidance are bundled, and search/routing call public
Nominatim, Overpass (with labelled Nominatim fallback), Open-Meteo and OSRM
directly. Build the plain static site with:

```bash
cd frontend
npm run build:static
```

That writes `frontend/out/`, which any static host can serve, including a
published Muse static artifact. Publishing still needs Roshan's approval.
Test the published link in a private browser window, including location
permission and Start travel, before putting it in the CV.

**Backend mode.** Set `NEXT_PUBLIC_API_BASE` to a public Python backend URL
at build time and the frontend uses `POST /api/search` and `POST /api/route`
exactly as before. Deploy the backend to a small Python host or container
(`docker-compose.yml` shows the shape; set `SAFEEARTH_HOST=0.0.0.0`,
`SAFEEARTH_PORT` from the host, and `SAFEEARTH_CORS_ORIGINS` to the frontend
origin), then deploy the frontend to a Next.js host.

Either way: keep attribution visible (OpenStreetMap contributors, ODbL, and
Open-Meteo), and add screenshots and a short demo video as CV evidence.

Respect Nominatim and Overpass fair-use policies: the 24 hour cache, a clear User-Agent and low request volume are already in the design. Do not add personal location storage, accounts or tracking without a privacy review.

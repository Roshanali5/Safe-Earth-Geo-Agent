# SafeEarth GeoAgent

**Write a simple need. Find nearby help on a real map.**

SafeEarth GeoAgent is a civilian disaster-resilience web app by
**Roshan Ali Khattak**. A person writes in plain words — *"I am sick"*,
*"flood, nearest shelter"*, *"I am hungry in Münster"* — and SafeEarth turns
that sentence into a structured spatial query, finds the nearest hospitals,
shelters and food points from open map data, and explains hazard and terrain
screening with sources, dates and honest unknowns.

> Screening information only, not a safety guarantee. Always follow local
> authorities and official warnings.

## Why this project

Earth and help data are open, but non-experts cannot easily use them in an
emergency. SafeEarth tests one research question:

> Can a natural-language agent correctly turn a simple human need into a
> structured spatial query, find the nearest help, and explain hazard and
> terrain risk with sources and uncertainty?

It builds on the same idea as my final-year project TeamWave, which converted
informal software requirements into structured functional and non-functional
requirements. SafeEarth converts an informal human need into a structured
spatial query.

## Features

- **Five screens:** Home, Find help, Emergency guides, HSE safety, About —
  animated transitions, large touch targets, plain language throughout.
- **Simple-language need intake:** keyword intent extraction (labelled as
  such, not a trained language model), with the structured query shown to the
  user so a wrong extraction is visible and correctable.
- **Location permission flow:** tap *Use my location* and the browser asks
  permission, showing your marker and accuracy. Denied or unavailable
  location gives a clear message and place-name search still works. A place
  named in the sentence always wins over browser location.
- **Nearest help, real choices:** hospitals, shelters, schools and food
  points from OpenStreetMap via Overpass, aiming for at least four options
  (search expands 8 km → 16 km → 25 km). If OpenStreetMap holds fewer, every
  place found is shown and the shortfall is labelled. Places are never
  invented. A labelled Nominatim fallback is used if Overpass is unavailable.
- **Professional map settlement:** numbered pins match numbered result cards.
  Clicking a card or pin frames you and the place, draws a guide line, and
  shows distance and direction in plain words.
- **Start travel:** full-screen route view with road distance and estimated
  time by **walking, bike/motorcycle and car/vehicle** from OSRM open road
  data. Routing failure falls back to a clearly labelled estimate.
- **Hazard and terrain screening:** current temperature, rain and snowfall
  plus point elevation from Open-Meteo, with observation date. Slope, flood
  depth, road closures and shelter capacity are not measured and are labelled
  unknown.
- **Cited safety guidance:** a transparent TF-IDF retriever over a curated
  guidance knowledge base returns chunks with document, section, source and
  retrieval score. General guidance only, never live hazard data.
- **Offline emergency guides and HSE checklists:** blast aftermath, bleeding,
  road accidents, animal bites, flood and heat steps, plus Health, Safety and
  Environment checklists for labourers, schools, colleges, universities,
  homes and project teams. These screens are bundled with the app.
- **Agent transparency log:** every step, source, empty result and failure is
  shown in the answer.
- **Safety guardrails:** civilian help only. No attack prediction, no police
  or military alert, no medical diagnosis, no guaranteed safe route, no
  account and no location tracking.

## Architecture

Three clear layers, plus a static browser-demo mode:

```mermaid
flowchart LR
    U[User sentence<br/>+ optional browser location] --> F[frontend/<br/>Next.js + React + TypeScript + Leaflet]
    F -->|backend mode:<br/>POST /api/search, /api/route| B[backend/<br/>Python standard library API]
    B --> A[agentic/<br/>intent, guardrails, explain,<br/>orchestrator, RAG]
    A --> S[backend/services/<br/>Nominatim, Overpass,<br/>Open-Meteo, OSRM]
    F -->|static demo mode:<br/>no backend configured| S
    S --> O[OpenStreetMap / Nominatim / Overpass<br/>Open-Meteo / OSRM]
```

| Folder | Layer | What lives there |
|---|---|---|
| `frontend/` | UI | Next.js, React, TypeScript, Leaflet map, PWA manifest. Five screens, location flow, result cards, Start travel view. |
| `backend/` | API + external data | Python 3.10+ standard library only. HTTP routes and one service module per open-data source. |
| `agentic/` | Agent brain | Intent extraction, guardrails, risk explanation, orchestration with transparency log, and `rag/` (curated guidance, chunker, TF-IDF retriever). |
| `safeearth.py` | CLI core | Original prototype: keyword intent, geocoding, nearby help with cache, weather/elevation, 20-sentence intent test. Reused by backend services. |
| `data/` | Metadata | Data sources with licences and limits; evaluation test areas. |
| `tests/` | Proof | Offline unit tests: intent, RAG, API, cache, fallback, routing. |
| `docs/` | Documentation | Architecture, runbook, evaluation plan and honest results. |

Full folder map and data flow: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Quick start

Requirements: Python 3.10+ (backend/CLI, no pip installs) and Node.js 20+
(frontend).

### Option A — static demo mode (no backend, no domain needed)

With `NEXT_PUBLIC_API_BASE` unset, the frontend runs entirely in the
visitor's browser: intent, guardrails and cited guidance are bundled, and
search/routing call the public Nominatim, Overpass, Open-Meteo and OSRM
services directly.

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:3000>, tap *Use my location* or an example button,
click a result, then *Start travel*.

Build the plain static site (hostable by any static file host, GitHub Pages
included) with:

```bash
cd frontend
npm run build:static   # writes frontend/out/
```

### Option B — backend mode (three layers)

Terminal 1, from the project root:

```bash
python3 -m backend.app
curl http://127.0.0.1:8000/health
```

Terminal 2:

```bash
cd frontend
cp ../.env.example .env.local   # then set NEXT_PUBLIC_API_BASE=http://127.0.0.1:8000
npm install
npm run dev
```

Windows notes: backend from the project root is `py -m backend.app`. If
PowerShell blocks `npm.ps1`, use `npm.cmd install` and `npm.cmd run dev` in
the frontend folder — same npm, called through its command file.

### CLI

```bash
python3 safeearth.py --test
python3 safeearth.py "I am sick in Rawalpindi, nearest hospital"
python3 safeearth.py "Flood in Lisbon, nearest shelter"
python3 safeearth.py "I am hungry in Münster, nearest food"
```

### API (backend mode)

| Endpoint | Body | Returns |
|---|---|---|
| `GET /health` | — | Service status |
| `POST /api/intent` | `{"text": "I am sick in Rawalpindi"}` | Structured query + guardrails |
| `POST /api/search` | `{"text": "...", "lat": 33.5973, "lon": 73.0479, "accuracy_m": 25}` (lat/lon optional) | Full answer: query, centre, nearest help, conditions, risk explanation, cited guidance, sources, transparency log |
| `POST /api/route` | `{"from_lat": ..., "from_lon": ..., "to_lat": ..., "to_lon": ...}` | Walking / bike / car routes, labelled estimate fallback |
| `GET /api/guidance?q=flood` | — | Cited guidance chunks |

## Tests

Offline, no network needed:

```bash
python3 -m unittest discover -s tests -v
python3 safeearth.py --test
cd frontend && npm run typecheck && npm run build && npm run build:static
```

## Evaluation and honest results

Method: 20 intent sentences; three test areas (Rawalpindi, Lisbon, Münster);
place correctness, nearest distance checked manually, source/date presence,
answer time and failure cases. Failures stay published.

Recorded so far: CLI intent test **20/20**; Python suite **29 tests** passing
offline; frontend typecheck and production build passing; live searches
returning labelled results with sources, including cases where Overpass timed
out and the labelled Nominatim fallback carried the answer. Known shortfall:
Overpass timeouts can make first live searches slow.

Full method, results table and remaining checks:
[`docs/EVALUATION.md`](docs/EVALUATION.md).

## Data sources and attribution

| Source | Use | Licence / attribution |
|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors via [Nominatim](https://nominatim.openstreetmap.org) | Place name → coordinates; fallback nearby search | ODbL, attribution required |
| OpenStreetMap contributors via [Overpass API](https://overpass-api.de) | Nearby hospitals, shelters, social facilities, schools, food points | ODbL, attribution required |
| [Open-Meteo](https://open-meteo.com) | Current temperature, rain, snowfall, point elevation | Free open data, attribution required |
| [OSRM](https://routing.openstreetmap.de) on OpenStreetMap data (FOSSGIS public routers) | Walking / bike / car routes and estimated times | OpenStreetMap data ODbL; public-router fair use |
| Curated guidance in `agentic/rag/knowledge/` | General safety guidance, summarised in our own words from named public guidance | Source named in every file |

Every answer carries source names and dates. Unknown opening hours, phone,
capacity and official shelter status are labelled unknown. Missing
OpenStreetMap data does not mean help does not exist. Full list with limits:
[`data/sources.json`](data/sources.json). Please respect the Nominatim and
Overpass fair-use policies if you run this at volume.

## Limitations

- Keyword intent, not a trained language model yet — and labelled as such.
- No slope, flood depth/extent, road closure, shelter capacity or live
  official alert data yet.
- Elevation is a point value, not a terrain model.
- Travel times are estimates without live traffic.
- Screening information only, never a safety guarantee.

## Roadmap

Copernicus Sentinel flood and damage assessment for humanitarian response,
official early-warning feeds, slope and landslide layers from verified
sources, voice input including Urdu, offline maps, and a mobile app reusing
the same backend API. Each new layer must arrive with source, date, licence
and limits before it appears on screen.

## Excluded by design

Safest area from nuclear, air or military attack, school attack alerts,
attack prediction, medical or depression diagnosis, and guaranteed safe
routes. Guardrails refuse these plainly and still offer civilian help.

## License

Code is released under the [MIT License](LICENSE), © Roshan Ali Khattak.
Map, weather and routing data remain under their own licences above —
attribution to OpenStreetMap contributors and Open-Meteo must be kept.

---

Made by Roshan.

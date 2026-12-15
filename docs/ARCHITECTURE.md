# SafeEarth GeoAgent architecture

Owner: Roshan Ali Khattak.
Purpose: civilian disaster-resilience prototype, web app first, mobile app later on the same API.

Research question: Can a natural language AI agent correctly turn a simple human need into a structured spatial query, find the nearest help, and explain hazard and terrain risk with sources and uncertainty?

This builds on TeamWave, which converted informal natural language requirements into structured FR and NFR. SafeEarth converts an informal human need into a structured spatial query.

## Three top-level layers

The project is divided into three clear layers, plus supporting folders:

1. `frontend/` is the JS and TypeScript web app. In backend mode it calls the Python API; in static demo mode (no `NEXT_PUBLIC_API_BASE`) it calls the public open-data services directly from the browser.
2. `backend/` is the Python API: routes plus external open-data services. It calls the agentic layer.
3. `agentic/` is the AI agent brain: intent extraction, structured query, guardrails, risk explanation, transparency log, and RAG under `agentic/rag/`.

Supporting folders: `data/` for source and test-area metadata, `tests/` for offline proof, `docs/` for architecture, runbook and evaluation, `scripts/` for run and test shortcuts. `safeearth.py` at the root is the original CLI prototype core, reused by backend services so CLI and web never drift apart.

## Folder map, which code goes where and why

```text
safeearth-geoagent/
  safeearth.py            Original CLI prototype core. Keyword intent, Nominatim geocoding,
                          Overpass nearby help with 24 hour cache and smaller-radius retry,
                          Open-Meteo weather and elevation, 20 sentence intent test.
  frontend/               Layer 1, UI. Next.js and React, mobile friendly.
    app/                  page.tsx: slate top bar with backend status, intro and research
                          question, workspace grid of search panel, sticky map and result
                          cards, then hazard, structured query, guidance and log panels.
                          layout.tsx and globals.css: warm stone, slate and amber design
                          system, deliberately not green/white or dark blue/white.
    components/           SearchBox.tsx: Use my location permission flow, simple-language
                          input, one-click need buttons that search around the user when
                          location is shared and by named place otherwise.
                          MapView.tsx: Leaflet map that frames centre, user and results,
                          numbered pins synced with cards, click-to-guide line, popup.
                          ResultPanels.tsx: selectable result cards, selected-place detail
                          with Start travel, hazard card, RAG guidance, collapsible log.
                          TravelView.tsx: full-screen Start travel view, mode selector for
                          walking, bike/motorcycle and car, route polyline and times.
    lib/                  api.ts: mode switch, backend API or static demo.
                          staticDemo.ts: browser-only intent, guardrails, guidance,
                          nearby help, weather/elevation and OSRM routing.
                          geo.ts: distance, bearing, plain-words direction, directions links.
                          types.ts: TypeScript shapes of API answers.
    public/               PWA manifest and icon, installable without an app store.
  backend/                Layer 2, API and external data. Python standard library only.
    app.py                HTTP routes only: GET /health, POST /api/intent,
                          POST /api/search with optional validated browser-location
                          lat/lon, POST /api/route, GET /api/guidance. Calls the
                          agentic layer for search and the routing service for travel.
                          Thin on purpose, a later FastAPI move replaces this one file.
    config.py             Host, port, CORS origins, optional LLM hook, off by default.
    services/             External open-data access, one file per source.
                          geocoding.py: Nominatim place search.
                          nearby.py: Overpass nearby help aiming for at least four
                          options, radius expanding 8 to 16 to 25 km, 24 hour cache,
                          retry, widening Nominatim fallback, ok, empty or unavailable.
                          routing.py: OSRM foot/bike/car routes via FOSSGIS public
                          routers, no API key, parallel fetch, labelled estimate fallback.
                          weather.py: Open-Meteo weather and elevation with dates.
                          geo.py: haversine distance and directions links.
  agentic/                Layer 3, AI agent brain.
    intent.py             Simple language to structured spatial query.
    guardrails.py         Civilian-only rules and plain refusals.
    explain.py            Plain-language risk explanation, measured values only,
                          unknowns listed, no single safety score.
    orchestrator.py       Plans tool calls in order, calls backend services,
                          builds the transparency log, assembles the answer.
    rag/                  Retrieval augmented guidance, inside the agentic layer.
      knowledge/*.md      Curated general safety guidance, one topic per file,
                          source metadata at the top. Never live hazard data.
      chunker.py          Splits guidance files into cited section chunks.
      retriever.py        TF-IDF cosine ranking in plain Python, scores returned
                          with every chunk. No API key, no hidden model.
  data/                   sources.json: every data source, licence and limits.
                          test_areas.json: evaluation places and checks.
  tests/                  Offline tests: intent, RAG, API, cache, fallback.
  docs/                   ARCHITECTURE.md, RUNBOOK.md, EVALUATION.md.
  scripts/                run_backend.sh, run_frontend.sh, test_all.sh.
  cache/                  Runtime 24 hour nearby-help cache. Not in git.
```

Rule of thumb for new code: screen and styling in `frontend/`, API routes and outside data in `backend/`, decisions, intent, guardrails, explanation and guidance retrieval in `agentic/`, general guidance text in `agentic/rag/knowledge/`, source metadata in `data/`, proof in `tests/` and `docs/EVALUATION.md`.

## Data flow: frontend -> backend -> agentic/RAG -> external APIs

```text
User sentence, for example "I am sick, nearest hospital" with location shared,
or "I am sick in Rawalpindi, nearest hospital" with a named place
  -> frontend SearchBox, optional browser geolocation with permission
  -> POST /api/search            frontend/lib/api.ts, backend/app.py, lat/lon validated
  -> guardrails check            agentic/guardrails.py
  -> intent to structured query  agentic/intent.py
  -> RAG guidance retrieval      agentic/rag/retriever.py over agentic/rag/knowledge/*.md
  -> centre: browser location if no place named, else Nominatim geocoding
  -> nearby help                 backend/services/nearby.py -> Overpass, radius expanding
                                 until four options, cache, retry, Nominatim fallback
  -> weather and elevation       backend/services/weather.py -> Open-Meteo
  -> risk explanation            agentic/explain.py, measured values only
  -> answer JSON with structured query, centre, at least four nearest options when
     mapped, conditions, risk reasons and unknowns, cited guidance, sources, log
  -> frontend map frames centre, user and results; card and pin selection sync
  -> Start travel: POST /api/route -> OSRM foot/bike/car, route polyline and times,
     labelled straight-line estimate fallback, external directions as backup
```

Every answer carries sources with fetch dates, and weather also carries the observation time. Unknown fields are labelled unknown. An empty help result and an unavailable help search are different states, and neither is presented as proof that help does not exist.

## RAG design and honesty

The RAG layer retrieves general safety guidance, for example flood, heat, snow, shelter and medical help basics, summarised in our own words from named public guidance. Each chunk returns its document, section, source name, source URL and retrieval score, plus a disclaimer that it is not live hazard data. Live values, place, distance, weather, elevation, only ever come from `backend/services/`.

No LLM is required and none is claimed. `backend/config.py` documents an optional hook, `SAFEEARTH_LLM_API_KEY`, off unless provided at deploy time. If it is ever switched on, an LLM may only rephrase cited guidance chunks. It must never invent a hospital, a shelter, a hazard level or a source.

Intent extraction is keyword based and labelled as such in the API and UI. It is not a trained language model yet. The structured query is shown to the user, so a wrong extraction is visible and correctable.

## Mobile app later, same API

The web app is first because anyone can open a link with no install and no store approval. The backend API is the contract: `POST /api/search` takes one sentence plus optional validated browser coordinates and returns the full answer, and `POST /api/route` returns walking, bike and car routes. A React Native mobile app later reuses the same endpoints, the same backend services and the same agentic layer including RAG, and adds offline maps, notifications and saved location in the mobile shell only. No backend or agentic rewrite is needed for conversion.

## Excluded by design

Attack prediction, safest area from nuclear, air or military attack, police or military alerts, medical or depression diagnosis, guaranteed safe routes, free-study finder and restaurant or mood features. Guardrails refuse the excluded topics plainly and still offer civilian help. See `agentic/guardrails.py`.

## Later mega project path

Copernicus Sentinel flood extent and damage assessment for humanitarian response, official early-warning feeds, slope and landslide layers from verified sources, voice input including Urdu, offline mode, displacement service mapping with humanitarian partners. Each new layer must arrive with source, date, licence and limits in `data/sources.json` before it appears on screen.

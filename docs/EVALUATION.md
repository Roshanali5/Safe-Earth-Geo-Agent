# Evaluation plan and honest results

Research question: Can a natural language AI agent correctly turn a simple human need into a structured spatial query, find the nearest help, and explain hazard and terrain risk with sources and uncertainty?

## Method

- Intent: 20 simple sentences covering hungry, sick, flood, heat, snow and shelter. Measure need extraction correct or wrong. Failures stay in the table.
- Test areas: Rawalpindi in Pakistan, Lisbon in Portugal, Münster in Germany, defined in `data/test_areas.json`. Measure place correct, nearest help distance checked manually on the map, source and date present, answer time, failure cases.
- RAG: fixed queries for flood, heat and snow must retrieve the matching guidance topic first, with citation and disclaimer.
- API: offline smoke tests for health, intent, guidance, missing place and refused excluded topic.
- Guardrails: excluded requests, attack prediction, safest area from attacks, police alert, diagnosis, must be refused with a civilian-help offer.

## Results recorded so far

| Check | Result | Date |
|---|---|---|
| CLI intent test, 20 sentences | 20 of 20 passed. Keyword intent only, not map accuracy. | 12 and 13 Dec 2026 |
| Python test suite, intent, RAG, API, cache, fallback, routing | 29 tests passed, offline, including Overpass HTTP-200 error-body handling. | 15 Dec 2026 |
| Frontend typecheck, production build and static export | Passed, Next.js 15.5.29, route `/` static. Static demo mode added so the site runs without a backend or domain. | 15 Dec 2026 |
| Live search, sick in Rawalpindi | Place geocoded, weather 9.3 C, elevation 512 m, observed 2026-12-13T03:45, source Open-Meteo. Overpass timed out, labelled Nominatim fallback returned 10 hospitals, nearest 1.13 km, opening hours unknown. Total answer time about 27 seconds, mostly Overpass timeout retries. | 13 Dec 2026 |
| Live search, earlier prototype test | Rawalpindi place, weather and elevation worked with sources shown. OpenStreetMap help search timed out and hospitals were labelled unavailable, not empty. That failure led to the cache, smaller-radius retry and Nominatim fallback. | 12 Dec 2026 |

## Still to do

- Manual map checking for the 3 test areas: 5 results each, record correct, wrong and missing. Do not publish a percentage until this is done.
- Answer-time table for the 3 test areas, including cache and fallback cases.
- Screenshots of web app: search, map, nearest list, hazard card, guidance citations, transparency log.
- Short demo video, 60 to 90 seconds, and screenshots for the README.
- Failure log kept public in this file. Known limits: keyword intent, no slope, no flood depth, no road closure, no shelter capacity, no live official alerts, elevation is a point value.

## What counts as success

Not a perfect app. A small, working, honest system: real open data, visible structured query, cited guidance, sources and dates on every answer, unknowns labelled, failures published, and a clear research path into data engineering, geoinformatics and Earth Observation.

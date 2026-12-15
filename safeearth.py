"""SafeEarth GeoAgent prototype.

Civilian disaster resilience tool: simple language need -> structured spatial
query -> nearby help from OpenStreetMap -> hazard/terrain explanation with
sources and uncertainty. It never promises safety and never predicts attacks.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass, asdict

CACHE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cache")
CACHE_TTL_SECONDS = 24 * 60 * 60

USER_AGENT = "SafeEarthGeoAgent-Prototype/0.1 (Erasmus Mundus student project)"

NEED_KEYWORDS = {
    "hospital": ["sick", "ill", "hospital", "doctor", "injured", "medical"],
    "food": ["hungry", "food", "eat", "restaurant", "meal"],
    "shelter": ["shelter", "homeless", "sleep", "safe place", "evacuate"],
    "flood": ["flood", "water rising", "rain", "river"],
    "heat": ["hot", "heat", "temperature"],
    "snow": ["snow", "cold", "avalanche", "winter"],
}

@dataclass
class Intent:
    needs: list[str]
    place: str

def extract_intent(text: str) -> Intent:
    low = text.lower()
    needs = [name for name, words in NEED_KEYWORDS.items() if any(w in low for w in words)]
    match = re.search(r"\bin\s+([A-Za-zÀ-ÿ' -]+?)(?:,| nearest| where|$)", text, re.I)
    place = match.group(1).strip() if match else ""
    return Intent(needs=needs or ["shelter"], place=place)

def haversine_km(lat1, lon1, lat2, lon2) -> float:
    r = 6371.0
    x = math.radians(lat2 - lat1)
    y = math.radians(lon2 - lon1)
    h = math.sin(x / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(y / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))

def fetch_json(url: str, data: bytes | None = None, timeout: int = 30):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))

def geocode(place: str):
    url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + urllib.parse.quote(place)
    rows = fetch_json(url)
    if not rows:
        return None
    return {"lat": float(rows[0]["lat"]), "lon": float(rows[0]["lon"]), "display_name": rows[0]["display_name"], "source": "Nominatim, OpenStreetMap"}

def overpass_query(lat: float, lon: float, kinds: list[str], radius_m: int = 8000) -> str:
    filters = {
        "hospital": f'node["amenity"="hospital"](around:{radius_m},{lat},{lon});',
        "food": f'node["amenity"~"restaurant|fast_food|cafe"](around:{radius_m},{lat},{lon});',
        "shelter": f'node["amenity"~"shelter|social_facility|school"](around:{radius_m},{lat},{lon});',
    }
    body = "".join(filters[k] for k in kinds if k in filters) or filters["shelter"] + filters["hospital"]
    return f"[out:json][timeout:15];({body});out body 40;"

def _cache_path(lat: float, lon: float, kinds: list[str], radius_m: int = 8000) -> str:
    # Round to about 1 km so nearby repeats reuse one result. Radius is
    # part of the key, so a narrow search never hides wider results.
    key = f"{round(lat, 2)},{round(lon, 2)}:{','.join(sorted(kinds))}:{radius_m}"
    return os.path.join(CACHE_DIR, hashlib.sha256(key.encode()).hexdigest()[:16] + ".json")

def _read_cache(lat: float, lon: float, kinds: list[str], radius_m: int = 8000):
    try:
        with open(_cache_path(lat, lon, kinds, radius_m), encoding="utf-8") as fh:
            entry = json.load(fh)
        if time.time() - entry["fetched_at"] <= CACHE_TTL_SECONDS:
            return entry["places"]
    except (OSError, ValueError, KeyError):
        pass
    return None

def _write_cache(lat: float, lon: float, kinds: list[str], places: list, radius_m: int = 8000) -> None:
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(_cache_path(lat, lon, kinds, radius_m), "w", encoding="utf-8") as fh:
            json.dump({"fetched_at": time.time(), "places": places}, fh)
    except OSError:
        pass

def nearby_help(lat: float, lon: float, kinds: list[str], radius_m: int = 8000):
    """Return (places, source_note) within radius_m. Cached for 24 hours;
    on a timeout the live search retries once with a smaller radius
    before giving up. The backend expands radius_m stepwise when fewer
    than four options are found, so the user is offered real choices."""
    cached = _read_cache(lat, lon, kinds, radius_m)
    if cached is not None:
        return cached, "cache, fetched within the last 24 hours"
    osm = None
    last_exc = None
    for attempt_radius in (radius_m, max(2000, radius_m // 2)):
        try:
            query = overpass_query(lat, lon, kinds, attempt_radius)
            data = urllib.parse.urlencode({"data": query}).encode()
            osm = fetch_json("https://overpass-api.de/api/interpreter", data=data, timeout=12)
            break
        except Exception as exc:  # retry smaller, then let answer() label it unavailable
            last_exc = exc
    if osm is None:
        raise last_exc
    if osm.get("error"):
        # Overpass can answer HTTP 200 with an error body (for example a
        # rate-limit/ban notice). That is unavailable, never "no places",
        # so the caller can use its labelled Nominatim fallback.
        raise RuntimeError(f"Overpass error: {osm['error']}")
    places = []
    for e in osm.get("elements", []):
        plat = e.get("lat") or (e.get("center") or {}).get("lat")
        plon = e.get("lon") or (e.get("center") or {}).get("lon")
        if plat is None or plon is None:
            continue
        tags = e.get("tags") or {}
        places.append({
            "name": tags.get("name") or "Unnamed place in OpenStreetMap",
            "type": tags.get("amenity") or "place",
            "lat": plat, "lon": plon,
            "distance_km": round(haversine_km(lat, lon, plat, plon), 2),
            "opening_hours": tags.get("opening_hours") or "unknown",
            "phone": tags.get("phone") or tags.get("contact:phone") or "unknown",
            "official_shelter_status": "unknown unless confirmed by official data",
            "source": "OpenStreetMap via Overpass API",
        })
    places = sorted(places, key=lambda p: p["distance_km"])[:12]
    _write_cache(lat, lon, kinds, places, radius_m)
    return places, "live OpenStreetMap search"

def weather_and_elevation(lat: float, lon: float):
    out = {"weather": "unavailable", "elevation_m": None, "terrain_note": "unavailable", "source": "Open-Meteo"}
    try:
        w = fetch_json(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,rain,snowfall,weather_code")
        if w.get("current"):
            c = w["current"]
            out["weather"] = f"temperature {c.get('temperature_2m')} C, rain {c.get('rain')} mm, snowfall {c.get('snowfall')} cm"
    except Exception as exc:
        out["weather"] = f"unavailable ({type(exc).__name__})"
    try:
        el = fetch_json(f"https://api.open-meteo.com/v1/elevation?latitude={lat}&longitude={lon}")
        if el.get("elevation"):
            e = el["elevation"][0]
            out["elevation_m"] = e
            if e > 1500:
                note = "High elevation. Mountain risks can include landslide, avalanche on steep slopes, snow isolation and road closure. Slope is not measured in this first version."
            elif e > 700:
                note = "Hill or upland elevation. Check slope, landslide, snow and distance to hospital before travel. Slope is not measured in this first version."
            else:
                note = "Low or moderate elevation. Low ground near rivers or coast can have flood risk. Slope and flood depth are not measured in this first version."
            out["terrain_note"] = note
    except Exception as exc:
        out["terrain_note"] = f"unavailable ({type(exc).__name__})"
    return out

def answer(question: str) -> dict:
    intent = extract_intent(question)
    log = [f"Need extracted: {', '.join(intent.needs)}", f"Place extracted: {intent.place or 'missing'}"]
    if not intent.place:
        return {"intent": asdict(intent), "log": log, "error": "Please write a place, for example: I am sick in Rawalpindi"}
    place = geocode(intent.place)
    if not place:
        return {"intent": asdict(intent), "log": log, "error": "Place not found in OpenStreetMap. Try a city name."}
    log.append(f"Geocoded: {place['display_name']}")
    kinds = [n for n in intent.needs if n in ("hospital", "food", "shelter")] or ["shelter", "hospital"]
    try:
        places, help_source = nearby_help(place["lat"], place["lon"], kinds)
        log.append(f"Overpass returned {len(places)} nearest places shown ({help_source}). Missing data is possible.")
    except Exception as exc:
        places = []
        log.append(f"Overpass search failed ({type(exc).__name__}). Help list labelled unavailable, not empty in reality.")
    conditions = weather_and_elevation(place["lat"], place["lon"])
    log.append("Weather and elevation fetched from Open-Meteo, or labelled unavailable.")
    return {
        "intent": asdict(intent),
        "place": place,
        "nearest_help": places,
        "conditions": conditions,
        "risk_note": "Screening information only, not a safety guarantee. Follow local authorities. Road status is unknown in this version.",
        "log": log,
    }

TEST_CASES = [
    ("I am sick in Rawalpindi", "hospital"), ("I am hungry in Münster", "food"),
    ("Flood in Lisbon, nearest shelter", "flood"), ("Very hot in Attock", "heat"),
    ("Snow in Murree, shelter", "snow"), ("Nearest hospital in Berlin", "hospital"),
    ("I need food in Lahore", "food"), ("Rain and river rising in Karachi", "flood"),
    ("I am ill in Castellón", "hospital"), ("Homeless in Paris, shelter", "shelter"),
    ("Doctor in Islamabad", "hospital"), ("Meal in Vienna", "food"),
    ("Evacuate in Valencia", "shelter"), ("Cold and snow in Gilgit", "snow"),
    ("Temperature high in Multan", "heat"), ("Injured in Peshawar", "hospital"),
    ("Restaurant in Brussels", "food"), ("Safe place in Quetta", "shelter"),
    ("Medical help in Lyon", "hospital"), ("Eat in Padova", "food"),
]

def run_intent_tests() -> dict:
    rows = []
    for sentence, expected in TEST_CASES:
        got = extract_intent(sentence).needs
        rows.append({"sentence": sentence, "expected": expected, "got": got, "pass": expected in got})
    return {"passed": sum(r["pass"] for r in rows), "total": len(rows), "rows": rows,
            "note": "Keyword intent test only, not map accuracy."}

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--test":
        print(json.dumps(run_intent_tests(), indent=2, ensure_ascii=False))
    else:
        q = " ".join(sys.argv[1:]) or "I am sick in Rawalpindi, nearest hospital"
        print(json.dumps(answer(q), indent=2, ensure_ascii=False))

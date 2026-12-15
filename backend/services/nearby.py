"""Nearby help finder, OpenStreetMap via Overpass, Nominatim fallback.

Choice matters in an emergency: one hospital or one food place is not
enough to decide. The search therefore aims for at least four nearest
options. It starts at 8 km and expands stepwise to 16 km, then 25 km,
until four options are found or the widest radius is reached. Results
are merged, deduped and sorted by straight-line distance. If
OpenStreetMap genuinely holds fewer than four, every place found is
shown and the shortfall is labelled plainly. Places are never invented.

Primary path reuses the proven CLI core: 24 hour local cache on about a
1 km grid per radius, and one smaller-radius retry after a timeout. If
Overpass is unavailable, a Nominatim search inside a widening bounding
box is used as a clearly labelled fallback, still OpenStreetMap data.
Status is explicit: ok, empty (search worked, nothing returned, missing
data is possible), or unavailable (every search failed, never presented
as proof that help is absent).
"""
import os
import sys
import urllib.parse
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from safeearth import fetch_json, haversine_km  # noqa: E402
from safeearth import nearby_help as _nearby_help  # noqa: E402

from backend.services.geo import directions_url  # noqa: E402

NOMINATIM_TERMS = {
    "hospital": ["hospital"],
    "food": ["restaurant"],
    "shelter": ["shelter", "social facility"],
}

MIN_RESULTS = 4
SEARCH_RADII_M = (8000, 16000, 25000)
MAX_RESULTS = 12
# Bounding-box half-widths for the fallback, roughly 9, 18 and 28 km.
FALLBACK_BOXES = ((0.08, 0.09), (0.16, 0.18), (0.25, 0.28))


def _dedupe_sorted(places: list[dict]) -> list[dict]:
    unique: dict[tuple, dict] = {}
    for place in places:
        key = (place["name"], round(place["lat"], 5), round(place["lon"], 5))
        if key not in unique:
            unique[key] = place
    return sorted(unique.values(), key=lambda place: place["distance_km"])


def _nominatim_fallback(lat: float, lon: float, kinds: list[str]) -> tuple[list[dict], float]:
    """Search OpenStreetMap by name inside a widening box around the place.

    Widens until at least MIN_RESULTS places are found or the largest
    box is reached. Results are deduped, distance sorted, and every
    unknown field stays unknown.
    """
    places: dict[tuple, dict] = {}
    last_exc: Exception | None = None
    searched = False
    radius_km = FALLBACK_BOXES[0][0] * 111
    for delta_lat, delta_lon in FALLBACK_BOXES:
        radius_km = round(delta_lat * 111)
        viewbox = (
            f"{lon - delta_lon},{lat + delta_lat},"
            f"{lon + delta_lon},{lat - delta_lat}"
        )
        for kind in kinds:
            for term in NOMINATIM_TERMS.get(kind, [kind]):
                params = {
                    "format": "json",
                    "limit": "15",
                    "q": term,
                    "viewbox": viewbox,
                    "bounded": "1",
                }
                url = (
                    "https://nominatim.openstreetmap.org/search?"
                    + urllib.parse.urlencode(params)
                )
                try:
                    rows = fetch_json(url, timeout=20)
                except Exception as exc:  # try the next term, then give up
                    last_exc = exc
                    continue
                searched = True
                for row in rows or []:
                    try:
                        plat, plon = float(row["lat"]), float(row["lon"])
                    except (KeyError, TypeError, ValueError):
                        continue
                    name = (
                        row.get("display_name")
                        or "Unnamed place in OpenStreetMap"
                    ).split(",")[0]
                    key = (name, round(plat, 5), round(plon, 5))
                    if key in places:
                        continue
                    places[key] = {
                        "name": name,
                        "type": row.get("type") or kind,
                        "lat": plat,
                        "lon": plon,
                        "distance_km": round(
                            haversine_km(lat, lon, plat, plon), 2
                        ),
                        "opening_hours": "unknown",
                        "phone": "unknown",
                        "capacity": "unknown",
                        "official_shelter_status": (
                            "unknown unless confirmed by official data"
                        ),
                        "source": (
                            "OpenStreetMap via Nominatim search fallback, "
                            "Overpass unavailable"
                        ),
                    }
        if len(places) >= MIN_RESULTS:
            break
    if not searched and last_exc is not None:
        raise last_exc
    return _dedupe_sorted(list(places.values()))[:MAX_RESULTS], radius_km


def find_nearby_help(lat: float, lon: float, kinds: list[str]) -> dict:
    fetched_at = datetime.now(timezone.utc).isoformat()
    fallback_note = ""
    expansion_note = ""
    source = "OpenStreetMap contributors, ODbL, via Overpass API"
    places: list[dict] = []
    radius_used_km = SEARCH_RADII_M[0] / 1000
    overpass_exc: Exception | None = None

    for radius_m in SEARCH_RADII_M:
        radius_used_km = radius_m / 1000
        try:
            found, source_note = _nearby_help(
                lat, lon, kinds, radius_m=radius_m
            )
        except Exception as exc:
            overpass_exc = exc
            break
        source = (
            "OpenStreetMap contributors, ODbL, via Overpass API, "
            f"{source_note}"
        )
        places = _dedupe_sorted(places + found)
        if len(places) >= MIN_RESULTS:
            break
        if radius_m != SEARCH_RADII_M[-1]:
            expansion_note = (
                f" Fewer than {MIN_RESULTS} options within "
                f"{radius_m // 1000} km, so the search radius was expanded."
            )

    if not places and overpass_exc is not None:
        try:
            places, radius_used_km = _nominatim_fallback(lat, lon, kinds)
            source = "OpenStreetMap contributors, ODbL, via Nominatim search fallback"
            fallback_note = (
                f" Overpass was unavailable ({type(overpass_exc).__name__}), "
                "so Nominatim search was used instead."
            )
        except Exception as fallback_exc:
            return {
                "status": "unavailable",
                "places": [],
                "message": (
                    "Nearby help search is unavailable right now "
                    f"(Overpass {type(overpass_exc).__name__}, "
                    f"fallback {type(fallback_exc).__name__}). "
                    "This does not mean help does not exist. Please try again, "
                    "and follow local authorities."
                ),
                "source": "OpenStreetMap via Overpass API and Nominatim",
                "fetched_at": fetched_at,
                "result_count": 0,
                "min_target": MIN_RESULTS,
                "search_radius_km": radius_used_km,
                "fewer_than_minimum": True,
            }
    elif overpass_exc is not None and places:
        fallback_note = (
            f" A wider search was unavailable ({type(overpass_exc).__name__}), "
            "so the options already found are shown."
        )

    places = places[:MAX_RESULTS]
    for place in places:
        place.setdefault("capacity", "unknown")
        place["directions_url"] = directions_url(place["lat"], place["lon"], lat, lon)
        place["route_status"] = "unknown, follow local authorities"

    fewer = len(places) < MIN_RESULTS
    fewer_note = ""
    if fewer and places:
        fewer_note = (
            f" Only {len(places)} option{'s' if len(places) != 1 else ''} "
            f"found in OpenStreetMap within {radius_used_km:g} km, fewer "
            f"than the {MIN_RESULTS} we aim to show. Map data can be "
            "incomplete, so other help may exist and is simply not mapped."
        )

    if not places:
        return {
            "status": "empty",
            "places": [],
            "message": (
                "The search worked but returned no places, even after "
                f"expanding to {radius_used_km:g} km. OpenStreetMap data "
                "can be incomplete, so this is not proof that help does "
                "not exist nearby." + expansion_note + fallback_note
            ),
            "source": source,
            "fetched_at": fetched_at,
            "result_count": 0,
            "min_target": MIN_RESULTS,
            "search_radius_km": radius_used_km,
            "fewer_than_minimum": True,
        }
    return {
        "status": "ok",
        "places": places,
        "message": (
            f"{len(places)} nearest options, sorted by straight-line "
            f"distance, searched within {radius_used_km:g} km. Opening "
            "hours, phone and capacity are unknown unless shown."
            + expansion_note
            + fewer_note
            + fallback_note
        ),
        "source": source,
        "fetched_at": fetched_at,
        "result_count": len(places),
        "min_target": MIN_RESULTS,
        "search_radius_km": radius_used_km,
        "fewer_than_minimum": fewer,
    }

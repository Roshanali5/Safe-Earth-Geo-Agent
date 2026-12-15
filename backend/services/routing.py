"""Travel routing for the Start travel view, OSRM without an API key.

Profiles come from the FOSSGIS public OSRM routers built on
OpenStreetMap data: routed-foot, routed-bike and routed-car. Each mode
is fetched in parallel with a short timeout. If a router fails, that
mode falls back to a clearly labelled estimate: straight-line distance
with a road factor, divided by a plain assumed speed. Estimates never
pretend to be live traffic, and road status stays unknown. Follow
local authorities before travelling.
"""
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from safeearth import haversine_km  # noqa: E402

PROFILES = {
    "foot": {
        "label": "Walking",
        "router": "routed-foot",
        "fallback_speed_kmh": 5.0,
    },
    "bike": {
        "label": "Bike / motorcycle",
        "router": "routed-bike",
        "fallback_speed_kmh": 15.0,
    },
    "car": {
        "label": "Car / vehicle",
        "router": "routed-car",
        "fallback_speed_kmh": 32.0,
    },
}

# Straight lines understate road distance. The fallback multiplies by
# this factor and says so, instead of presenting a false precision.
ROAD_FACTOR = 1.25
TIMEOUT_SECONDS = 8
MAX_GEOMETRY_POINTS = 500
USER_AGENT = "SafeEarthGeoAgent-Prototype/0.1 (Erasmus Mundus student project)"


def _fetch_route_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _thin_geometry(points: list[list[float]]) -> list[list[float]]:
    if len(points) <= MAX_GEOMETRY_POINTS:
        return points
    stride = (len(points) + MAX_GEOMETRY_POINTS - 1) // MAX_GEOMETRY_POINTS
    thinned = points[::stride]
    if thinned[-1] != points[-1]:
        thinned.append(points[-1])
    return thinned


def _fallback_route(profile: str, origin: dict, destination: dict,
                    reason: str) -> dict:
    straight_km = haversine_km(
        origin["lat"], origin["lon"], destination["lat"], destination["lon"]
    )
    road_km = straight_km * ROAD_FACTOR
    speed = PROFILES[profile]["fallback_speed_kmh"]
    duration_min = (road_km / speed) * 60 if speed else 0
    return {
        "profile": profile,
        "label": PROFILES[profile]["label"],
        "status": "fallback",
        "distance_km": round(road_km, 2),
        "straight_line_km": round(straight_km, 2),
        "duration_min": round(duration_min),
        "geometry": [
            [origin["lat"], origin["lon"]],
            [destination["lat"], destination["lon"]],
        ],
        "source": "Straight-line estimate, routing service unavailable",
        "message": (
            f"Routing service unavailable ({reason}). This is an estimate: "
            f"straight-line {straight_km:.1f} km, road distance guessed at "
            f"{road_km:.1f} km, time at about {speed:g} km/h. "
            "Real roads, closures and traffic are not included."
        ),
    }


def _route_for_profile(profile: str, origin: dict, destination: dict) -> dict:
    router = PROFILES[profile]["router"]
    coords = (
        f"{origin['lon']},{origin['lat']};"
        f"{destination['lon']},{destination['lat']}"
    )
    url = (
        f"https://routing.openstreetmap.de/{router}/route/v1/driving/"
        f"{coords}?overview=full&geometries=geojson&steps=false"
    )
    try:
        payload = _fetch_route_json(url)
        routes = payload.get("routes") or []
        if payload.get("code") != "Ok" or not routes:
            return _fallback_route(
                profile, origin, destination,
                f"router answered {payload.get('code', 'no route')}",
            )
        route = routes[0]
        geometry = [
            [float(lat), float(lon)]
            for lon, lat in route["geometry"]["coordinates"]
        ]
        return {
            "profile": profile,
            "label": PROFILES[profile]["label"],
            "status": "ok",
            "distance_km": round(float(route["distance"]) / 1000, 2),
            "straight_line_km": round(
                haversine_km(
                    origin["lat"], origin["lon"],
                    destination["lat"], destination["lon"],
                ),
                2,
            ),
            "duration_min": round(float(route["duration"]) / 60),
            "geometry": _thin_geometry(geometry),
            "source": (
                "OSRM routing on OpenStreetMap data, FOSSGIS public router "
                f"({router})"
            ),
            "message": (
                "Route and time calculated by OSRM from OpenStreetMap "
                "roads. Live traffic, closures and road safety are not "
                "included. Follow local authorities."
            ),
        }
    except Exception as exc:
        return _fallback_route(profile, origin, destination, type(exc).__name__)


def get_routes(origin: dict, destination: dict) -> dict:
    """Routes and times for walking, bike/motorcycle and car, in parallel."""
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {
            profile: pool.submit(_route_for_profile, profile, origin, destination)
            for profile in PROFILES
        }
        routes = {profile: future.result() for profile, future in futures.items()}
    statuses = {route["status"] for route in routes.values()}
    status = "ok" if statuses == {"ok"} else (
        "fallback" if statuses == {"fallback"} else "partial"
    )
    return {
        "status": status,
        "routes": routes,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": (
            "Travel times are estimates from open road data, not live "
            "traffic. Road status is unknown in SafeEarth. Follow local "
            "authorities and official warnings before travelling."
        ),
    }

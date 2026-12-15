"""Place name to coordinates, via Nominatim (OpenStreetMap)."""
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from safeearth import geocode as _geocode  # noqa: E402


def geocode_place(place: str) -> dict:
    fetched_at = datetime.now(timezone.utc).isoformat()
    try:
        result = _geocode(place)
    except Exception as exc:
        return {"status": "unavailable", "place": None,
                "error": f"Geocoding service unavailable ({type(exc).__name__}).",
                "source": "Nominatim, OpenStreetMap", "fetched_at": fetched_at}
    if not result:
        return {"status": "not_found", "place": None,
                "error": "Place not found in OpenStreetMap. Try a city name.",
                "source": "Nominatim, OpenStreetMap", "fetched_at": fetched_at}
    return {"status": "ok", "place": result,
            "source": "Nominatim, OpenStreetMap contributors, ODbL",
            "fetched_at": fetched_at}

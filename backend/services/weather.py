"""Current weather and elevation, via Open-Meteo free open data.

Returns structured values plus the observation time from the source and
the fetch time, so every hazard card can show source and date.
"""
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from safeearth import fetch_json  # noqa: E402


def weather_and_elevation(lat: float, lon: float) -> dict:
    fetched_at = datetime.now(timezone.utc).isoformat()
    out = {
        "status": "ok",
        "weather": None,
        "elevation_m": None,
        "source": "Open-Meteo, free open data, attribution required",
        "observed_at": "unknown",
        "fetched_at": fetched_at,
        "limits": "Point values for this location. Slope, flood depth and road status are not measured here.",
    }
    errors = []
    try:
        data = fetch_json(
            "https://api.open-meteo.com/v1/forecast"
            f"?latitude={lat}&longitude={lon}"
            "&current=temperature_2m,rain,snowfall,weather_code"
        )
        current = data.get("current") or {}
        if current:
            out["weather"] = {
                "temperature_c": current.get("temperature_2m"),
                "rain_mm": current.get("rain"),
                "snowfall_cm": current.get("snowfall"),
                "weather_code": current.get("weather_code"),
            }
            out["observed_at"] = current.get("time") or "unknown"
    except Exception as exc:
        errors.append(f"weather unavailable ({type(exc).__name__})")
    try:
        data = fetch_json(f"https://api.open-meteo.com/v1/elevation?latitude={lat}&longitude={lon}")
        values = data.get("elevation") or []
        if values:
            out["elevation_m"] = values[0]
    except Exception as exc:
        errors.append(f"elevation unavailable ({type(exc).__name__})")
    if errors:
        out["status"] = "partial" if (out["weather"] or out["elevation_m"] is not None) else "unavailable"
        out["errors"] = errors
    return out

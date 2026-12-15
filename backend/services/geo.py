"""Geography helpers shared by services."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from safeearth import haversine_km  # noqa: E402,F401  re-exported for services

__all__ = ["haversine_km", "directions_url"]


def directions_url(
    lat: float,
    lon: float,
    origin_lat: float | None = None,
    origin_lon: float | None = None,
) -> str:
    """OpenStreetMap directions link. Route status itself stays unknown.

    When the search centre is known, include it as the origin so the
    external directions page starts from the same point the map guide
    line starts from. The route itself is calculated by OpenStreetMap,
    not by SafeEarth, and road status stays unknown here.
    """
    if origin_lat is not None and origin_lon is not None:
        return (
            "https://www.openstreetmap.org/directions"
            f"?from={origin_lat}%2C{origin_lon}&to={lat}%2C{lon}"
        )
    return f"https://www.openstreetmap.org/directions?to={lat}%2C{lon}"

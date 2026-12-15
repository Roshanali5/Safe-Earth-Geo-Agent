"""SafeEarth GeoAgent HTTP API, Python standard library only.

Run from the project root:
    python3 -m backend.app
Then:
    GET  /health
    POST /api/intent    {"text": "I am sick in Rawalpindi"}
    POST /api/search    {"text": "Flood in Lisbon, nearest shelter"}
    POST /api/search    {"text": "I am sick, nearest hospital",
                         "lat": 33.5973, "lon": 73.0479, "accuracy_m": 25}
    POST /api/route     {"from_lat": 33.5973, "from_lon": 73.0479,
                         "to_lat": 33.60, "to_lon": 73.05}
    GET  /api/guidance?q=flood

The optional lat/lon pair is the browser location the user chose to
share. It is validated here, used as the search centre only when the
sentence names no place, and never logged with its exact values.

Backend layer of three: frontend/ is the UI, backend/ is API routes plus
external data services, agentic/ is intent, guardrails, orchestration and
RAG. The route layer is thin on purpose. Moving to FastAPI later means
replacing this file only. A mobile app later calls these same endpoints,
reusing the backend and agentic layers with no rewrite.
"""
from __future__ import annotations

import json
import math
import os
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend import config  # noqa: E402
from agentic.guardrails import check_request  # noqa: E402
from agentic.intent import extract_structured_query  # noqa: E402
from agentic.orchestrator import run_agent  # noqa: E402
from agentic.rag import retrieve_guidance  # noqa: E402
from backend.services.routing import get_routes  # noqa: E402


def parse_centre(payload: dict) -> tuple[dict | None, str | None]:
    """Validate the optional browser-location centre in a search payload.

    Returns (centre, error). Both lat and lon must be present together,
    must be real numbers (not booleans, not strings), finite, and in
    range. accuracy_m is optional and must be a sane non-negative number.
    """
    has_lat = payload.get("lat") is not None
    has_lon = payload.get("lon") is not None
    if not has_lat and not has_lon:
        if payload.get("accuracy_m") is not None:
            return None, "accuracy_m needs lat and lon with it."
        return None, None
    if has_lat != has_lon:
        return None, "Please send lat and lon together, or neither."
    lat, lon = payload["lat"], payload["lon"]
    if isinstance(lat, bool) or isinstance(lon, bool):
        return None, "lat and lon must be numbers."
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return None, "lat and lon must be numbers."
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None, "lat and lon must be finite numbers."
    if not -90.0 <= lat <= 90.0:
        return None, "lat must be between -90 and 90."
    if not -180.0 <= lon <= 180.0:
        return None, "lon must be between -180 and 180."
    centre: dict = {"lat": lat, "lon": lon}
    accuracy = payload.get("accuracy_m")
    if accuracy is not None:
        if isinstance(accuracy, bool):
            return None, "accuracy_m must be a number."
        try:
            accuracy = float(accuracy)
        except (TypeError, ValueError):
            return None, "accuracy_m must be a number."
        if not math.isfinite(accuracy) or not 0 <= accuracy <= 100_000:
            return None, "accuracy_m must be between 0 and 100000."
        centre["accuracy_m"] = accuracy
    return centre, None


def parse_route_points(payload: dict) -> tuple[dict | None, dict | None, str | None]:
    """Validate from/to coordinates for POST /api/route."""
    points = {}
    for prefix in ("from", "to"):
        lat, lon = payload.get(f"{prefix}_lat"), payload.get(f"{prefix}_lon")
        if lat is None or lon is None:
            return None, None, f"Please send {prefix}_lat and {prefix}_lon."
        if isinstance(lat, bool) or isinstance(lon, bool):
            return None, None, f"{prefix}_lat and {prefix}_lon must be numbers."
        try:
            lat, lon = float(lat), float(lon)
        except (TypeError, ValueError):
            return None, None, f"{prefix}_lat and {prefix}_lon must be numbers."
        if not (math.isfinite(lat) and math.isfinite(lon)):
            return None, None, f"{prefix} coordinates must be finite numbers."
        if not -90.0 <= lat <= 90.0 or not -180.0 <= lon <= 180.0:
            return None, None, f"{prefix} coordinates are out of range."
        points[prefix] = {"lat": lat, "lon": lon}
    return points["from"], points["to"], None


class Handler(BaseHTTPRequestHandler):
    server_version = "SafeEarthGeoAgent/0.1"

    def log_message(self, format, *args):  # keep test and demo output clean
        pass

    def _send_json(self, payload: dict, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        origin = self.headers.get("Origin", "")
        if origin in config.CORS_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return {}

    def do_OPTIONS(self):  # noqa: N802, http.server naming
        self._send_json({"status": "ok"})

    def do_GET(self):  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json({
                "status": "ok",
                "service": "safeearth-geoagent-backend",
                "version": config.VERSION,
                "llm_enabled": config.LLM_ENABLED,
                "time": datetime.now(timezone.utc).isoformat(),
            })
        elif parsed.path == "/api/guidance":
            query = (parse_qs(parsed.query).get("q") or [""])[0]
            self._send_json({
                "query": query,
                "guidance": retrieve_guidance(query, top_k=3),
                "note": "General guidance, not live hazard data.",
            })
        elif parsed.path == "/":
            self._send_json({
                "service": "SafeEarth GeoAgent API",
                "endpoints": ["GET /health", "POST /api/intent",
                              "POST /api/search", "POST /api/route",
                              "GET /api/guidance?q=flood"],
            })
        else:
            self._send_json({"status": "not_found", "message": "Unknown endpoint."}, status=404)

    def do_POST(self):  # noqa: N802
        parsed = urlparse(self.path)
        payload = self._read_json()
        text = str(payload.get("text") or "").strip()
        if parsed.path not in ("/api/intent", "/api/search", "/api/route"):
            self._send_json({"status": "not_found", "message": "Unknown endpoint."}, status=404)
            return
        if parsed.path == "/api/route":
            origin, destination, error = parse_route_points(payload)
            if error:
                self._send_json(
                    {"status": "bad_request", "message": error}, status=400
                )
                return
            self._send_json(get_routes(origin, destination))
            return
        if not text:
            self._send_json(
                {"status": "bad_request",
                 "message": "Please send JSON with a text field, for example: I am sick in Rawalpindi."},
                status=400,
            )
            return
        if parsed.path == "/api/intent":
            guardrails = check_request(text)
            self._send_json({
                "status": "ok" if guardrails["allowed"] else "refused",
                "structured_query": extract_structured_query(text).to_dict(),
                "guardrails": guardrails,
            })
        else:
            centre, error = parse_centre(payload)
            if error:
                self._send_json(
                    {"status": "bad_request", "message": error}, status=400
                )
                return
            self._send_json(run_agent(text, centre=centre))


def main() -> None:
    server = ThreadingHTTPServer((config.HOST, config.PORT), Handler)
    print(f"SafeEarth GeoAgent backend on http://{config.HOST}:{config.PORT}")
    print("Endpoints: GET /health, POST /api/intent, POST /api/search, POST /api/route, GET /api/guidance?q=flood")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    main()

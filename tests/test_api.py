"""API smoke tests. Starts the real backend on a free local port.

Offline paths only: health, intent, guidance, missing place, refused
topic, and browser-location centre handling with the external services
mocked. Live external search is tested manually, see docs/RUNBOOK.md,
so the test suite never depends on Nominatim, Overpass or Open-Meteo.
"""
import json
import os
import sys
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from backend.app import Handler  # noqa: E402


class ApiSmokeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def get(self, path):
        with urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def post(self, path, payload):
        request = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            return exc.code, json.loads(exc.read().decode("utf-8"))

    def test_health(self):
        status, body = self.get("/health")
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")
        self.assertFalse(body["llm_enabled"])

    def test_intent_endpoint(self):
        status, body = self.post("/api/intent", {"text": "I am sick in Rawalpindi"})
        self.assertEqual(status, 200)
        self.assertIn("hospital", body["structured_query"]["needs"])
        self.assertEqual(body["structured_query"]["place"], "Rawalpindi")

    def test_guidance_endpoint(self):
        status, body = self.get("/api/guidance?q=flood")
        self.assertEqual(status, 200)
        self.assertTrue(body["guidance"])
        self.assertEqual(body["guidance"][0]["topic"], "flood")

    def test_search_without_place_asks_for_place(self):
        status, body = self.post("/api/search", {"text": "I am sick"})
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "needs_place")
        self.assertTrue(body["log"])

    def test_search_refuses_excluded_topic(self):
        status, body = self.post("/api/search", {"text": "Predict attack in Berlin"})
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "refused")

    def test_search_rejects_invalid_centre(self):
        for payload in (
            {"text": "I am sick", "lat": 91, "lon": 73.0},
            {"text": "I am sick", "lat": 33.6},
            {"text": "I am sick", "lat": "north", "lon": 73.0},
            {"text": "I am sick", "lat": True, "lon": 73.0},
            {"text": "I am sick", "lat": 33.6, "lon": 73.0, "accuracy_m": -5},
        ):
            status, body = self.post("/api/search", payload)
            self.assertEqual(status, 400, payload)
            self.assertEqual(body["status"], "bad_request")

    def test_search_with_browser_centre_needs_no_place_name(self):
        help_result = {
            "status": "ok",
            "places": [{
                "name": "Test Hospital", "type": "hospital",
                "lat": 33.60, "lon": 73.05, "distance_km": 0.4,
                "opening_hours": "unknown", "phone": "unknown",
                "capacity": "unknown",
                "official_shelter_status": "unknown unless confirmed by official data",
                "source": "OpenStreetMap via Overpass API",
                "directions_url": "https://www.openstreetmap.org/directions",
                "route_status": "unknown, follow local authorities",
            }],
            "message": "Nearest places sorted by straight-line distance.",
            "source": "OpenStreetMap contributors, ODbL, via Overpass API",
            "fetched_at": "2026-12-13T00:00:00+00:00",
        }
        conditions = {
            "status": "ok",
            "weather": {"temperature_c": 14.0, "rain_mm": 0.0,
                        "snowfall_cm": 0.0, "weather_code": 0},
            "elevation_m": 512,
            "source": "Open-Meteo",
            "observed_at": "2026-12-13T00:00:00+00:00",
            "fetched_at": "2026-12-13T00:00:00+00:00",
            "limits": "Point values only.",
            "errors": [],
        }
        with mock.patch("agentic.orchestrator.find_nearby_help",
                        return_value=help_result) as nearby, \
                mock.patch("agentic.orchestrator.weather_and_elevation",
                           return_value=conditions), \
                mock.patch("agentic.orchestrator.geocode_place") as geocode:
            status, body = self.post("/api/search", {
                "text": "I am sick, nearest hospital",
                "lat": 33.5973, "lon": 73.0479, "accuracy_m": 25,
            })
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["place"]["display_name"], "Your current location")
        self.assertEqual(body["place"]["accuracy_m"], 25.0)
        self.assertEqual(len(body["nearest_help"]), 1)
        geocode.assert_not_called()
        nearby.assert_called_once()
        self.assertEqual(nearby.call_args.args[:2], (33.5973, 73.0479))
        # Exact coordinates never appear in the transparency log.
        self.assertNotIn("33.5973", " ".join(body["log"]))

    def test_route_rejects_invalid_coordinates(self):
        status, body = self.post("/api/route", {
            "from_lat": 133.6, "from_lon": 73.0, "to_lat": 33.6, "to_lon": 73.05,
        })
        self.assertEqual(status, 400)
        self.assertEqual(body["status"], "bad_request")

    def test_route_fallback_is_labelled_estimate(self):
        with mock.patch(
            "backend.services.routing._fetch_route_json",
            side_effect=TimeoutError("slow"),
        ):
            status, body = self.post("/api/route", {
                "from_lat": 33.5973, "from_lon": 73.0479,
                "to_lat": 33.60, "to_lon": 73.05,
            })
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "fallback")
        for profile in ("foot", "bike", "car"):
            route = body["routes"][profile]
            self.assertEqual(route["status"], "fallback")
            self.assertIn("estimate", route["message"])
            self.assertEqual(len(route["geometry"]), 2)
            self.assertGreater(route["duration_min"], 0)
        # Walking must be slower than driving in the estimate.
        self.assertGreater(
            body["routes"]["foot"]["duration_min"],
            body["routes"]["car"]["duration_min"],
        )

    def test_route_parses_osrm_answer(self):
        fake = {
            "code": "Ok",
            "routes": [{
                "distance": 2400.0,
                "duration": 1800.0,
                "geometry": {"coordinates": [[73.0479, 33.5973],
                                             [73.05, 33.60]]},
            }],
        }
        with mock.patch(
            "backend.services.routing._fetch_route_json", return_value=fake
        ):
            status, body = self.post("/api/route", {
                "from_lat": 33.5973, "from_lon": 73.0479,
                "to_lat": 33.60, "to_lon": 73.05,
            })
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["routes"]["foot"]["distance_km"], 2.4)
        self.assertEqual(body["routes"]["foot"]["duration_min"], 30)
        self.assertEqual(body["routes"]["foot"]["geometry"][0], [33.5973, 73.0479])
        self.assertIn("OSRM", body["routes"]["car"]["source"])

    def test_search_centre_still_refuses_excluded_topic(self):
        status, body = self.post("/api/search", {
            "text": "Predict attack near me", "lat": 33.6, "lon": 73.0,
        })
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "refused")


if __name__ == "__main__":
    unittest.main()

"""Nearby-help fallback tests. Offline, external calls are faked."""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from backend.services import nearby  # noqa: E402

FAKE_NOMINATIM = [
    {"display_name": "Test Hospital, Main Road, Rawalpindi", "lat": "33.60",
     "lon": "73.05", "type": "hospital"},
    {"display_name": "Far Hospital, Other Road", "lat": "33.70",
     "lon": "73.10", "type": "hospital"},
]


class NearbyFallbackTest(unittest.TestCase):
    def test_overpass_failure_uses_labelled_nominatim_fallback(self):
        with mock.patch.object(nearby, "_nearby_help", side_effect=TimeoutError("slow")), \
                mock.patch.object(nearby, "fetch_json", return_value=FAKE_NOMINATIM):
            result = nearby.find_nearby_help(33.5973, 73.0479, ["hospital"])
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["places"][0]["name"], "Test Hospital")
        self.assertEqual(result["places"][0]["opening_hours"], "unknown")
        self.assertIn("Nominatim", result["source"])
        self.assertIn("Overpass was unavailable", result["message"])

    def test_radius_expands_until_four_options(self):
        def place(name, lat, distance):
            return {"name": name, "type": "hospital", "lat": lat, "lon": 73.05,
                    "distance_km": distance, "opening_hours": "unknown",
                    "phone": "unknown", "source": "OpenStreetMap via Overpass API"}

        radii_seen = []

        def fake_nearby(lat, lon, kinds, radius_m=8000):
            radii_seen.append(radius_m)
            if radius_m == 8000:
                return [place("Only Hospital", 33.60, 0.5)], "live OpenStreetMap search"
            return [place(f"Hospital {i}", 33.60 + i / 100, float(i))
                    for i in range(1, 6)], "live OpenStreetMap search"

        with mock.patch.object(nearby, "_nearby_help", side_effect=fake_nearby):
            result = nearby.find_nearby_help(33.5973, 73.0479, ["hospital"])
        self.assertEqual(radii_seen, [8000, 16000])
        self.assertGreaterEqual(len(result["places"]), 4)
        self.assertEqual(result["search_radius_km"], 16)
        self.assertFalse(result["fewer_than_minimum"])
        distances = [p["distance_km"] for p in result["places"]]
        self.assertEqual(distances, sorted(distances))

    def test_fewer_than_four_is_labelled_not_invented(self):
        def place(name, lat, distance):
            return {"name": name, "type": "hospital", "lat": lat, "lon": 73.05,
                    "distance_km": distance, "opening_hours": "unknown",
                    "phone": "unknown", "source": "OpenStreetMap via Overpass API"}

        two = [place("Hospital A", 33.60, 0.5), place("Hospital B", 33.61, 1.5)]
        with mock.patch.object(
            nearby, "_nearby_help",
            return_value=(two, "live OpenStreetMap search"),
        ):
            result = nearby.find_nearby_help(33.5973, 73.0479, ["hospital"])
        self.assertEqual(len(result["places"]), 2)
        self.assertTrue(result["fewer_than_minimum"])
        self.assertEqual(result["search_radius_km"], 25)
        self.assertIn("fewer than the 4", result["message"])
        self.assertIn("not mapped", result["message"])

    def test_total_failure_is_unavailable_never_fake_empty(self):
        with mock.patch.object(nearby, "_nearby_help", side_effect=TimeoutError("slow")), \
                mock.patch.object(nearby, "fetch_json", side_effect=TimeoutError("slow")):
            result = nearby.find_nearby_help(33.5973, 73.0479, ["hospital"])
        self.assertEqual(result["status"], "unavailable")
        self.assertEqual(result["places"], [])
        self.assertIn("does not mean help does not exist", result["message"])


if __name__ == "__main__":
    unittest.main()

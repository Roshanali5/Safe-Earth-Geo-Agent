"""Offline tests for the nearby-help cache and smaller-radius retry.

Run: python3 -m unittest discover -s tests
No network is used; fetch_json is replaced with a fake.
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import safeearth

FAKE_OSM = {"elements": [
    {"lat": 33.60, "lon": 73.04, "tags": {"name": "Test Hospital", "amenity": "hospital"}},
    {"lat": 33.70, "lon": 73.10, "tags": {"name": "Far Hospital", "amenity": "hospital"}},
]}


class CacheTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old = safeearth.CACHE_DIR
        safeearth.CACHE_DIR = self.tmp.name

    def tearDown(self):
        safeearth.CACHE_DIR = self.old
        self.tmp.cleanup()

    def test_second_call_uses_cache(self):
        with mock.patch.object(safeearth, "fetch_json", return_value=FAKE_OSM) as fetch:
            places, note = safeearth.nearby_help(33.5973, 73.0479, ["hospital"])
            self.assertEqual(note, "live OpenStreetMap search")
            self.assertEqual(places[0]["name"], "Test Hospital")
            places2, note2 = safeearth.nearby_help(33.5973, 73.0479, ["hospital"])
            self.assertIn("cache", note2)
            self.assertEqual(places2, places)
            self.assertEqual(fetch.call_count, 1)

    def test_timeout_retries_smaller_radius(self):
        calls = []

        def flaky(url, data=None, timeout=30):
            calls.append(data.decode())
            if len(calls) == 1:
                raise TimeoutError("slow")
            return FAKE_OSM

        with mock.patch.object(safeearth, "fetch_json", side_effect=flaky):
            places, note = safeearth.nearby_help(33.5973, 73.0479, ["hospital"])
            self.assertEqual(len(places), 2)
            self.assertIn("around%3A8000", calls[0])
            self.assertIn("around%3A4000", calls[1])

    def test_overpass_error_body_is_unavailable_not_empty(self):
        # Overpass can answer HTTP 200 with {"error": "..."} (rate limit
        # or ban). That must raise so callers use the labelled fallback,
        # never report a fake empty result.
        with mock.patch.object(
            safeearth, "fetch_json", return_value={"error": "rate limited"}
        ):
            with self.assertRaises(RuntimeError):
                safeearth.nearby_help(33.5973, 73.0479, ["hospital"])


if __name__ == "__main__":
    unittest.main()

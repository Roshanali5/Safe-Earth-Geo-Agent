"""Intent, structured query and guardrail tests. Offline, no network.

Run: python3 -m unittest discover -s tests
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import safeearth  # noqa: E402
from agentic.guardrails import check_request  # noqa: E402
from agentic.intent import extract_structured_query  # noqa: E402


class CliIntentTest(unittest.TestCase):
    def test_twenty_sentences_still_pass(self):
        result = safeearth.run_intent_tests()
        self.assertEqual(result["total"], 20)
        self.assertEqual(result["passed"], 20)


class StructuredQueryTest(unittest.TestCase):
    def test_hospital_query(self):
        query = extract_structured_query("I am sick in Rawalpindi, nearest hospital")
        self.assertIn("hospital", query.needs)
        self.assertEqual(query.place, "Rawalpindi")
        self.assertEqual(query.search_kinds, ["hospital"])

    def test_flood_query_adds_shelter_and_hospital(self):
        query = extract_structured_query("Flood in Lisbon, nearest shelter")
        self.assertIn("flood", query.needs)
        self.assertIn("shelter", query.search_kinds)

    def test_ngo_and_radius(self):
        query = extract_structured_query("NGO help within 5 km in Berlin")
        self.assertIn("ngo", query.needs)
        self.assertEqual(query.radius_km, 5.0)

    def test_unknown_need_is_labelled(self):
        query = extract_structured_query("Hello in Berlin")
        self.assertTrue(any("No known need word" in note for note in query.notes))


class GuardrailTest(unittest.TestCase):
    def test_civilian_request_allowed(self):
        self.assertTrue(check_request("I am hungry in Münster")["allowed"])

    def test_excluded_requests_refused(self):
        for text in [
            "Predict attack in Berlin",
            "What is the safest area from missile attack",
            "Alert police in Lisbon",
            "Diagnose my illness",
        ]:
            result = check_request(text)
            self.assertFalse(result["allowed"], text)
            self.assertIn("civilian", result["refusal_message"])


if __name__ == "__main__":
    unittest.main()

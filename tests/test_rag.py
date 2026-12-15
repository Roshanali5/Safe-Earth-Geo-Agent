"""RAG retrieval tests. Offline, uses the curated knowledge base only."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from agentic.rag import retrieve_guidance  # noqa: E402
from agentic.rag.chunker import load_chunks  # noqa: E402


class RagTest(unittest.TestCase):
    def test_knowledge_base_loads_with_sources(self):
        chunks = load_chunks()
        self.assertGreaterEqual(len(chunks), 12)
        for chunk in chunks:
            self.assertTrue(chunk.title)
            self.assertNotEqual(chunk.source_name, "unknown")
            self.assertTrue(chunk.source_url.startswith("http"))

    def test_flood_query_retrieves_flood_guidance_first(self):
        results = retrieve_guidance("flood water rising, nearest shelter", top_k=3)
        self.assertTrue(results)
        self.assertEqual(results[0]["topic"], "flood")
        self.assertIn("not live hazard data", results[0]["disclaimer"])
        self.assertGreater(results[0]["score"], 0)

    def test_heat_and_snow_topics(self):
        self.assertEqual(retrieve_guidance("very hot heat wave water", 1)[0]["topic"], "heat")
        self.assertEqual(retrieve_guidance("snow avalanche mountain road", 1)[0]["topic"], "snow")

    def test_empty_query_returns_nothing(self):
        self.assertEqual(retrieve_guidance("", 3), [])


if __name__ == "__main__":
    unittest.main()

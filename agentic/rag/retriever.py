"""Transparent TF-IDF retriever over the curated guidance chunks.

No embeddings service, no API key, no hidden model. The score for every
returned chunk is shown, and the chunk text is quoted with its source.
This is general guidance retrieval, never live hazard data.
"""
from __future__ import annotations

import math
import re
from collections import Counter

from agentic.rag.chunker import Chunk, load_chunks

STOPWORDS = {
    "the", "a", "an", "and", "or", "to", "of", "in", "is", "it", "for",
    "on", "with", "you", "your", "i", "am", "me", "my", "we", "are",
    "be", "if", "at", "by", "from", "this", "that", "what", "where",
}

DISCLAIMER = (
    "General safety guidance retrieved from the curated knowledge base. "
    "This is not live hazard data. Follow local authorities first."
)


def _tokens(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower())
            if t not in STOPWORDS and len(t) > 2]


class GuidanceRetriever:
    def __init__(self, chunks: list[Chunk] | None = None):
        self.chunks = chunks if chunks is not None else load_chunks()
        self._doc_tokens = [_tokens(f"{c.title} {c.topic} {c.section} {c.text}")
                            for c in self.chunks]
        doc_freq: Counter = Counter()
        for tokens in self._doc_tokens:
            doc_freq.update(set(tokens))
        total = max(len(self.chunks), 1)
        self._idf = {term: math.log((total + 1) / (count + 1)) + 1.0
                     for term, count in doc_freq.items()}
        self._doc_vectors = [self._vectorise(tokens) for tokens in self._doc_tokens]

    def _vectorise(self, tokens: list[str]) -> dict[str, float]:
        counts = Counter(tokens)
        vector = {term: (1.0 + math.log(count)) * self._idf.get(term, 1.0)
                  for term, count in counts.items()}
        norm = math.sqrt(sum(v * v for v in vector.values())) or 1.0
        return {term: value / norm for term, value in vector.items()}

    def retrieve(self, query: str, top_k: int = 3) -> list[dict]:
        query_vector = self._vectorise(_tokens(query))
        if not query_vector:
            return []
        scored = []
        for chunk, doc_vector in zip(self.chunks, self._doc_vectors):
            score = sum(weight * doc_vector.get(term, 0.0)
                        for term, weight in query_vector.items())
            if score > 0:
                scored.append((score, chunk))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        results = []
        for score, chunk in scored[:top_k]:
            row = chunk.to_dict()
            row["score"] = round(score, 4)
            row["disclaimer"] = DISCLAIMER
            results.append(row)
        return results


_RETRIEVER: GuidanceRetriever | None = None


def retrieve_guidance(query: str, top_k: int = 3) -> list[dict]:
    global _RETRIEVER
    if _RETRIEVER is None:
        _RETRIEVER = GuidanceRetriever()
    return _RETRIEVER.retrieve(query, top_k=top_k)

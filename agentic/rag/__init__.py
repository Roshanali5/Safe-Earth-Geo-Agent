"""Retrieval augmented generation layer, transparent version.

agentic/rag/knowledge holds curated general safety guidance in Markdown, each file
with source metadata. agentic/rag/chunker.py splits files into cited chunks.
agentic/rag/retriever.py ranks chunks with TF-IDF cosine similarity implemented
in plain Python, so every retrieval can be inspected and tested.

Important honesty rule: RAG here explains general safety guidance only.
It is NOT live hazard data, and retrieved text is shown with its source.
No LLM is required. An optional LLM hook is documented in backend/config.py
and docs/ARCHITECTURE.md, off unless a key is provided at deploy time.
"""
from agentic.rag.retriever import GuidanceRetriever, retrieve_guidance

__all__ = ["GuidanceRetriever", "retrieve_guidance"]

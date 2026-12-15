"""Agentic layer: the AI agent brain of SafeEarth GeoAgent.

One of the three top-level layers, next to frontend/ and backend/.

- intent.py: simple language to structured spatial query.
- guardrails.py: civilian-only rules and plain refusals.
- explain.py: plain-language risk explanation, measured values only.
- orchestrator.py: plans tool calls in order, transparency log, final answer.
- rag/: curated safety guidance knowledge base plus transparent TF-IDF
  retrieval with citations. General guidance only, never live hazard data.

This is the TeamWave bridge. TeamWave converted informal natural language
requirements into structured FR and NFR. SafeEarth converts an informal
human need into a structured spatial query, then calls backend services
for live open data. The frontend never talks to this layer directly, it
calls the backend API, and a mobile app later uses that same API.
"""

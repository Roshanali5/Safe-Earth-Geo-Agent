"""Backend layer: API routes plus external open-data services.

One of the three top-level layers, next to frontend/ and agentic/.
app.py exposes the HTTP API the frontend and a later mobile app call.
services/ talks to Nominatim, Overpass and Open-Meteo. Decisions,
intent, guardrails, explanation and RAG live in the agentic/ layer,
which this layer calls. Python standard library only, so it runs
anywhere with Python 3.10 or newer and no pip installs. The route
layer is thin, so it can move to FastAPI later by replacing app.py.
"""

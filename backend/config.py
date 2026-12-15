"""Runtime configuration, read from environment variables only.

No secrets are needed for the MVP. The optional LLM hook is documented here
and stays off unless a key is provided in the environment at deploy time.
It is never required for an answer, and answers never claim LLM output
when the hook is off.
"""
import os

HOST = os.environ.get("SAFEEARTH_HOST", "127.0.0.1")
PORT = int(os.environ.get("SAFEEARTH_PORT", "8000"))

# Comma separated origins allowed to call the API from a browser.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "SAFEEARTH_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]

# Optional, off by default. If set in a future deployment, an LLM may only
# rephrase the cited RAG guidance. It must never invent places, hazard
# levels or sources. See docs/ARCHITECTURE.md.
LLM_API_KEY = os.environ.get("SAFEEARTH_LLM_API_KEY", "")
LLM_ENABLED = bool(LLM_API_KEY)

VERSION = "0.1.0"

"""Agent orchestration: plan, call tools in order, log every step.

Order: guardrails, intent to structured query, geocoding, nearby help,
weather and elevation, risk explanation, RAG guidance. The transparency
log records each tool call and each empty or failed result honestly.
The agent never invents a place, a hazard level or a source.
"""
from __future__ import annotations

import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from agentic.explain import explain_risk  # noqa: E402
from agentic.guardrails import check_request  # noqa: E402
from agentic.intent import extract_structured_query  # noqa: E402
from backend.services.geocoding import geocode_place  # noqa: E402
from backend.services.nearby import find_nearby_help  # noqa: E402
from backend.services.weather import weather_and_elevation  # noqa: E402
from agentic.rag import retrieve_guidance  # noqa: E402

RESEARCH_QUESTION = (
    "Can a natural language AI agent correctly turn a simple human need into "
    "a structured spatial query, find the nearest help, and explain hazard "
    "and terrain risk with sources and uncertainty?"
)


def _valid_centre(centre: dict | None) -> dict | None:
    """Return a clean centre dict, or None. The API layer validates first.

    This is a second guard so direct callers cannot pass nonsense
    coordinates into the external data services.
    """
    if not centre:
        return None
    try:
        lat = float(centre["lat"])
        lon = float(centre["lon"])
    except (KeyError, TypeError, ValueError):
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    clean: dict = {"lat": lat, "lon": lon}
    accuracy = centre.get("accuracy_m")
    if accuracy is not None:
        try:
            accuracy_value = float(accuracy)
        except (TypeError, ValueError):
            accuracy_value = None
        if accuracy_value is not None and 0 <= accuracy_value <= 100_000:
            clean["accuracy_m"] = accuracy_value
    return clean


def run_agent(text: str, centre: dict | None = None) -> dict:
    """Run one search.

    ``centre`` is the optional browser location the user chose to share
    for this search. It is used as the search centre only when the
    sentence names no place. An explicit place in the sentence always
    wins, so "Flood in Lisbon" never silently searches around the
    user's own position. Coordinates are used for this request and are
    never written to the transparency log.
    """
    centre = _valid_centre(centre)
    generated_at = datetime.now(timezone.utc).isoformat()
    log: list[str] = []

    guardrails = check_request(text)
    log.append("Guardrails checked: civilian help only.")
    if not guardrails["allowed"]:
        log.append(f"Refused excluded topic: {', '.join(guardrails['refused_topics'])}.")
        return {
            "status": "refused",
            "message": guardrails["refusal_message"],
            "guardrails": guardrails,
            "log": log,
            "generated_at": generated_at,
            "research_question": RESEARCH_QUESTION,
        }

    query = extract_structured_query(text)
    log.append(f"Need extracted: {', '.join(query.needs)}.")
    log.append(f"Place extracted: {query.place or 'missing'}.")
    log.append(f"Structured spatial query: kinds {', '.join(query.search_kinds)}, radius {query.radius_km:g} km.")
    for note in query.notes:
        log.append(note)

    guidance = retrieve_guidance(text, top_k=3)
    log.append(f"RAG guidance retrieved: {len(guidance)} cited chunks, general guidance, not live data.")

    if not query.place and not centre:
        return {
            "status": "needs_place",
            "message": (
                "Please add a place, for example: I am sick in Rawalpindi. "
                "Or tap Use my location and search again."
            ),
            "structured_query": query.to_dict(),
            "guidance": guidance,
            "guardrails": guardrails,
            "log": log,
            "generated_at": generated_at,
            "research_question": RESEARCH_QUESTION,
        }

    if not query.place and centre:
        # Browser location path: no geocoding call, the user shared the
        # centre for this search only.
        place = {
            "lat": centre["lat"],
            "lon": centre["lon"],
            "display_name": "Your current location",
            "source": "Browser location, shared by you for this search",
        }
        if "accuracy_m" in centre:
            place["accuracy_m"] = centre["accuracy_m"]
        centre_source = {
            "name": "Browser location, shared by you for this search",
            "fetched_at": generated_at,
        }
        log.append(
            "Search centre: your browser location, shared for this search. "
            "Exact coordinates are not written in this log."
        )
    else:
        if centre:
            log.append(
                "Browser location was available, but the place named in "
                "your sentence is the search centre."
            )
        geo = geocode_place(query.place)
        if geo["status"] != "ok":
            log.append(f"Geocoding status: {geo['status']}.")
            return {
                "status": geo["status"],
                "message": geo["error"],
                "structured_query": query.to_dict(),
                "guidance": guidance,
                "guardrails": guardrails,
                "sources": [{"name": geo["source"], "fetched_at": geo["fetched_at"]}],
                "log": log,
                "generated_at": generated_at,
                "research_question": RESEARCH_QUESTION,
            }
        place = geo["place"]
        centre_source = {"name": geo["source"], "fetched_at": geo["fetched_at"]}
        log.append(f"Geocoded with Nominatim: {place['display_name']}.")

    help_result = find_nearby_help(place["lat"], place["lon"], query.search_kinds)
    log.append(
        f"Nearby help search status: {help_result['status']}, "
        f"{len(help_result['places'])} places shown within "
        f"{help_result.get('search_radius_km', 'unknown')} km, aiming for "
        f"at least {help_result.get('min_target', 4)} options. "
        f"Source: {help_result['source']}."
    )

    conditions = weather_and_elevation(place["lat"], place["lon"])
    log.append(
        f"Weather and elevation status: {conditions['status']}, "
        f"observed at {conditions['observed_at']}, source Open-Meteo."
    )

    risk = explain_risk(query.needs, conditions)
    log.append("Risk explanation built from measured values only, unknowns listed.")

    return {
        "status": "ok",
        "structured_query": query.to_dict(),
        "place": place,
        "nearest_help": help_result["places"],
        "help_status": help_result["status"],
        "help_message": help_result["message"],
        "help_result_count": help_result.get("result_count", len(help_result["places"])),
        "help_min_target": help_result.get("min_target", 4),
        "help_search_radius_km": help_result.get("search_radius_km"),
        "help_fewer_than_minimum": help_result.get("fewer_than_minimum", False),
        "conditions": conditions,
        "risk_explanation": risk,
        "guidance": guidance,
        "guardrails": guardrails,
        "sources": [
            centre_source,
            {"name": help_result["source"], "fetched_at": help_result["fetched_at"]},
            {"name": conditions["source"], "fetched_at": conditions["fetched_at"],
             "observed_at": conditions["observed_at"]},
        ],
        "log": log,
        "generated_at": generated_at,
        "research_question": RESEARCH_QUESTION,
    }

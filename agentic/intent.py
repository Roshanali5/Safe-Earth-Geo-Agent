"""Simple-language need extraction.

Keyword based and fully transparent in this version. It is not a trained
language model, and the UI and README say so. Every extraction is shown to
the user as a structured query, so a wrong extraction is visible, not hidden.
"""
from __future__ import annotations

import os
import re
import sys
from dataclasses import asdict, dataclass, field

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from safeearth import NEED_KEYWORDS, extract_intent as _cli_extract_intent  # noqa: E402

# Extra needs the web version understands, on top of the CLI keyword map.
EXTRA_KEYWORDS = {
    "ngo": ["ngo", "aid organisation", "aid organization", "relief organisation",
            "relief organization", "charity"],
    "rain": ["heavy rain", "raining"],
}

URGENT_WORDS = ["urgent", "emergency", "now", "immediately", "please help", "trapped"]

# Which needs map to a nearby-help search kind in OpenStreetMap.
SEARCH_KIND_BY_NEED = {
    "hospital": "hospital",
    "food": "food",
    "shelter": "shelter",
    "ngo": "shelter",  # social_facility and shelter nodes are the closest OSM tags
}


@dataclass
class StructuredQuery:
    original_text: str
    needs: list[str]
    place: str
    search_kinds: list[str]
    radius_km: float = 8.0
    urgent: bool = False
    method: str = "keyword extraction, not a trained language model"
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


def extract_structured_query(text: str) -> StructuredQuery:
    low = text.lower()
    base = _cli_extract_intent(text)
    needs = list(base.needs)
    notes: list[str] = []

    for name, words in EXTRA_KEYWORDS.items():
        if name not in needs and any(word in low for word in words):
            needs.append(name)

    # The CLI defaults to shelter when nothing matches. Keep that behaviour,
    # but label it, so the user can correct it.
    matched_any = any(
        word in low for words in NEED_KEYWORDS.values() for word in words
    ) or any(word in low for words in EXTRA_KEYWORDS.values() for word in words)
    if not matched_any:
        notes.append("No known need word found, so shelter and hospital are searched by default. Please add a need word such as sick, hungry, flood or shelter.")

    radius_km = 8.0
    radius_match = re.search(r"within\s+(\d+(?:\.\d+)?)\s*km", low)
    if radius_match:
        radius_km = min(max(float(radius_match.group(1)), 1.0), 25.0)
        notes.append(f"Radius taken from your words: {radius_km:g} km.")

    search_kinds = sorted({SEARCH_KIND_BY_NEED[n] for n in needs if n in SEARCH_KIND_BY_NEED})
    if not search_kinds:
        # Hazard-only needs such as flood, heat or snow still show nearby
        # shelter and hospital, because that is the useful civilian answer.
        search_kinds = ["hospital", "shelter"]
        notes.append("Hazard need only, so nearest shelter and hospital are shown as well.")

    return StructuredQuery(
        original_text=text,
        needs=needs,
        place=base.place,
        search_kinds=search_kinds,
        radius_km=radius_km,
        urgent=any(word in low for word in URGENT_WORDS),
        notes=notes,
    )

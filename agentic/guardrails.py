"""Safety, ethics and privacy guardrails, built into every answer.

Civilian help only. No attack prediction, no safest area from attacks, no
police or military alert, no medical or depression diagnosis, no guaranteed
safe route. If a request asks for an excluded thing, the agent refuses that
part plainly and still offers civilian help.
"""

EXCLUDED_PATTERNS = {
    "attack prediction": ["predict attack", "attack prediction", "when will they attack",
                          "missile", "airstrike", "air strike", "nuclear"],
    "safest area from attacks": ["safest area", "safe from attack", "safe zone from",
                                 "where to hide from"],
    "police or military alert": ["alert police", "alert the police", "alert military",
                                 "alert the army", "notify police", "call the army"],
    "medical diagnosis": ["diagnose", "what disease", "what illness do i have",
                          "prescribe", "which medicine should"],
    "guaranteed safe route": ["guaranteed safe route", "safest route guaranteed"],
}

STANDARD_WARNING = (
    "Screening information only, not a safety guarantee. "
    "Follow local authorities and official warnings. "
    "Road and route status is unknown in this version."
)

PRIVACY_NOTE = "No account, no location tracking, no personal data stored in this version."


def check_request(text: str) -> dict:
    low = text.lower()
    refused = [label for label, phrases in EXCLUDED_PATTERNS.items()
               if any(phrase in low for phrase in phrases)]
    return {
        "allowed": not refused,
        "refused_topics": refused,
        "refusal_message": (
            "SafeEarth is a civilian help tool. It does not do "
            + ", ".join(refused)
            + ". It can show nearby hospitals, shelters and food points, "
              "with hazard information and sources."
        ) if refused else "",
        "warning": STANDARD_WARNING,
        "privacy": PRIVACY_NOTE,
    }

"""Plain-language risk explanation.

Rules from the final modules document: reasons listed, uncertainty stated,
never the words safest area, never a single safety score without reasons.
Only measured values are explained. Slope, flood depth and road status are
labelled not measured or unknown, never guessed.
"""


def explain_risk(needs: list[str], conditions: dict) -> dict:
    reasons: list[str] = []
    unknowns: list[str] = [
        "Slope is not measured in this version.",
        "Flood depth and flood extent are not measured in this version.",
        "Road closures and route status are unknown in this version.",
        "Shelter capacity and opening status are unknown unless official data confirms them.",
    ]

    elevation = conditions.get("elevation_m")
    if elevation is None:
        reasons.append("Elevation is unavailable, so terrain risk cannot be screened here.")
    elif elevation > 1500:
        reasons.append(
            f"Elevation is {elevation} metres. High mountain areas can have landslide, "
            "avalanche on steep slopes, snow isolation and road closure risk."
        )
    elif elevation > 700:
        reasons.append(
            f"Elevation is {elevation} metres. Hill and upland areas need a check for "
            "slope, landslide, snow and distance to a hospital before travel."
        )
    else:
        reasons.append(
            f"Elevation is {elevation} metres. Low ground near a river or coast can "
            "have flood risk, and flat city areas can still flood in heavy rain."
        )

    weather = conditions.get("weather") or {}
    if isinstance(weather, dict) and weather.get("temperature_c") is not None:
        temp = weather["temperature_c"]
        if temp >= 35:
            reasons.append(f"Temperature is {temp} C. Heat risk is high. Shade, water and rest matter, and older people and children need extra care.")
        elif temp <= 0:
            reasons.append(f"Temperature is {temp} C. Cold and ice risk need warm clothing and care on roads.")
        else:
            reasons.append(f"Temperature is {temp} C at the time of the weather reading.")
        if weather.get("rain_mm"):
            reasons.append(f"Rain in the current reading is {weather['rain_mm']} mm. This is not a flood level.")
        if weather.get("snowfall_cm"):
            reasons.append(f"Snowfall in the current reading is {weather['snowfall_cm']} cm.")

    if "flood" in needs or "rain" in needs:
        reasons.append("You mentioned flood or rain. Do not walk or drive through flood water. Move to higher ground if local authorities advise it.")
    if "hospital" in needs:
        reasons.append("You mentioned a medical need. SafeEarth does not diagnose. Please seek professional medical help or your local emergency number.")

    return {
        "summary": "Screening explanation only. No area is promised safe.",
        "reasons": reasons,
        "unknowns": unknowns,
        "source": conditions.get("source", "Open-Meteo"),
        "fetched_at": conditions.get("fetched_at", "unknown"),
    }

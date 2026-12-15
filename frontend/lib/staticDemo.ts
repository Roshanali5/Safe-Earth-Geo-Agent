import { haversineKm, osmDirectionsUrl, type LatLon } from "./geo";
import type {
  GuidanceChunk,
  HelpPlace,
  RouteResponse,
  SearchCentre,
  SearchResponse,
  StructuredQuery,
  TravelProfile,
  TravelRoute,
  UserLocation,
} from "./types";

/**
 * Browser-only SafeEarth demo engine.
 *
 * This mirrors the Python backend's transparent keyword intent,
 * guardrails, nearby-help expansion, weather/elevation screening,
 * cited guidance and OSRM travel modes, but calls the public open-data
 * services directly from the visitor's browser. It is used only when
 * NEXT_PUBLIC_API_BASE is not configured. No account is created and no
 * location is stored; a shared browser location is sent only to the
 * public map/weather/routing services needed for that search.
 */

const RESEARCH_QUESTION =
  "Can a natural language AI agent correctly turn a simple human need into a structured spatial query, find the nearest help, and explain hazard and terrain risk with sources and uncertainty?";

const NEED_KEYWORDS: Record<string, string[]> = {
  hospital: ["sick", "ill", "hospital", "doctor", "injured", "medical"],
  food: ["hungry", "food", "eat", "restaurant", "meal"],
  shelter: ["shelter", "homeless", "sleep", "safe place", "evacuate"],
  flood: ["flood", "water rising", "rain", "river"],
  heat: ["hot", "heat", "temperature"],
  snow: ["snow", "cold", "avalanche", "winter"],
  ngo: [
    "ngo",
    "aid organisation",
    "aid organization",
    "relief organisation",
    "relief organization",
    "charity",
  ],
  rain: ["heavy rain", "raining"],
};

const SEARCH_KIND_BY_NEED: Record<string, string> = {
  hospital: "hospital",
  food: "food",
  shelter: "shelter",
  ngo: "shelter",
};

const URGENT_WORDS = [
  "urgent",
  "emergency",
  "now",
  "immediately",
  "please help",
  "trapped",
];

const EXCLUDED_PATTERNS: Record<string, string[]> = {
  "attack prediction": [
    "predict attack",
    "attack prediction",
    "when will they attack",
    "missile",
    "airstrike",
    "air strike",
    "nuclear",
  ],
  "safest area from attacks": [
    "safest area",
    "safe from attack",
    "safe zone from",
    "where to hide from",
  ],
  "police or military alert": [
    "alert police",
    "alert the police",
    "alert military",
    "alert the army",
    "notify police",
    "call the army",
  ],
  "medical diagnosis": [
    "diagnose",
    "what disease",
    "what illness do i have",
    "prescribe",
    "which medicine should",
  ],
  "guaranteed safe route": ["guaranteed safe route", "safest route guaranteed"],
};

const STANDARD_WARNING =
  "Screening information only, not a safety guarantee. Follow local authorities and official warnings. Road and route status is unknown in this version.";
const PRIVACY_NOTE =
  "No account, no location tracking, no personal data stored in this version.";

const GUIDANCE_DISCLAIMER =
  "General safety guidance retrieved from the curated knowledge base. This is not live hazard data. Follow local authorities first.";

type GuidanceSeed = Omit<GuidanceChunk, "score" | "disclaimer">;

const GUIDANCE: GuidanceSeed[] = [
  {
    chunk_id: "flood#1",
    title: "Flood safety basics",
    topic: "flood",
    section: "Moving water",
    text: "Never walk, swim or drive through flood water. Moving water can knock a person down and can hide holes, debris and open drains. A road that looks shallow can already be unsafe for a car.",
    source_name: "Ready.gov public preparedness guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not live flood data. Local authority warnings come first.",
  },
  {
    chunk_id: "flood#2",
    title: "Flood safety basics",
    topic: "flood",
    section: "Higher ground",
    text: "If local authorities advise evacuation, move to higher ground early and follow the routes they name. Take documents, medicine, phone charger, water and warm clothing if time allows. Do not return until authorities say the area is open.",
    source_name: "Ready.gov public preparedness guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not live flood data. Local authority warnings come first.",
  },
  {
    chunk_id: "heat#1",
    title: "Extreme heat basics",
    topic: "heat",
    section: "Stay cool and drink water",
    text: "In very hot weather, rest in shade or a cool indoor place, drink water regularly, and wear loose light clothing. Avoid heavy work in the hottest hours where possible.",
    source_name: "Ready.gov and WHO public heat guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not a medical diagnosis and not live weather data.",
  },
  {
    chunk_id: "heat#3",
    title: "Extreme heat basics",
    topic: "heat",
    section: "Warning signs",
    text: "Confusion, fainting, very hot dry skin or vomiting in hot weather can be signs of a medical emergency. Seek professional medical help or call the local emergency number. SafeEarth does not diagnose.",
    source_name: "Ready.gov and WHO public heat guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not a medical diagnosis and not live weather data.",
  },
  {
    chunk_id: "medical-help#1",
    title: "Getting medical help",
    topic: "hospital",
    section: "Emergency first",
    text: "For a life threatening emergency, call the local emergency number first, then go to the nearest hospital if it is safe to travel. A map distance is straight-line distance, real travel can take longer.",
    source_name: "General emergency guidance summarised for this prototype",
    source_url: "https://www.who.int",
    source_note: "General guidance only. SafeEarth does not diagnose or treat.",
  },
  {
    chunk_id: "medical-help#2",
    title: "Getting medical help",
    topic: "hospital",
    section: "Hospital information limits",
    text: "Hospital opening hours, phone numbers, departments and capacity are unknown in this version unless the map data shows them. Missing data in OpenStreetMap does not mean a hospital does not exist.",
    source_name: "General emergency guidance summarised for this prototype",
    source_url: "https://www.who.int",
    source_note: "General guidance only. SafeEarth does not diagnose or treat.",
  },
  {
    chunk_id: "shelter-food#1",
    title: "Finding shelter and food help",
    topic: "shelter",
    section: "Official shelters",
    text: "Official shelters are announced by local authorities and relief organisations during an event. A school, hall or social facility shown from OpenStreetMap is only a possible place, its official shelter status is unknown in this version.",
    source_name: "General humanitarian practice summarised for this prototype",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only. A place on the map is not an official shelter unless official data confirms it.",
  },
  {
    chunk_id: "shelter-food#2",
    title: "Finding shelter and food help",
    topic: "shelter",
    section: "Food and water points",
    text: "Food banks, community kitchens and relief distribution points change during an emergency. Opening hours and stock are unknown unless the source data shows them. Confirm with the organisation or local authority before travelling far.",
    source_name: "General humanitarian practice summarised for this prototype",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only. A place on the map is not an official shelter unless official data confirms it.",
  },
  {
    chunk_id: "snow-cold#1",
    title: "Snow and cold basics",
    topic: "snow",
    section: "Travel in snow",
    text: "Avoid travel in heavy snow where possible. If travel is necessary, tell someone the route and expected time, carry warm clothing, water, food and a phone charger, and follow official road information. Route status in SafeEarth is unknown unless official data is connected.",
    source_name: "Ready.gov public winter weather guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not live snow, avalanche or road data.",
  },
  {
    chunk_id: "snow-cold#2",
    title: "Snow and cold basics",
    topic: "snow",
    section: "Mountain snow risk",
    text: "Steep snow slopes can avalanche, and mountain roads can close with little warning. Local avalanche and weather services are the authority for slope risk. Elevation alone does not prove a slope is safe or unsafe.",
    source_name: "Ready.gov public winter weather guidance, summarised in our own words",
    source_url: "https://www.ready.gov",
    source_note: "General guidance only, not live snow, avalanche or road data.",
  },
  {
    chunk_id: "terrain#3",
    title: "Reading terrain risk honestly",
    topic: "terrain",
    section: "No single safety score",
    text: "Terrain screening lists reasons and unknowns instead of one safety score. A moderate elevation place near a main road and a hospital is often lower risk for many natural hazards, and it is still never guaranteed safe.",
    source_name: "General geography screening practice summarised for this prototype",
    source_url: "https://www.ready.gov",
    source_note: "Screening explanation only. Elevation is measured, slope and flood depth are not measured in this version.",
  },
];

const MIN_RESULTS = 4;
const MAX_RESULTS = 12;
const SEARCH_RADII_M = [8000, 16000, 25000] as const;
const FALLBACK_BOXES = [
  [0.08, 0.09],
  [0.16, 0.18],
  [0.25, 0.28],
] as const;
const NOMINATIM_TERMS: Record<string, string[]> = {
  hospital: ["hospital"],
  food: ["restaurant"],
  shelter: ["shelter", "social facility"],
};

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "Error";
}

async function fetchJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function checkStaticGuardrails(text: string) {
  const low = text.toLowerCase();
  const refused = Object.entries(EXCLUDED_PATTERNS)
    .filter(([, phrases]) => phrases.some((phrase) => low.includes(phrase)))
    .map(([label]) => label);
  return {
    allowed: refused.length === 0,
    refused_topics: refused,
    refusal_message: refused.length
      ? `SafeEarth is a civilian help tool. It does not do ${refused.join(", ")}. It can show nearby hospitals, shelters and food points, with hazard information and sources.`
      : "",
    warning: STANDARD_WARNING,
    privacy: PRIVACY_NOTE,
  };
}

export function extractStaticStructuredQuery(text: string): StructuredQuery {
  const low = text.toLowerCase();
  const needs = Object.entries(NEED_KEYWORDS)
    .filter(([, words]) => words.some((word) => low.includes(word)))
    .map(([name]) => name);
  const matchedAny = needs.length > 0;
  if (!matchedAny) needs.push("shelter");

  const placeMatch = text.match(/\bin\s+([A-Za-zÀ-ÿ' -]+?)(?:,| nearest| where|$)/i);
  const place = placeMatch?.[1]?.trim() ?? "";
  const notes: string[] = [];
  if (!matchedAny) {
    notes.push(
      "No known need word found, so shelter and hospital are searched by default. Please add a need word such as sick, hungry, flood or shelter.",
    );
  }

  let radiusKm = 8;
  const radiusMatch = low.match(/within\s+(\d+(?:\.\d+)?)\s*km/);
  if (radiusMatch) {
    radiusKm = Math.min(Math.max(Number(radiusMatch[1]), 1), 25);
    notes.push(`Radius taken from your words: ${radiusKm} km.`);
  }

  let searchKinds = [
    ...new Set(
      needs
        .map((need) => SEARCH_KIND_BY_NEED[need])
        .filter((kind): kind is string => Boolean(kind)),
    ),
  ].sort();
  if (!searchKinds.length) {
    searchKinds = ["hospital", "shelter"];
    notes.push("Hazard need only, so nearest shelter and hospital are shown as well.");
  }

  return {
    original_text: text,
    needs,
    place,
    search_kinds: searchKinds,
    radius_km: radiusKm,
    urgent: URGENT_WORDS.some((word) => low.includes(word)),
    method: "keyword extraction in your browser, not a trained language model",
    notes,
  };
}

export function retrieveStaticGuidance(
  text: string,
  needs: string[] = [],
  topK = 3,
): GuidanceChunk[] {
  const terms = new Set(
    text
      .toLowerCase()
      .match(/[a-z0-9]+/g)
      ?.filter((term) => term.length > 2) ?? [],
  );
  const topicAliases: Record<string, string[]> = {
    hospital: ["hospital"],
    food: ["shelter"],
    shelter: ["shelter"],
    ngo: ["shelter"],
    flood: ["flood", "terrain"],
    rain: ["flood", "terrain"],
    heat: ["heat"],
    snow: ["snow", "terrain"],
  };
  const wantedTopics = new Set(needs.flatMap((need) => topicAliases[need] ?? []));

  return GUIDANCE.map((chunk) => {
    const haystack = `${chunk.title} ${chunk.topic} ${chunk.section} ${chunk.text}`.toLowerCase();
    let score = wantedTopics.has(chunk.topic) ? 2 : 0;
    for (const term of terms) {
      if (haystack.includes(term)) score += 1;
    }
    return { ...chunk, score, disclaimer: GUIDANCE_DISCLAIMER };
  })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((chunk) => ({ ...chunk, score: Number((chunk.score / 10).toFixed(4)) }));
}

interface NominatimPlace {
  lat: string;
  lon: string;
  display_name: string;
  type?: string;
}

async function geocodePlace(place: string): Promise<SearchCentre | null> {
  const params = new URLSearchParams({ format: "json", limit: "1", q: place });
  const rows = await fetchJson<NominatimPlace[]>(
    `https://nominatim.openstreetmap.org/search?${params.toString()}`,
    { headers: { Accept: "application/json" } },
  );
  if (!rows.length) return null;
  return {
    lat: Number(rows[0].lat),
    lon: Number(rows[0].lon),
    display_name: rows[0].display_name,
    source: "Nominatim, OpenStreetMap contributors, ODbL",
  };
}

function overpassQuery(centre: LatLon, kinds: string[], radiusM: number): string {
  const filters: Record<string, string> = {
    hospital: `nwr["amenity"="hospital"](around:${radiusM},${centre.lat},${centre.lon});`,
    food: `nwr["amenity"~"restaurant|fast_food|cafe"](around:${radiusM},${centre.lat},${centre.lon});`,
    shelter: `nwr["amenity"~"shelter|social_facility|school"](around:${radiusM},${centre.lat},${centre.lon});`,
  };
  const body =
    kinds.map((kind) => filters[kind]).filter(Boolean).join("") ||
    `${filters.shelter}${filters.hospital}`;
  return `[out:json][timeout:15];(${body});out center 60;`;
}

interface OverpassElement {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function toHelpPlace(
  centre: LatLon,
  input: {
    name: string;
    type: string;
    lat: number;
    lon: number;
    opening_hours?: string;
    phone?: string;
    source: string;
  },
): HelpPlace {
  return {
    name: input.name,
    type: input.type,
    lat: input.lat,
    lon: input.lon,
    distance_km: Number(haversineKm(centre, input).toFixed(2)),
    opening_hours: input.opening_hours || "unknown",
    phone: input.phone || "unknown",
    capacity: "unknown",
    official_shelter_status: "unknown unless confirmed by official data",
    source: input.source,
    directions_url: osmDirectionsUrl(centre, input),
    route_status: "unknown, follow local authorities",
  };
}

function dedupeSorted(places: HelpPlace[]): HelpPlace[] {
  const unique = new Map<string, HelpPlace>();
  for (const place of places) {
    const key = `${place.name}|${place.lat.toFixed(5)}|${place.lon.toFixed(5)}`;
    if (!unique.has(key)) unique.set(key, place);
  }
  return [...unique.values()].sort((a, b) => a.distance_km - b.distance_km);
}

async function overpassNearby(
  centre: LatLon,
  kinds: string[],
  radiusM: number,
): Promise<HelpPlace[]> {
  const body = new URLSearchParams({
    data: overpassQuery(centre, kinds, radiusM),
  });
  const payload = await fetchJson<{ elements?: OverpassElement[]; error?: string }>(
    "https://overpass-api.de/api/interpreter",
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body,
    },
    20000,
  );
  if (payload.error) {
    // Overpass can answer HTTP 200 with an error body (for example a
    // rate-limit/ban notice). That is unavailable, never "no places".
    throw new Error(`Overpass error: ${payload.error}`);
  }
  const places: HelpPlace[] = [];
  for (const element of payload.elements ?? []) {
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    if (lat === undefined || lon === undefined) continue;
    const tags = element.tags ?? {};
    places.push(
      toHelpPlace(centre, {
        name: tags.name || "Unnamed place in OpenStreetMap",
        type: tags.amenity || "place",
        lat,
        lon,
        opening_hours: tags.opening_hours,
        phone: tags.phone || tags["contact:phone"],
        source: "OpenStreetMap contributors, ODbL, via Overpass API",
      }),
    );
  }
  return dedupeSorted(places).slice(0, MAX_RESULTS);
}

async function nominatimFallback(
  centre: LatLon,
  kinds: string[],
): Promise<{ places: HelpPlace[]; radiusKm: number }> {
  const places = new Map<string, HelpPlace>();
  let searched = false;
  let lastError: unknown = null;
  let radiusKm = Math.round(FALLBACK_BOXES[0][0] * 111);

  for (const [deltaLat, deltaLon] of FALLBACK_BOXES) {
    radiusKm = Math.round(deltaLat * 111);
    const viewbox = `${centre.lon - deltaLon},${centre.lat + deltaLat},${centre.lon + deltaLon},${centre.lat - deltaLat}`;
    for (const kind of kinds) {
      for (const term of NOMINATIM_TERMS[kind] ?? [kind]) {
        const params = new URLSearchParams({
          format: "json",
          limit: "15",
          q: term,
          viewbox,
          bounded: "1",
        });
        try {
          const rows = await fetchJson<NominatimPlace[]>(
            `https://nominatim.openstreetmap.org/search?${params.toString()}`,
            { headers: { Accept: "application/json" } },
          );
          searched = true;
          for (const row of rows) {
            const lat = Number(row.lat);
            const lon = Number(row.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const name =
              row.display_name?.split(",")[0] || "Unnamed place in OpenStreetMap";
            const place = toHelpPlace(centre, {
              name,
              type: row.type || kind,
              lat,
              lon,
              source:
                "OpenStreetMap via Nominatim search fallback, Overpass unavailable",
            });
            places.set(`${name}|${lat.toFixed(5)}|${lon.toFixed(5)}`, place);
          }
        } catch (error) {
          lastError = error;
        }
      }
    }
    if (places.size >= MIN_RESULTS) break;
  }

  if (!searched && lastError) throw lastError;
  return {
    places: dedupeSorted([...places.values()]).slice(0, MAX_RESULTS),
    radiusKm,
  };
}

interface HelpResult {
  status: "ok" | "empty" | "unavailable";
  places: HelpPlace[];
  message: string;
  source: string;
  fetched_at: string;
  result_count: number;
  min_target: number;
  search_radius_km: number;
  fewer_than_minimum: boolean;
}

async function findNearbyHelp(
  centre: LatLon,
  kinds: string[],
): Promise<HelpResult> {
  const fetchedAt = new Date().toISOString();
  let places: HelpPlace[] = [];
  let source = "OpenStreetMap contributors, ODbL, via Overpass API";
  let radiusKm = SEARCH_RADII_M[0] / 1000;
  let expansionNote = "";
  let fallbackNote = "";
  let overpassError: unknown = null;

  for (const radiusM of SEARCH_RADII_M) {
    radiusKm = radiusM / 1000;
    try {
      const found = await overpassNearby(centre, kinds, radiusM);
      places = dedupeSorted([...places, ...found]);
    } catch (error) {
      overpassError = error;
      break;
    }
    if (places.length >= MIN_RESULTS) break;
    if (radiusM !== SEARCH_RADII_M[SEARCH_RADII_M.length - 1]) {
      expansionNote = ` Fewer than ${MIN_RESULTS} options within ${radiusM / 1000} km, so the search radius was expanded.`;
    }
  }

  if (!places.length && overpassError) {
    try {
      const fallback = await nominatimFallback(centre, kinds);
      places = fallback.places;
      radiusKm = fallback.radiusKm;
      source = "OpenStreetMap contributors, ODbL, via Nominatim search fallback";
      fallbackNote = ` Overpass was unavailable (${errorName(overpassError)}), so Nominatim search was used instead.`;
    } catch (fallbackError) {
      return {
        status: "unavailable",
        places: [],
        message: `Nearby help search is unavailable right now (Overpass ${errorName(overpassError)}, fallback ${errorName(fallbackError)}). This does not mean help does not exist. Please try again, and follow local authorities.`,
        source: "OpenStreetMap via Overpass API and Nominatim",
        fetched_at: fetchedAt,
        result_count: 0,
        min_target: MIN_RESULTS,
        search_radius_km: radiusKm,
        fewer_than_minimum: true,
      };
    }
  } else if (overpassError && places.length) {
    fallbackNote = ` A wider search was unavailable (${errorName(overpassError)}), so the options already found are shown.`;
  }

  places = places.slice(0, MAX_RESULTS);
  const fewer = places.length < MIN_RESULTS;
  const fewerNote =
    fewer && places.length
      ? ` Only ${places.length} option${places.length === 1 ? "" : "s"} found in OpenStreetMap within ${radiusKm} km, fewer than the ${MIN_RESULTS} we aim to show. Map data can be incomplete, so other help may exist and is simply not mapped.`
      : "";

  if (!places.length) {
    return {
      status: "empty",
      places,
      message:
        `The search worked but returned no places, even after expanding to ${radiusKm} km. OpenStreetMap data can be incomplete, so this is not proof that help does not exist nearby.` +
        expansionNote +
        fallbackNote,
      source,
      fetched_at: fetchedAt,
      result_count: 0,
      min_target: MIN_RESULTS,
      search_radius_km: radiusKm,
      fewer_than_minimum: true,
    };
  }

  return {
    status: "ok",
    places,
    message:
      `${places.length} nearest options, sorted by straight-line distance, searched within ${radiusKm} km. Opening hours, phone and capacity are unknown unless shown.` +
      expansionNote +
      fewerNote +
      fallbackNote,
    source,
    fetched_at: fetchedAt,
    result_count: places.length,
    min_target: MIN_RESULTS,
    search_radius_km: radiusKm,
    fewer_than_minimum: fewer,
  };
}

type Conditions = NonNullable<SearchResponse["conditions"]>;

async function weatherAndElevation(centre: LatLon): Promise<Conditions> {
  const fetchedAt = new Date().toISOString();
  const errors: string[] = [];
  let weather: Conditions["weather"] = null;
  let elevation: number | null = null;
  let observedAt = "unknown";

  const weatherUrl =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${centre.lat}&longitude=${centre.lon}` +
    "&current=temperature_2m,rain,snowfall,weather_code";
  const elevationUrl =
    "https://api.open-meteo.com/v1/elevation" +
    `?latitude=${centre.lat}&longitude=${centre.lon}`;

  const [weatherResult, elevationResult] = await Promise.allSettled([
    fetchJson<{
      current?: {
        temperature_2m?: number;
        rain?: number;
        snowfall?: number;
        weather_code?: number;
        time?: string;
      };
    }>(weatherUrl),
    fetchJson<{ elevation?: number[] }>(elevationUrl),
  ]);

  if (weatherResult.status === "fulfilled") {
    const current = weatherResult.value.current;
    if (current) {
      weather = {
        temperature_c: current.temperature_2m ?? null,
        rain_mm: current.rain ?? null,
        snowfall_cm: current.snowfall ?? null,
        weather_code: current.weather_code ?? null,
      };
      observedAt = current.time || "unknown";
    }
  } else {
    errors.push(`weather unavailable (${errorName(weatherResult.reason)})`);
  }

  if (elevationResult.status === "fulfilled") {
    elevation = elevationResult.value.elevation?.[0] ?? null;
  } else {
    errors.push(`elevation unavailable (${errorName(elevationResult.reason)})`);
  }

  return {
    status: errors.length
      ? weather || elevation !== null
        ? "partial"
        : "unavailable"
      : "ok",
    weather,
    elevation_m: elevation,
    source: "Open-Meteo, free open data, attribution required",
    observed_at: observedAt,
    fetched_at: fetchedAt,
    limits:
      "Point values for this location. Slope, flood depth and road status are not measured here.",
    ...(errors.length ? { errors } : {}),
  };
}

function explainRisk(needs: string[], conditions: Conditions) {
  const reasons: string[] = [];
  const unknowns = [
    "Slope is not measured in this version.",
    "Flood depth and flood extent are not measured in this version.",
    "Road closures and route status are unknown in this version.",
    "Shelter capacity and opening status are unknown unless official data confirms them.",
  ];
  const elevation = conditions.elevation_m;
  if (elevation === null) {
    reasons.push("Elevation is unavailable, so terrain risk cannot be screened here.");
  } else if (elevation > 1500) {
    reasons.push(
      `Elevation is ${elevation} metres. High mountain areas can have landslide, avalanche on steep slopes, snow isolation and road closure risk.`,
    );
  } else if (elevation > 700) {
    reasons.push(
      `Elevation is ${elevation} metres. Hill and upland areas need a check for slope, landslide, snow and distance to a hospital before travel.`,
    );
  } else {
    reasons.push(
      `Elevation is ${elevation} metres. Low ground near a river or coast can have flood risk, and flat city areas can still flood in heavy rain.`,
    );
  }

  const weather = conditions.weather;
  if (weather?.temperature_c !== null && weather?.temperature_c !== undefined) {
    const temp = weather.temperature_c;
    if (temp >= 35) {
      reasons.push(
        `Temperature is ${temp} C. Heat risk is high. Shade, water and rest matter, and older people and children need extra care.`,
      );
    } else if (temp <= 0) {
      reasons.push(
        `Temperature is ${temp} C. Cold and ice risk need warm clothing and care on roads.`,
      );
    } else {
      reasons.push(`Temperature is ${temp} C at the time of the weather reading.`);
    }
    if (weather.rain_mm) {
      reasons.push(
        `Rain in the current reading is ${weather.rain_mm} mm. This is not a flood level.`,
      );
    }
    if (weather.snowfall_cm) {
      reasons.push(`Snowfall in the current reading is ${weather.snowfall_cm} cm.`);
    }
  }

  if (needs.includes("flood") || needs.includes("rain")) {
    reasons.push(
      "You mentioned flood or rain. Do not walk or drive through flood water. Move to higher ground if local authorities advise it.",
    );
  }
  if (needs.includes("hospital")) {
    reasons.push(
      "You mentioned a medical need. SafeEarth does not diagnose. Please seek professional medical help or your local emergency number.",
    );
  }

  return {
    summary: "Screening explanation only. No area is promised safe.",
    reasons,
    unknowns,
    source: conditions.source,
    fetched_at: conditions.fetched_at,
  };
}

export async function searchStaticDemo(
  text: string,
  location?: UserLocation | null,
): Promise<SearchResponse> {
  const generatedAt = new Date().toISOString();
  const log: string[] = ["Static live demo: open-data services called from your browser."];
  const guardrails = checkStaticGuardrails(text);
  log.push("Guardrails checked: civilian help only.");

  if (!guardrails.allowed) {
    log.push(`Refused excluded topic: ${guardrails.refused_topics.join(", ")}.`);
    return {
      status: "refused",
      message: guardrails.refusal_message,
      guardrails,
      log,
      generated_at: generatedAt,
      research_question: RESEARCH_QUESTION,
    };
  }

  const query = extractStaticStructuredQuery(text);
  log.push(`Need extracted: ${query.needs.join(", ")}.`);
  log.push(`Place extracted: ${query.place || "missing"}.`);
  log.push(
    `Structured spatial query: kinds ${query.search_kinds.join(", ")}, radius ${query.radius_km} km.`,
  );
  log.push(...query.notes);

  const guidance = retrieveStaticGuidance(text, query.needs, 3);
  log.push(
    `Guidance retrieved: ${guidance.length} cited chunks bundled with the demo, general guidance, not live data.`,
  );

  if (!query.place && !location) {
    return {
      status: "needs_place",
      message:
        "Please add a place, for example: I am sick in Rawalpindi. Or tap Use my location and search again.",
      structured_query: query,
      guidance,
      guardrails,
      log,
      generated_at: generatedAt,
      research_question: RESEARCH_QUESTION,
    };
  }

  let place: SearchCentre;
  let centreSource: { name: string; fetched_at: string };
  if (!query.place && location) {
    place = {
      lat: location.lat,
      lon: location.lon,
      display_name: "Your current location",
      source: "Browser location, shared by you for this search",
      ...(location.accuracy_m !== null
        ? { accuracy_m: location.accuracy_m }
        : {}),
    };
    centreSource = {
      name: "Browser location, shared by you for this search",
      fetched_at: generatedAt,
    };
    log.push(
      "Search centre: your browser location, shared for this search. Exact coordinates are not written in this log.",
    );
  } else {
    if (location) {
      log.push(
        "Browser location was available, but the place named in your sentence is the search centre.",
      );
    }
    let geocoded: SearchCentre | null;
    try {
      geocoded = await geocodePlace(query.place);
    } catch (error) {
      const fetchedAt = new Date().toISOString();
      log.push(`Geocoding status: unavailable (${errorName(error)}).`);
      return {
        status: "unavailable",
        message: `Geocoding service unavailable (${errorName(error)}).`,
        structured_query: query,
        guidance,
        guardrails,
        sources: [{ name: "Nominatim, OpenStreetMap", fetched_at: fetchedAt }],
        log,
        generated_at: generatedAt,
        research_question: RESEARCH_QUESTION,
      };
    }
    if (!geocoded) {
      const fetchedAt = new Date().toISOString();
      log.push("Geocoding status: not_found.");
      return {
        status: "not_found",
        message: "Place not found in OpenStreetMap. Try a city name.",
        structured_query: query,
        guidance,
        guardrails,
        sources: [{ name: "Nominatim, OpenStreetMap", fetched_at: fetchedAt }],
        log,
        generated_at: generatedAt,
        research_question: RESEARCH_QUESTION,
      };
    }
    place = geocoded;
    centreSource = {
      name: "Nominatim, OpenStreetMap contributors, ODbL",
      fetched_at: new Date().toISOString(),
    };
    log.push(`Geocoded with Nominatim: ${place.display_name}.`);
  }

  const [help, conditions] = await Promise.all([
    findNearbyHelp(place, query.search_kinds),
    weatherAndElevation(place),
  ]);
  log.push(
    `Nearby help search status: ${help.status}, ${help.places.length} places shown within ${help.search_radius_km} km, aiming for at least ${help.min_target} options. Source: ${help.source}.`,
  );
  log.push(
    `Weather and elevation status: ${conditions.status}, observed at ${conditions.observed_at}, source Open-Meteo.`,
  );
  const risk = explainRisk(query.needs, conditions);
  log.push("Risk explanation built from measured values only, unknowns listed.");

  return {
    status: "ok",
    structured_query: query,
    place,
    nearest_help: help.places,
    help_status: help.status,
    help_message: help.message,
    help_result_count: help.result_count,
    help_min_target: help.min_target,
    help_search_radius_km: help.search_radius_km,
    help_fewer_than_minimum: help.fewer_than_minimum,
    conditions,
    risk_explanation: risk,
    guidance,
    guardrails,
    sources: [
      centreSource,
      { name: help.source, fetched_at: help.fetched_at },
      {
        name: conditions.source,
        fetched_at: conditions.fetched_at,
        observed_at: conditions.observed_at,
      },
    ],
    log,
    generated_at: generatedAt,
    research_question: RESEARCH_QUESTION,
  };
}

const ROUTE_PROFILES: Record<
  TravelProfile,
  { label: string; router: string; fallbackSpeedKmh: number }
> = {
  foot: { label: "Walking", router: "routed-foot", fallbackSpeedKmh: 5 },
  bike: { label: "Bike / motorcycle", router: "routed-bike", fallbackSpeedKmh: 15 },
  car: { label: "Car / vehicle", router: "routed-car", fallbackSpeedKmh: 32 },
};

function fallbackRoute(
  profile: TravelProfile,
  from: LatLon,
  to: LatLon,
  reason: string,
): TravelRoute {
  const straightKm = haversineKm(from, to);
  const roadKm = straightKm * 1.25;
  const speed = ROUTE_PROFILES[profile].fallbackSpeedKmh;
  return {
    profile,
    label: ROUTE_PROFILES[profile].label,
    status: "fallback",
    distance_km: Number(roadKm.toFixed(2)),
    straight_line_km: Number(straightKm.toFixed(2)),
    duration_min: Math.round((roadKm / speed) * 60),
    geometry: [
      [from.lat, from.lon],
      [to.lat, to.lon],
    ],
    source: "Straight-line estimate, routing service unavailable",
    message: `Routing service unavailable (${reason}). This is an estimate: straight-line ${straightKm.toFixed(1)} km, road distance guessed at ${roadKm.toFixed(1)} km, time at about ${speed} km/h. Real roads, closures and traffic are not included.`,
  };
}

function thinGeometry(points: [number, number][]): [number, number][] {
  const maxPoints = 500;
  if (points.length <= maxPoints) return points;
  const stride = Math.ceil(points.length / maxPoints);
  const thinned = points.filter((_, index) => index % stride === 0);
  const last = points[points.length - 1];
  if (thinned[thinned.length - 1] !== last) thinned.push(last);
  return thinned;
}

async function routeForProfile(
  profile: TravelProfile,
  from: LatLon,
  to: LatLon,
): Promise<TravelRoute> {
  const config = ROUTE_PROFILES[profile];
  const coords = `${from.lon},${from.lat};${to.lon},${to.lat}`;
  const url =
    `https://routing.openstreetmap.de/${config.router}/route/v1/driving/` +
    `${coords}?overview=full&geometries=geojson&steps=false`;
  try {
    const payload = await fetchJson<{
      code?: string;
      routes?: {
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
      }[];
    }>(url, { headers: { Accept: "application/json" } }, 10000);
    const route = payload.routes?.[0];
    if (payload.code !== "Ok" || !route) {
      return fallbackRoute(profile, from, to, `router answered ${payload.code ?? "no route"}`);
    }
    return {
      profile,
      label: config.label,
      status: "ok",
      distance_km: Number((route.distance / 1000).toFixed(2)),
      straight_line_km: Number(haversineKm(from, to).toFixed(2)),
      duration_min: Math.round(route.duration / 60),
      geometry: thinGeometry(
        route.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]),
      ),
      source: `OSRM routing on OpenStreetMap data, FOSSGIS public router (${config.router})`,
      message:
        "Route and time calculated by OSRM from OpenStreetMap roads. Live traffic, closures and road safety are not included. Follow local authorities.",
    };
  } catch (error) {
    return fallbackRoute(profile, from, to, errorName(error));
  }
}

export async function fetchStaticRoutes(
  from: LatLon,
  to: LatLon,
): Promise<RouteResponse> {
  const profiles = Object.keys(ROUTE_PROFILES) as TravelProfile[];
  const settled = await Promise.all(
    profiles.map(async (profile) => [profile, await routeForProfile(profile, from, to)] as const),
  );
  const routes = Object.fromEntries(settled) as Record<TravelProfile, TravelRoute>;
  const statuses = new Set(Object.values(routes).map((route) => route.status));
  return {
    status:
      statuses.size === 1 && statuses.has("ok")
        ? "ok"
        : statuses.size === 1 && statuses.has("fallback")
          ? "fallback"
          : "partial",
    routes,
    generated_at: new Date().toISOString(),
    note: "Travel times are estimates from open road data, not live traffic. Road status is unknown in SafeEarth. Follow local authorities and official warnings before travelling.",
  };
}

export interface StructuredQuery {
  original_text: string;
  needs: string[];
  place: string;
  search_kinds: string[];
  radius_km: number;
  urgent: boolean;
  method: string;
  notes: string[];
}

export interface HelpPlace {
  name: string;
  type: string;
  lat: number;
  lon: number;
  distance_km: number;
  opening_hours: string;
  phone: string;
  capacity: string;
  official_shelter_status: string;
  source: string;
  directions_url: string;
  route_status: string;
}

export interface GuidanceChunk {
  chunk_id: string;
  title: string;
  topic: string;
  section: string;
  text: string;
  source_name: string;
  source_url: string;
  source_note: string;
  score: number;
  disclaimer: string;
}

export interface SearchCentre {
  lat: number;
  lon: number;
  display_name: string;
  source: string;
  accuracy_m?: number;
}

/** Browser location the user chose to share for searching. */
export interface UserLocation {
  lat: number;
  lon: number;
  accuracy_m: number | null;
}

export type LocationStatus =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable";

export interface SearchResponse {
  status: string;
  message?: string;
  structured_query?: StructuredQuery;
  place?: SearchCentre;
  nearest_help?: HelpPlace[];
  help_status?: string;
  help_message?: string;
  help_result_count?: number;
  help_min_target?: number;
  help_search_radius_km?: number;
  help_fewer_than_minimum?: boolean;
  conditions?: {
    status: string;
    weather: {
      temperature_c: number | null;
      rain_mm: number | null;
      snowfall_cm: number | null;
      weather_code: number | null;
    } | null;
    elevation_m: number | null;
    source: string;
    observed_at: string;
    fetched_at: string;
    limits: string;
    errors?: string[];
  };
  risk_explanation?: {
    summary: string;
    reasons: string[];
    unknowns: string[];
    source: string;
    fetched_at: string;
  };
  guidance?: GuidanceChunk[];
  guardrails?: { warning: string; privacy: string; refusal_message: string };
  sources?: { name: string; fetched_at: string; observed_at?: string }[];
  log: string[];
  generated_at: string;
  research_question: string;
}

export type TravelProfile = "foot" | "bike" | "car";

export interface TravelRoute {
  profile: TravelProfile;
  label: string;
  status: "ok" | "fallback";
  distance_km: number;
  straight_line_km: number;
  duration_min: number;
  geometry: [number, number][];
  source: string;
  message: string;
}

export interface RouteResponse {
  status: "ok" | "partial" | "fallback";
  routes: Record<TravelProfile, TravelRoute>;
  generated_at: string;
  note: string;
}

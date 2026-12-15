import type { RouteResponse, SearchResponse, UserLocation } from "./types";
import type { LatLon } from "./geo";
import { fetchStaticRoutes, searchStaticDemo } from "./staticDemo";

// Backend mode is opt-in for a public/static build: set
// NEXT_PUBLIC_API_BASE to a public Python backend URL at build time.
// When it is unset or empty, the browser demo engine calls the public
// OpenStreetMap/Nominatim/Overpass, Open-Meteo and OSRM services
// directly, so the exported site needs no server of its own.
const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE?.trim();
const API_BASE = configuredApiBase
  ? configuredApiBase.replace(/\/+$/, "")
  : null;

export const isStaticDemo = API_BASE === null;

/**
 * Search with a simple sentence. When the user has shared their browser
 * location, its coordinates travel with the request and are used as the
 * centre only if the sentence names no place. An explicit place in the
 * sentence always wins, in both backend and static-demo modes.
 */
export async function searchSafeEarth(
  text: string,
  location?: UserLocation | null,
): Promise<SearchResponse> {
  if (!API_BASE) {
    return searchStaticDemo(text, location);
  }

  const payload: Record<string, unknown> = { text };
  if (location) {
    payload.lat = location.lat;
    payload.lon = location.lon;
    if (location.accuracy_m !== null) payload.accuracy_m = location.accuracy_m;
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      `Could not reach the SafeEarth backend at ${API_BASE}. ` +
        "Start it from the project root, then search again.",
    );
  }
  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as { message?: string };
      detail = body.message ?? "";
    } catch {
      detail = "";
    }
    throw new Error(
      detail || `Backend answered ${response.status}. Is the backend running on ${API_BASE}?`,
    );
  }
  return (await response.json()) as SearchResponse;
}

/**
 * Travel routes for walking, bike/motorcycle and car. Backend mode uses
 * the Python OSRM service; static-demo mode calls the same public OSRM
 * routers directly. Either way, fallback estimates are labelled.
 */
export async function fetchRoutes(
  from: LatLon,
  to: LatLon,
): Promise<RouteResponse> {
  if (!API_BASE) {
    return fetchStaticRoutes(from, to);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        from_lat: from.lat,
        from_lon: from.lon,
        to_lat: to.lat,
        to_lon: to.lon,
      }),
    });
  } catch {
    throw new Error(
      `Could not reach the SafeEarth backend at ${API_BASE} for routing.`,
    );
  }
  if (!response.ok) {
    throw new Error(`Routing answered ${response.status}. Please try again.`);
  }
  return (await response.json()) as RouteResponse;
}

export async function checkHealth(): Promise<boolean> {
  if (!API_BASE) {
    // The static demo has no server to ping. Its open-data services are
    // checked by the first real search and labelled in the answer log.
    return true;
  }
  try {
    const response = await fetch(`${API_BASE}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

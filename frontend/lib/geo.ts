// Small geography helpers for the click-to-guide experience.
// Distances here are straight-line screening values. Road routes are
// calculated by the external directions service the user opens, and
// SafeEarth never claims a route is safe or open.

export interface LatLon {
  lat: number;
  lon: number;
}

const COMPASS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
] as const;

export function haversineKm(from: LatLon, to: LatLon): number {
  const radiusKm = 6371;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLon = ((to.lon - from.lon) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((from.lat * Math.PI) / 180) *
      Math.cos((to.lat * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * radiusKm * Math.asin(Math.sqrt(a));
}

/** Initial bearing in degrees, 0 = north, clockwise. */
export function bearingDegrees(from: LatLon, to: LatLon): number {
  const phi1 = (from.lat * Math.PI) / 180;
  const phi2 = (to.lat * Math.PI) / 180;
  const dLon = ((to.lon - from.lon) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Plain-words direction, for example "north-east". */
export function directionWords(from: LatLon, to: LatLon): string {
  const index = Math.round(bearingDegrees(from, to) / 45) % 8;
  return COMPASS[index];
}

export function formatDistance(km: number): string {
  if (!Number.isFinite(km)) return "distance unknown";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/** "1.2 km north-east, straight line" from an origin to a place. */
export function guideSummary(from: LatLon, to: LatLon): string {
  const km = haversineKm(from, to);
  return `${formatDistance(km)} ${directionWords(from, to)}, straight line`;
}

export function osmDirectionsUrl(from: LatLon, to: LatLon): string {
  return (
    "https://www.openstreetmap.org/directions" +
    `?from=${from.lat}%2C${from.lon}&to=${to.lat}%2C${to.lon}`
  );
}

export function googleDirectionsUrl(from: LatLon, to: LatLon): string {
  const params = new URLSearchParams({
    api: "1",
    origin: `${from.lat},${from.lon}`,
    destination: `${to.lat},${to.lon}`,
    travelmode: "walking",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Human label for an OpenStreetMap amenity type. */
export function placeTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    hospital: "Hospital",
    restaurant: "Food place",
    fast_food: "Food place",
    cafe: "Food place",
    shelter: "Shelter",
    social_facility: "Shelter / social facility",
    school: "School",
  };
  return labels[type] ?? type.replaceAll("_", " ");
}

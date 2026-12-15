"use client";

import { useEffect, useRef, useState } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { fetchRoutes } from "@/lib/api";
import {
  formatDistance,
  googleDirectionsUrl,
  guideSummary,
  osmDirectionsUrl,
  placeTypeLabel,
  type LatLon,
} from "@/lib/geo";
import type { HelpPlace, RouteResponse, TravelProfile } from "@/lib/types";

const MODES: { profile: TravelProfile; label: string; hint: string }[] = [
  { profile: "foot", label: "Walking", hint: "on foot" },
  { profile: "bike", label: "Bike / motorcycle", hint: "two wheels" },
  { profile: "car", label: "Car / vehicle", hint: "driving" },
];

function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "time unknown";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Full-screen Start travel guidance. Routes and times for walking,
 * bike/motorcycle and car come from the backend OSRM service; any
 * fallback estimate is labelled as an estimate on screen. External
 * directions stay available as a backup.
 */
export default function TravelView({
  place,
  rank,
  origin,
  originLabel,
  onClose,
}: {
  place: HelpPlace;
  rank: number;
  origin: LatLon;
  originLabel: string;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<TravelProfile>("foot");
  const [routes, setRoutes] = useState<RouteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);

  // Fetch all three modes once, so switching mode is instant.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchRoutes(origin, place)
      .then((answer) => {
        if (!cancelled) setRoutes(answer);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Routing failed. Use the external directions below.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Origin and place identity define one travel session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin.lat, origin.lon, place.lat, place.lon]);

  // Escape closes, body scroll locks while the full-screen view is open.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  // Create the travel map once.
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, { zoomControl: false });
      L.control.zoom({ position: "topright" }).addTo(map);
      L.control.scale({ position: "bottomleft", imperial: false }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      resizeObserver = new ResizeObserver(() => map.invalidateSize());
      resizeObserver.observe(containerRef.current);
      map.fitBounds(
        L.latLngBounds([origin.lat, origin.lon], [place.lat, place.lon]).pad(0.2),
      );
    }
    void init();
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw start, end and the selected mode route.
  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      if (!mapRef.current || !layerRef.current) {
        window.setTimeout(() => {
          if (!cancelled) void draw();
        }, 120);
        return;
      }
      const map = mapRef.current;
      const layers = layerRef.current;
      layers.clearLayers();
      const route = routes?.routes[mode];

      if (route && route.geometry.length > 1) {
        L.polyline(route.geometry, {
          color: "#b45309",
          weight: 6,
          opacity: 0.92,
          lineCap: "round",
          lineJoin: "round",
        }).addTo(layers);
        L.polyline(route.geometry, {
          color: "#fff7ed",
          weight: 2,
          opacity: 0.9,
          dashArray: "1 10",
          lineCap: "round",
        }).addTo(layers);
      } else {
        L.polyline(
          [
            [origin.lat, origin.lon],
            [place.lat, place.lon],
          ],
          { color: "#b45309", weight: 4, dashArray: "2 8", lineCap: "round" },
        ).addTo(layers);
      }

      L.marker([origin.lat, origin.lon], {
        icon: L.divIcon({
          className: "map-icon-wrap",
          html: '<span class="travel-start" aria-hidden="true">Start</span>',
          iconSize: [52, 28],
          iconAnchor: [26, 14],
        }),
        title: "Start",
        zIndexOffset: 1000,
      })
        .addTo(layers)
        .bindPopup(`<strong>Start</strong><br>${escapeHtml(originLabel)}`, {
          autoPan: false,
        });
      L.marker([place.lat, place.lon], {
        icon: L.divIcon({
          className: "map-icon-wrap",
          html: `<span class="map-pin map-pin-selected" aria-hidden="true"><span>${rank}</span></span>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
        title: place.name,
        zIndexOffset: 900,
      })
        .addTo(layers)
        .bindPopup(
          `<strong>${escapeHtml(place.name)}</strong><br>${escapeHtml(
            placeTypeLabel(place.type),
          )}, ${escapeHtml(guideSummary(origin, place))} from start.`,
          { autoPan: false, maxWidth: 280 },
        );

      const points =
        route && route.geometry.length > 1
          ? route.geometry
          : ([
              [origin.lat, origin.lon],
              [place.lat, place.lon],
            ] as [number, number][]);
      map.flyToBounds(L.latLngBounds(points).pad(0.15), {
        maxZoom: 16,
        duration: 0.6,
      });
    }
    void draw();
    return () => {
      cancelled = true;
    };
  }, [routes, mode, origin, place, originLabel, rank]);

  const activeRoute = routes?.routes[mode];

  return (
    <div
      className="travel-view"
      role="dialog"
      aria-modal="true"
      aria-label={`Travel guidance to ${place.name}`}
    >
      <header className="travel-header">
        <div className="travel-title">
          <p className="travel-eyebrow">
            Start travel, {placeTypeLabel(place.type)}
          </p>
          <h2>{place.name}</h2>
          <p className="travel-sub">
            From {originLabel}, {guideSummary(origin, place)}.
          </p>
        </div>
        <button
          type="button"
          className="travel-close"
          onClick={onClose}
          aria-label="Close travel view and return to results"
        >
          Close ×
        </button>
      </header>

      <div className="travel-modes" role="group" aria-label="Travel mode">
        {MODES.map(({ profile, label, hint }) => {
          const route = routes?.routes[profile];
          const active = mode === profile;
          return (
            <button
              key={profile}
              type="button"
              className={`travel-mode${active ? " travel-mode-active" : ""}`}
              aria-pressed={active}
              onClick={() => setMode(profile)}
            >
              <span className="travel-mode-label">{label}</span>
              <span className="travel-mode-time">
                {loading
                  ? "Calculating..."
                  : route
                    ? formatDuration(route.duration_min)
                    : "Unavailable"}
              </span>
              <span className="travel-mode-meta">
                {route
                  ? `${formatDistance(route.distance_km)} route, ${hint}${
                      route.status === "fallback" ? ", estimate" : ""
                    }`
                  : hint}
              </span>
            </button>
          );
        })}
      </div>

      <div className="travel-map-wrap">
        <div
          ref={containerRef}
          className="travel-map"
          role="application"
          aria-label={`Route map from ${originLabel} to ${place.name}`}
        />
        {loading ? (
          <div className="map-loading travel-loading" role="status">
            <span className="spinner" aria-hidden="true" />
            Calculating walking, bike and car routes with OSRM open road data.
          </div>
        ) : null}
      </div>

      <footer className="travel-footer">
        {error ? (
          <p className="warning" role="alert">
            {error}
          </p>
        ) : activeRoute ? (
          <p>
            <strong>
              {activeRoute.label}: {formatDuration(activeRoute.duration_min)},{" "}
              {formatDistance(activeRoute.distance_km)} route.
            </strong>{" "}
            {activeRoute.message}
          </p>
        ) : (
          <p>Route details will appear here.</p>
        )}
        {routes ? <p className="muted">{routes.note}</p> : null}
        <div className="detail-actions">
          <a
            className="directions-button directions-primary"
            href={osmDirectionsUrl(origin, place)}
            target="_blank"
            rel="noreferrer"
          >
            Open in OpenStreetMap directions
          </a>
          <a
            className="directions-button"
            href={googleDirectionsUrl(origin, place)}
            target="_blank"
            rel="noreferrer"
          >
            Open in Google Maps directions
          </a>
        </div>
      </footer>
    </div>
  );
}

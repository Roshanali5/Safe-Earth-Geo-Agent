"use client";

import { useEffect, useRef } from "react";
import type { LayerGroup, Map as LeafletMap, Marker } from "leaflet";
import { guideSummary, placeTypeLabel } from "@/lib/geo";
import type { HelpPlace, SearchCentre, UserLocation } from "@/lib/types";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Professional map settlement:
 * - The map never sits on a random city. Before any search it shows a
 *   wide regional view with a clear prompt. After a search it fits the
 *   search centre, your location and every result in one frame.
 * - Clicking a numbered marker (or its card) selects that place: the
 *   map frames you and the place together, draws a dashed guide line,
 *   and opens a popup with distance and direction in plain words.
 * - The guide line is straight-line guidance only. Road directions open
 *   in OpenStreetMap or Google Maps from the detail panel.
 */
export default function MapView({
  centre,
  places,
  userLocation,
  selectedIndex,
  onSelect,
  loading,
}: {
  centre: SearchCentre | null;
  places: HelpPlace[];
  userLocation: UserLocation | null;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  loading: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: true,
      }).setView([30, 58], 3);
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
      // Trigger the draw effect now that the map exists.
      map.fire("safeearth:ready");
    }
    init();
    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
    };
  }, []);

  // Redraw markers, guide line and framing whenever the answer changes.
  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      // The map may still be initialising on first paint; retry shortly.
      if (!mapRef.current || !layerRef.current) {
        window.setTimeout(() => {
          if (!cancelled) void draw();
        }, 120);
        return;
      }
      const map = mapRef.current;
      const layers = layerRef.current;
      layers.clearLayers();

      const origin = userLocation ?? centre;
      const selected =
        selectedIndex !== null ? places[selectedIndex] : undefined;
      const markers: Marker[] = [];

      if (userLocation) {
        if (userLocation.accuracy_m !== null && userLocation.accuracy_m > 0) {
          L.circle([userLocation.lat, userLocation.lon], {
            radius: userLocation.accuracy_m,
            color: "#475569",
            weight: 1,
            fillColor: "#94a3b8",
            fillOpacity: 0.12,
          }).addTo(layers);
        }
        const accuracyText =
          userLocation.accuracy_m !== null
            ? `Accuracy about ${Math.round(userLocation.accuracy_m)} m.`
            : "Accuracy unknown.";
        L.marker([userLocation.lat, userLocation.lon], {
          icon: L.divIcon({
            className: "map-icon-wrap",
            html: '<span class="user-dot" aria-hidden="true"></span>',
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
          title: "Your location",
          zIndexOffset: 1000,
        })
          .addTo(layers)
          .bindPopup(`<strong>You are here.</strong><br>${accuracyText}`, {
            autoPan: false,
          });
      }

      const centreIsUser =
        centre !== null &&
        userLocation !== null &&
        Math.abs(centre.lat - userLocation.lat) < 1e-9 &&
        Math.abs(centre.lon - userLocation.lon) < 1e-9;
      if (centre && !centreIsUser) {
        L.marker([centre.lat, centre.lon], {
          icon: L.divIcon({
            className: "map-icon-wrap",
            html: '<span class="centre-dot" aria-hidden="true"></span>',
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          }),
          title: "Search centre",
          zIndexOffset: 900,
        })
          .addTo(layers)
          .bindPopup(
            `<strong>Search centre</strong><br>${escapeHtml(centre.display_name)}`,
            { autoPan: false },
          );
      }

      places.forEach((place, index) => {
        const isSelected = index === selectedIndex;
        const guide = origin ? guideSummary(origin, place) : "";
        const marker = L.marker([place.lat, place.lon], {
          icon: L.divIcon({
            className: "map-icon-wrap",
            html:
              `<span class="map-pin${isSelected ? " map-pin-selected" : ""}">` +
              `<span>${index + 1}</span></span>`,
            iconSize: isSelected ? [36, 36] : [30, 30],
            iconAnchor: isSelected ? [18, 18] : [15, 15],
          }),
          title: place.name,
          zIndexOffset: isSelected ? 800 : 100 + index,
          keyboard: true,
        })
          .addTo(layers)
          .bindPopup(
            `<div class="map-popup">` +
              `<strong>${index + 1}. ${escapeHtml(place.name)}</strong>` +
              `<span>${escapeHtml(placeTypeLabel(place.type))}` +
              (guide ? `, ${escapeHtml(guide)}` : "") +
              `</span>` +
              `<span>Opening hours: ${escapeHtml(place.opening_hours)}. ` +
              `Route status: ${escapeHtml(place.route_status)}.</span>` +
              `</div>`,
            { autoPan: false, maxWidth: 280 },
          );
        marker.on("click", () => onSelectRef.current(index));
        markers.push(marker);
      });

      if (origin && selected) {
        const line = L.polyline(
          [
            [origin.lat, origin.lon],
            [selected.lat, selected.lon],
          ],
          {
            color: "#b45309",
            weight: 4,
            opacity: 0.85,
            dashArray: "2 8",
            lineCap: "round",
          },
        ).addTo(layers);
        line.bindPopup(
          `<strong>Guide line</strong><br>${escapeHtml(guideSummary(origin, selected))}.` +
            `<br>Straight line only, not a road route. Road status is unknown, follow local authorities.`,
          { autoPan: false, maxWidth: 280 },
        );
      }

      // Framing: selection frames origin plus place, a fresh search
      // frames centre, user and all results, location alone centres
      // on the user. Nothing falls back to a fixed city.
      if (origin && selected) {
        const bounds = L.latLngBounds(
          [origin.lat, origin.lon],
          [selected.lat, selected.lon],
        );
        map.flyToBounds(bounds.pad(0.25), { maxZoom: 16, duration: 0.7 });
        const marker = markers[selectedIndex as number];
        if (marker) {
          window.setTimeout(() => {
            if (!cancelled) marker.openPopup();
          }, 750);
        }
      } else if (places.length > 0 || centre || userLocation) {
        const points: [number, number][] = [];
        if (centre) points.push([centre.lat, centre.lon]);
        if (userLocation) points.push([userLocation.lat, userLocation.lon]);
        for (const place of places) points.push([place.lat, place.lon]);
        if (points.length === 1) {
          map.flyTo(points[0], 14, { duration: 0.7 });
        } else {
          map.flyToBounds(L.latLngBounds(points).pad(0.12), {
            maxZoom: 15,
            duration: 0.7,
          });
        }
      }
    }
    void draw();
    return () => {
      cancelled = true;
    };
  }, [centre, places, userLocation, selectedIndex]);

  const showPrompt = !centre && !userLocation && places.length === 0;

  return (
    <div className="map-shell">
      <div
        ref={containerRef}
        className="map"
        role="application"
        aria-label="Map of your location, the search centre and nearest help. Click a numbered marker to select that place."
      />
      {centre ? (
        <p className="map-chip">
          Search centre: {centre.display_name}
          {centre.accuracy_m !== undefined
            ? `, accuracy about ${Math.round(centre.accuracy_m)} m`
            : ""}
        </p>
      ) : userLocation ? (
        <p className="map-chip">Your location is on the map. Choose a need to search around you.</p>
      ) : null}
      {showPrompt && !loading ? (
        <div className="map-prompt" role="note">
          <strong>Start with your location, or search a place.</strong>
          <span>
            Tap Use my location and allow permission, or write a need with a
            place name. Results will be framed on this map, never a random city.
          </span>
        </div>
      ) : null}
      {loading ? (
        <div className="map-loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Searching open map, weather and guidance data. First searches can
          take some seconds.
        </div>
      ) : null}
      <p className="map-attribution-note">
        Numbered pins match the result cards. Slate dot is you, ring is the
        search centre, dashed line guides to the selected place.
      </p>
    </div>
  );
}

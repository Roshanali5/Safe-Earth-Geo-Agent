"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import SearchBox from "@/components/SearchBox";
import { EmergencyGuides, HseChecklists } from "@/components/EmergencyGuides";
import {
  GuidancePanel,
  HazardCard,
  HelpList,
  LimitsBanner,
  PlaceDetail,
  StructuredQueryPanel,
  TransparencyLog,
} from "@/components/ResultPanels";
import { checkHealth, isStaticDemo, searchSafeEarth } from "@/lib/api";
import type {
  LocationStatus,
  SearchResponse,
  UserLocation,
} from "@/lib/types";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });
const TravelView = dynamic(() => import("@/components/TravelView"), {
  ssr: false,
});

const RESEARCH_QUESTION =
  "Can a natural language AI agent correctly turn a simple human need into a structured spatial query, find the nearest help, and explain hazard and terrain risk with sources and uncertainty?";

export default function Home() {
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [backendUp, setBackendUp] = useState<boolean | null>(null);
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>("idle");
  const [locationMessage, setLocationMessage] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [travelOpen, setTravelOpen] = useState(false);
  const [screen, setScreen] = useState<
    "home" | "find" | "emergency" | "safety" | "about"
  >("home");
  const mapWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    checkHealth().then(setBackendUp);
  }, []);

  const handleSearch = useCallback(
    async (text: string) => {
      setScreen("find");
      setLoading(true);
      setError("");
      try {
        const answer = await searchSafeEarth(text, location);
        setResult(answer);
        setBackendUp(true);
        // Pre-select the nearest place so the guide line is visible at
        // once. The user can click any other card or pin to change it.
        setSelectedIndex(
          answer.nearest_help && answer.nearest_help.length > 0 ? 0 : null,
        );
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isStaticDemo
              ? "Search failed. Please check your internet connection and try again."
              : "Search failed. Please check the backend is running.",
        );
        setBackendUp(false);
      } finally {
        setLoading(false);
      }
    },
    [location],
  );

  function handleUseLocation() {
    if (!("geolocation" in navigator)) {
      setLocationStatus("unavailable");
      setLocationMessage(
        "This browser cannot share location. No problem: write your need with a place name instead, for example: I am sick in Rawalpindi.",
      );
      return;
    }
    setLocationStatus("requesting");
    setLocationMessage(
      "Your browser is asking for location permission. Choose Allow to search around you, or Block and search by place name instead.",
    );
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy_m:
            Number.isFinite(position.coords.accuracy) &&
            position.coords.accuracy > 0
              ? position.coords.accuracy
              : null,
        });
        setLocationStatus("granted");
        setLocationMessage("");
      },
      (geoError) => {
        setLocation(null);
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setLocationStatus("denied");
          setLocationMessage(
            "Location permission was denied, so nothing was shared. You can still search by writing a place name, for example: Flood in Lisbon, nearest shelter. To allow location later, use the site settings icon in your browser address bar.",
          );
        } else if (geoError.code === geoError.TIMEOUT) {
          setLocationStatus("unavailable");
          setLocationMessage(
            "Location took too long to arrive. Try Use my location again, or write your need with a place name instead.",
          );
        } else {
          setLocationStatus("unavailable");
          setLocationMessage(
            "Location is unavailable right now. Write your need with a place name instead, for example: I am hungry in Münster, nearest food.",
          );
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  }

  function handleClearLocation() {
    setLocation(null);
    setLocationStatus("idle");
    setLocationMessage(
      "Location off. Searches now need a place name in the sentence.",
    );
  }

  const selectPlace = useCallback((index: number) => {
    setSelectedIndex(index);
    // On a phone the map sits above the cards, so bring the guide line
    // into view when a card is tapped.
    if (window.innerWidth < 960) {
      mapWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const places = result?.nearest_help ?? [];
  const centre = result?.place ?? null;
  const origin = location ?? centre;
  const originLabel = location
    ? "your location"
    : centre
      ? centre.display_name
      : "the search centre";
  const selectedPlace =
    selectedIndex !== null ? places[selectedIndex] : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" focusable="false">
              <path
                d="M12 21s-6.2-5.1-6.2-10A6.2 6.2 0 0 1 12 4.8 6.2 6.2 0 0 1 18.2 11C18.2 15.9 12 21 12 21Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="12" cy="11" r="2.4" fill="currentColor" />
            </svg>
          </span>
          <div>
            <p className="brand-name">SafeEarth GeoAgent</p>
            <p className="brand-sub">
              Civilian disaster help finder, open data with sources
            </p>
          </div>
        </div>
        <div className="topbar-meta">
          <span
            className={`status-pill ${
              backendUp === null
                ? "status-checking"
                : backendUp
                  ? "status-up"
                  : "status-down"
            }`}
            role="status"
          >
            <span className="status-dot" aria-hidden="true" />
            {backendUp === null
              ? isStaticDemo
                ? "Checking live demo"
                : "Checking backend"
              : backendUp
                ? isStaticDemo
                  ? "Live demo ready"
                  : "Backend connected"
                : isStaticDemo
                  ? "Live demo unavailable"
                  : "Backend not connected"}
          </span>
          <span className="topbar-note">Made by Roshan</span>
        </div>
      </header>

      <nav className="screen-nav" aria-label="SafeEarth screens">
        {(
          [
            ["home", "Home"],
            ["find", "Find help"],
            ["emergency", "Emergency guides"],
            ["safety", "HSE safety"],
            ["about", "About"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={screen === key ? "screen-tab active" : "screen-tab"}
            aria-current={screen === key ? "page" : undefined}
            onClick={() => setScreen(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {screen === "home" ? (
        <div className="screen" key="home">
      <section className="intro" aria-label="About SafeEarth">
        <h1>Write a simple need. Find nearby help on a real map.</h1>
        <p>
          SafeEarth turns words like “I am sick”, “flood, nearest shelter” or
          “I am hungry” into a structured spatial query, finds hospitals,
          shelters and food points near you or near a named place, and explains
          hazard and terrain screening with sources, dates and unknowns.
          Click any result and the map guides you to it.
        </p>
        <p className="research">
          <strong>Research question:</strong> {RESEARCH_QUESTION}
        </p>
        <p className="muted">Made by Roshan, for all humanity groups.</p>
      </section>
      <section className="home-cards" aria-label="What SafeEarth does">
        <button type="button" className="home-card" onClick={() => setScreen("find")}>
          <strong>Find help near you</strong>
          <span>Location permission, at least 3 to 4 nearest hospitals, shelters or food points, click one for Start travel with distance and time by walking, bike and vehicle.</span>
        </button>
        <button type="button" className="home-card" onClick={() => setScreen("emergency")}>
          <strong>Emergency guides offline</strong>
          <span>Blast aftermath, bleeding, road accidents, animal bites, flood and heat. Calm steps that work without internet.</span>
        </button>
        <button type="button" className="home-card" onClick={() => setScreen("safety")}>
          <strong>HSE safety checklists</strong>
          <span>Health, Safety and Environment measures for labourers, schools, colleges, universities, homes and project teams.</span>
        </button>
      </section>
        </div>
      ) : null}

      {screen === "emergency" ? (
        <div className="screen" key="emergency"><EmergencyGuides /></div>
      ) : null}
      {screen === "safety" ? (
        <div className="screen" key="safety"><HseChecklists /></div>
      ) : null}
      {screen === "about" ? (
        <div className="screen" key="about">
          <section className="screen-panel" aria-label="About SafeEarth">
            <h2>About SafeEarth GeoAgent</h2>
            <p>SafeEarth helps any person, labourer, student, teacher, parent, worker or traveller, turn a simple need in plain words into nearest help on a real map, with sources, dates and honest unknowns.</p>
            <p>It also carries offline emergency guides and HSE safety checklists, because help must work when the internet does not.</p>
            <p className="muted">Made by Roshan. Web app first, so anyone can open a link with no install. Mobile app later on the same API.</p>
          </section>
        </div>
      ) : null}

      {screen === "find" ? (
      <div className="screen" key="find">
      <main className="workspace">
        <div className="workspace-search">
          <SearchBox
            onSearch={handleSearch}
            loading={loading}
            location={location}
            locationStatus={locationStatus}
            locationMessage={locationMessage}
            onUseLocation={handleUseLocation}
            onClearLocation={handleClearLocation}
          />
          <LimitsBanner />
          {error ? (
            <section className="panel error-panel" role="alert">
              <h2>Search could not run</h2>
              <p className="warning">{error}</p>
              {isStaticDemo ? (
                <p className="muted">
                  This live demo calls public open-data services from your
                  browser. Check your internet connection, then search again.
                </p>
              ) : (
                <p className="muted">
                  On Windows, start the backend from the project root with{" "}
                  <code>py -m backend.app</code>, leave that terminal running,
                  then search again.
                </p>
              )}
            </section>
          ) : null}
          {result?.message ? (
            <section className="panel" role="status">
              <h2>Answer</h2>
              <p>{result.message}</p>
            </section>
          ) : null}
        </div>

        <div className="workspace-map" ref={mapWrapRef}>
          <MapView
            centre={centre}
            places={places}
            userLocation={location}
            selectedIndex={selectedIndex}
            onSelect={selectPlace}
            loading={loading}
          />
          {selectedPlace && origin && selectedIndex !== null ? (
            <PlaceDetail
              place={selectedPlace}
              rank={selectedIndex + 1}
              origin={origin}
              originLabel={originLabel}
              onClose={() => setSelectedIndex(null)}
              onStartTravel={() => setTravelOpen(true)}
            />
          ) : null}
        </div>

        <div className="workspace-results" aria-live="polite">
          {loading ? (
            <section className="panel" role="status">
              <h2>Searching</h2>
              <p className="muted">
                Checking the agent query, open map places, weather, elevation
                and cited guidance. This can take some seconds on a first
                search.
              </p>
              <div className="skeleton" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            </section>
          ) : result ? (
            <HelpList
              result={result}
              origin={origin}
              selectedIndex={selectedIndex}
              onSelect={selectPlace}
            />
          ) : (
            <section className="panel empty-panel">
              <h2>Nearest help will appear here</h2>
              <p className="muted">
                Tap Use my location, or tap an example such as “I am sick”.
                Each result becomes a numbered card and a numbered map pin.
                Click one and the map draws a guide line from you, or from the
                searched place, to that hospital, shelter or food point.
              </p>
              <ol className="steps-list">
                <li>Share location, or name a place.</li>
                <li>Write the need in simple words.</li>
                <li>Click a result to see distance, direction and directions.</li>
              </ol>
            </section>
          )}
        </div>
      </main>

      {result ? (
        <section className="details-grid" aria-label="Answer details">
          <HazardCard result={result} />
          <StructuredQueryPanel result={result} />
          <GuidancePanel result={result} />
          <TransparencyLog result={result} />
        </section>
      ) : null}

      </div>
      ) : null}

      {travelOpen && selectedPlace && origin && selectedIndex !== null ? (
        <TravelView
          place={selectedPlace}
          rank={selectedIndex + 1}
          origin={origin}
          originLabel={originLabel}
          onClose={() => setTravelOpen(false)}
        />
      ) : null}

      <footer className="footer">
        <p>
          Data: OpenStreetMap contributors, ODbL, via Nominatim and Overpass.
          Weather and elevation: Open-Meteo. Guidance: curated RAG knowledge
          base with citations. Missing map data does not mean help does not
          exist.
        </p>
        <p>
          Excluded by design: attack prediction, safest area from attacks,
          police or military alerts, medical diagnosis, guaranteed safe
          routes. Food results are food help points, not a mood product.
        </p>
      </footer>
    </div>
  );
}

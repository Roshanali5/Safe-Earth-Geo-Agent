"use client";

import { useState } from "react";
import type { LocationStatus, UserLocation } from "@/lib/types";

// One-click examples, so anyone can test the system in one
// tap without typing. With location shared, the same buttons search
// around the user and send no place name. Without location, each button
// sends a full sentence with a place, because the agent needs a centre.
const EXAMPLES = [
  {
    label: "I am sick",
    placeQuery: "I am sick in Rawalpindi, nearest hospital",
    nearQuery: "I am sick, nearest hospital",
  },
  {
    label: "Flood, nearest shelter",
    placeQuery: "Flood in Lisbon, nearest shelter",
    nearQuery: "Flood, nearest shelter",
  },
  {
    label: "I am hungry",
    placeQuery: "I am hungry in Münster, nearest food",
    nearQuery: "I am hungry, nearest food",
  },
  {
    label: "Very hot",
    placeQuery: "Very hot in Attock, nearest shelter",
    nearQuery: "Very hot, nearest shelter",
  },
  {
    label: "Snow, shelter",
    placeQuery: "Snow in Murree, shelter",
    nearQuery: "Snow, nearest shelter",
  },
];

export default function SearchBox({
  onSearch,
  loading,
  location,
  locationStatus,
  locationMessage,
  onUseLocation,
  onClearLocation,
}: {
  onSearch: (text: string) => void;
  loading: boolean;
  location: UserLocation | null;
  locationStatus: LocationStatus;
  locationMessage: string;
  onUseLocation: () => void;
  onClearLocation: () => void;
}) {
  const [text, setText] = useState(EXAMPLES[0].placeQuery);
  const locating = locationStatus === "requesting";

  function runExample(example: (typeof EXAMPLES)[number]) {
    const query = location ? example.nearQuery : example.placeQuery;
    setText(query);
    onSearch(query);
  }

  return (
    <section className="panel search-panel" aria-label="Search for nearby help">
      <div className="location-row">
        <button
          type="button"
          className="location-button"
          onClick={onUseLocation}
          disabled={locating || loading}
          aria-live="polite"
        >
          <svg
            className="location-icon"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="12" cy="12" r="3.2" fill="currentColor" />
            <circle
              cx="12"
              cy="12"
              r="7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          {locating
            ? "Asking your browser for location..."
            : location
              ? "Update my location"
              : "Use my location"}
        </button>
        {location ? (
          <button
            type="button"
            className="text-button"
            onClick={onClearLocation}
            disabled={loading}
          >
            Stop using it
          </button>
        ) : null}
      </div>

      {location ? (
        <p className="location-state location-ok" role="status">
          Location on
          {location.accuracy_m !== null
            ? `, accurate to about ${Math.round(location.accuracy_m)} m`
            : ", accuracy unknown"}
          . Searches with no place name now run around you. A place named in
          your sentence still wins.
        </p>
      ) : locationMessage ? (
        <p
          className={`location-state ${
            locationStatus === "denied" || locationStatus === "unavailable"
              ? "location-warn"
              : ""
          }`}
          role="status"
        >
          {locationMessage}
        </p>
      ) : (
        <p className="location-state">
          Your browser will ask permission first. Location is used only for
          searches you run, with no account and no tracking.
        </p>
      )}

      <label htmlFor="need" className="label">
        {location
          ? "Write your need in simple words"
          : "Write your need in simple words, with a place"}
      </label>
      <div className="search-row">
        <input
          id="need"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && text.trim() && !loading) {
              onSearch(text.trim());
            }
          }}
          placeholder={
            location
              ? "Example: I am hungry, nearest food"
              : "Example: I am hungry in Münster, nearest food"
          }
          autoComplete="off"
        />
        <button
          type="button"
          className="primary-button"
          disabled={loading || !text.trim()}
          onClick={() => onSearch(text.trim())}
        >
          {loading ? "Searching..." : "Find help"}
        </button>
      </div>

      <p className="examples-label">
        {location
          ? "One-click needs, searched around you:"
          : "One-click examples, tap one to test:"}
      </p>
      <div className="examples">
        {EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            className="example-button"
            title={location ? example.nearQuery : example.placeQuery}
            disabled={loading}
            onClick={() => runExample(example)}
          >
            {example.label}
          </button>
        ))}
      </div>
    </section>
  );
}

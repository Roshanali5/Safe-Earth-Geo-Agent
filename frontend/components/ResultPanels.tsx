"use client";

import {
  formatDistance,
  googleDirectionsUrl,
  guideSummary,
  osmDirectionsUrl,
  placeTypeLabel,
  type LatLon,
} from "@/lib/geo";
import type { HelpPlace, SearchResponse } from "@/lib/types";

export function LimitsBanner() {
  return (
    <div className="banner" role="note">
      <strong>Honest limits.</strong> Screening information only, not a safety
      guarantee. Follow local authorities and official warnings. Keyword
      intent, not a trained language model yet. Slope, flood depth, road
      closures, shelter capacity and live official alerts are not measured in
      this version, and are labelled unknown. No account, no location
      tracking. Location is requested only when you tap Use my location.
    </div>
  );
}

export function StructuredQueryPanel({ result }: { result: SearchResponse }) {
  const query = result.structured_query;
  if (!query) return null;
  return (
    <section className="panel" aria-label="What the agent understood">
      <h2>What the agent understood</h2>
      <p className="muted">
        Your sentence became a structured spatial query. Check it, and rewrite
        the sentence if it is wrong. Method: {query.method}.
      </p>
      <dl className="fact-grid">
        <div>
          <dt>Needs</dt>
          <dd>{query.needs.join(", ") || "none found"}</dd>
        </div>
        <div>
          <dt>Place in sentence</dt>
          <dd>{query.place || "none, browser location used if shared"}</dd>
        </div>
        <div>
          <dt>Search kinds</dt>
          <dd>
            {query.search_kinds.join(", ")}, radius {query.radius_km} km
          </dd>
        </div>
        <div>
          <dt>Urgent words</dt>
          <dd>{query.urgent ? "yes" : "no"}</dd>
        </div>
      </dl>
      {query.notes.length ? (
        <ul className="plain-list">
          {query.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
      {result.place ? (
        <p className="muted">
          Search centre: {result.place.display_name}. Source:{" "}
          {result.place.source}.
        </p>
      ) : null}
    </section>
  );
}

export function HelpList({
  result,
  origin,
  selectedIndex,
  onSelect,
}: {
  result: SearchResponse;
  origin: LatLon | null;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
}) {
  const places = result.nearest_help ?? [];
  return (
    <section className="panel results-panel" aria-label="Nearest help">
      <div className="panel-heading">
        <h2>Nearest help</h2>
        {places.length ? (
          <span className="count-badge">
            {places.length} place{places.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      {result.help_message ? <p className="muted">{result.help_message}</p> : null}
      {result.help_status === "unavailable" ? (
        <p className="warning" role="alert">
          Help search unavailable right now. This does not mean help does not
          exist. Please try again, and follow local authorities.
        </p>
      ) : null}
      {result.help_status === "empty" ? (
        <p className="warning" role="alert">
          No places returned. OpenStreetMap data can be incomplete, so this is
          not proof that help does not exist nearby. Try a wider place name or
          a different need word.
        </p>
      ) : null}
      {places.length ? (
        <p className="muted results-hint">
          Click a card or its numbered map pin. The map will guide you to that
          place, then tap Start travel for route and time.
        </p>
      ) : null}
      {result.help_fewer_than_minimum && places.length ? (
        <p className="warning" role="note">
          Only {places.length} option{places.length === 1 ? "" : "s"} found
          in OpenStreetMap
          {result.help_search_radius_km
            ? ` within ${result.help_search_radius_km} km`
            : ""}
          , fewer than the {result.help_min_target ?? 4} we aim to show. Other
          help may exist and simply is not mapped yet.
        </p>
      ) : null}
      <ol className="help-list">
        {places.map((place, index) => {
          const selected = index === selectedIndex;
          return (
            <li key={`${place.name}-${place.lat}-${place.lon}`}>
              <button
                type="button"
                className={`place-card${selected ? " place-card-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => onSelect(index)}
              >
                <span className="place-rank" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="place-main">
                  <span className="place-name">{place.name}</span>
                  <span className="place-meta">
                    <span className="type-badge">
                      {placeTypeLabel(place.type)}
                    </span>
                    <span>
                      {origin
                        ? guideSummary(origin, place)
                        : `${formatDistance(place.distance_km)} straight line`}
                    </span>
                  </span>
                  <span className="place-details">
                    Opening hours: {place.opening_hours}. Phone: {place.phone}.
                    Capacity: {place.capacity}.
                  </span>
                  {selected ? (
                    <span className="place-selected-note">
                      Selected. Guide line and directions are on the map.
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Detail panel for the selected place, shown over the map. Distance and
 * direction are straight-line screening values. Road directions open in
 * a new tab on OpenStreetMap or Google Maps, which calculate the route.
 */
export function PlaceDetail({
  place,
  rank,
  origin,
  originLabel,
  onClose,
  onStartTravel,
}: {
  place: HelpPlace;
  rank: number;
  origin: LatLon;
  originLabel: string;
  onClose: () => void;
  onStartTravel: () => void;
}) {
  return (
    <article className="place-detail" aria-label={`Selected place: ${place.name}`}>
      <button
        type="button"
        className="detail-close"
        onClick={onClose}
        aria-label="Close selected place details"
      >
        ×
      </button>
      <p className="detail-rank">
        {rank}. {placeTypeLabel(place.type)}
      </p>
      <h3>{place.name}</h3>
      <p className="detail-guide">
        {guideSummary(origin, place)} from {originLabel}.
      </p>
      <dl className="detail-facts">
        <div>
          <dt>Opening hours</dt>
          <dd>{place.opening_hours}</dd>
        </div>
        <div>
          <dt>Phone</dt>
          <dd>{place.phone}</dd>
        </div>
        <div>
          <dt>Capacity</dt>
          <dd>{place.capacity}</dd>
        </div>
        <div>
          <dt>Official shelter status</dt>
          <dd>{place.official_shelter_status}</dd>
        </div>
        <div>
          <dt>Route status</dt>
          <dd>{place.route_status}</dd>
        </div>
      </dl>
      <button
        type="button"
        className="start-travel-button"
        onClick={onStartTravel}
      >
        Start travel
        <span>Full-screen route, distance and time by walk, bike and car</span>
      </button>
      <div className="detail-actions">
        <a
          className="directions-button"
          href={osmDirectionsUrl(origin, place)}
          target="_blank"
          rel="noreferrer"
        >
          Directions, OpenStreetMap
        </a>
        <a
          className="directions-button"
          href={googleDirectionsUrl(origin, place)}
          target="_blank"
          rel="noreferrer"
        >
          Directions, Google Maps
        </a>
      </div>
      <p className="detail-source">
        Source: {place.source}. Directions open in a new tab and are
        calculated by that service. Check road conditions with local
        authorities before travelling.
      </p>
    </article>
  );
}

export function HazardCard({ result }: { result: SearchResponse }) {
  const conditions = result.conditions;
  const risk = result.risk_explanation;
  if (!conditions) return null;
  return (
    <section className="panel" aria-label="Hazard and terrain screening">
      <h2>Hazard and terrain screening</h2>
      <dl className="fact-grid">
        <div>
          <dt>Temperature</dt>
          <dd>
            {conditions.weather?.temperature_c ?? "unknown"}
            {conditions.weather?.temperature_c != null ? " °C" : ""}
          </dd>
        </div>
        <div>
          <dt>Rain</dt>
          <dd>
            {conditions.weather?.rain_mm ?? "unknown"}
            {conditions.weather?.rain_mm != null ? " mm" : ""}
          </dd>
        </div>
        <div>
          <dt>Snowfall</dt>
          <dd>
            {conditions.weather?.snowfall_cm ?? "unknown"}
            {conditions.weather?.snowfall_cm != null ? " cm" : ""}
          </dd>
        </div>
        <div>
          <dt>Elevation</dt>
          <dd>
            {conditions.elevation_m ?? "unavailable"}
            {conditions.elevation_m != null ? " m" : ""}
          </dd>
        </div>
      </dl>
      <p className="muted">
        Source: {conditions.source}. Observed at: {conditions.observed_at}.
        Fetched at: {conditions.fetched_at}. {conditions.limits}
      </p>
      {(conditions.errors ?? []).map((error) => (
        <p key={error} className="warning">
          {error}
        </p>
      ))}
      {risk ? (
        <>
          <p>
            <strong>{risk.summary}</strong>
          </p>
          <ul className="plain-list">
            {risk.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <p className="muted">Unknowns, stated plainly:</p>
          <ul className="plain-list">
            {risk.unknowns.map((unknown) => (
              <li key={unknown}>{unknown}</li>
            ))}
          </ul>
          <p className="muted">
            Explanation source: {risk.source}, fetched at {risk.fetched_at}.
          </p>
        </>
      ) : null}
    </section>
  );
}

export function GuidancePanel({ result }: { result: SearchResponse }) {
  const guidance = result.guidance ?? [];
  if (!guidance.length) return null;
  return (
    <section className="panel" aria-label="General safety guidance">
      <h2>General safety guidance, with sources</h2>
      <p className="muted">
        Retrieved from the curated RAG knowledge base. General guidance only,
        not live hazard data. Follow local authorities first.
      </p>
      {guidance.map((chunk) => (
        <article key={chunk.chunk_id} className="guidance">
          <h3>
            {chunk.title}, {chunk.section}
          </h3>
          <p>{chunk.text}</p>
          <p className="muted">
            Citation: {chunk.chunk_id}, retrieval score {chunk.score}. Source:{" "}
            <a href={chunk.source_url} target="_blank" rel="noreferrer">
              {chunk.source_name}
            </a>
            . {chunk.source_note}
          </p>
        </article>
      ))}
    </section>
  );
}

export function TransparencyLog({ result }: { result: SearchResponse }) {
  return (
    <details className="panel transparency">
      <summary>
        Agent transparency log and sources
        <span className="muted">, every step of this answer</span>
      </summary>
      <ol className="plain-list log-list">
        {result.log.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
      </ol>
      {result.sources?.length ? (
        <>
          <h3>Sources for this answer</h3>
          <ul className="plain-list">
            {result.sources.map((source) => (
              <li key={`${source.name}-${source.fetched_at}`}>
                {source.name}, fetched at {source.fetched_at}
                {source.observed_at ? `, observed at ${source.observed_at}` : ""}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="muted">Answer generated at {result.generated_at}.</p>
    </details>
  );
}

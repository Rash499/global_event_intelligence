import { severityColour } from "../../services/format.jsx";
import { pointImportance, pointSeverity } from "./mapPoints.jsx";

export function getPolygonCapColor(
  country,
  events,
  selectedCountryCode,
  mode = "events",
  weather = []
) {
  const code = country.properties?.ISO_A2 || country.properties?.ISO_A2_E;

  if (selectedCountryCode && code === selectedCountryCode) {
    return "rgba(0, 200, 255, 0.55)";
  }

  if (mode === "weather") {
    const item = weather.find((entry) => entry.country_code === code);
    if (!item) return "rgba(40, 80, 110, 0.10)";

    const score = item.score || 0;
    if (score >= 81) return "rgba(255, 59, 92, 0.58)";
    if (score >= 61) return "rgba(255, 159, 67, 0.52)";
    if (score >= 41) return "rgba(255, 209, 102, 0.45)";
    if (score >= 21) return "rgba(86, 214, 161, 0.34)";
    return "rgba(54, 184, 255, 0.25)";
  }

  const countryEvents = events.filter((event) => event.country_code === code);
  if (!countryEvents.length) return "rgba(40, 80, 110, 0.12)";

  // Country shading reflects the worst *severity* reported there -
  // severity, not importance, drives colour everywhere on the map.
  const severities = countryEvents
    .map((event) => pointSeverity(event))
    .filter((value) => value !== null);
  const maxSeverity = severities.length ? Math.max(...severities) : null;

  // Events exist but none has an assessed severity: neutral grey,
  // never the low-severity blue below. "Unknown" must not look calm.
  if (maxSeverity === null) return "rgba(125, 147, 168, 0.28)";
  if (maxSeverity !== null && maxSeverity >= 8.5) return "rgba(255, 93, 122, 0.45)";
  if (maxSeverity !== null && maxSeverity >= 6.5) return "rgba(255, 159, 67, 0.40)";
  if (maxSeverity !== null && maxSeverity >= 4.5) return "rgba(255, 209, 102, 0.34)";
  return "rgba(60, 180, 255, 0.35)";
}

export const getPolygonSideColor = () => "rgba(20, 50, 70, 0.38)";
export const getPolygonStrokeColor = () => "rgba(150, 220, 255, 0.82)";

export function getPointColor(event) {
  // Country aggregates are a soft sky bubble, visually distinct from
  // incident pins so nobody mistakes an aggregate for an exact location.
  if (event.is_country_aggregate) return "rgba(125, 211, 252, 0.9)";
  // Per-event country dots: same soft sky family, slightly transparent -
  // visibly a "reported in this country" glyph, not an incident pin.
  if (event.is_country_level) return "rgba(125, 211, 252, 0.78)";
  // Incident pins are coloured by SEVERITY (canonical bands, shared
  // with badges/lists/legend). Importance controls size only - using
  // it for colour made calm-but-important events glow red.
  return severityColour(pointSeverity(event));
}

export function getRingColor(event) {
  // Rings mark high-importance events; their colour still encodes
  // severity so the map has exactly one colour language.
  return severityColour(pointSeverity(event));
}

export function getPolygonLabel(country, mode = "events", weather = []) {
  const name = country.properties?.NAME || country.properties?.ADMIN || "Unknown";

  if (mode === "weather") {
    const code = country.properties?.ISO_A2 || country.properties?.ISO_A2_E;
    const item = weather.find((entry) => entry.country_code === code);

    if (!item) {
      return `<div style="background:#07111f;color:white;padding:8px 12px;border-radius:8px;font-family:Arial;"><strong>${name}</strong><br/><small>Weather data unavailable</small></div>`;
    }

    return `<div style="background:#07111f;color:white;padding:8px 12px;border-radius:8px;font-family:Arial;"><strong>${name}</strong><br/><small>${item.current?.weather_description || "Unknown"} · Severity ${Math.round(item.score || 0)}/100</small></div>`;
  }

  return `<div style="background:#07111f;color:white;padding:8px 12px;border-radius:8px;font-family:Arial;"><strong>${name}</strong><br/><small>Click to explore events</small></div>`;
}

export function getPointLabel(event) {
  if (event.is_cluster) {
    return `<div style="background:#07111f;color:white;padding:10px 14px;border-radius:8px;font-family:Arial;max-width:280px;"><strong>${event.cluster_count} events clustered in this area</strong><br/><small>Marker position is the average of the reported locations — not an event location. Click to list the events.</small></div>`;
  }
  if (event.is_country_aggregate) {
    return `<div style="background:#07111f;color:white;padding:10px 14px;border-radius:8px;font-family:Arial;max-width:280px;"><strong>${event.title}</strong><br/><small>Country-level aggregate — exact locations not reported. Click to explore this country.</small></div>`;
  }
  if (event.is_country_level) {
    return `<div style="background:#07111f;color:white;padding:10px 14px;border-radius:8px;font-family:Arial;max-width:280px;"><strong>${event.title}</strong><br/><small>${event.country || event.country_code || "Country"} · reported at country level — exact location not reported, dot placed at a country display anchor. Click for the event.</small></div>`;
  }
  const severity = pointSeverity(event);
  const importance = pointImportance(event);
  return `<div style="background:#07111f;color:white;padding:10px 14px;border-radius:8px;font-family:Arial;max-width:280px;"><strong>${event.title}</strong><br/><small>${event.country || "Global"} · Severity ${severity === null ? "not assessed" : `${severity}/10`} · Importance ${importance}/10</small></div>`;
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { compareHistoricalPeriods, getHistoricalExplore } from "../services/api.jsx";
import { formatDateTime } from "../services/dateFormat.jsx";
import { Badge, Empty, ErrorState, Loading, Panel } from "./workspace/primitives.jsx";
import AnalyseTabs from "./workspace/AnalyseTabs.jsx";

/**
 * Historical Event Explorer (brief Phase 2 redesign).
 *
 * One applied scope — date range + filters + search — drives the KPIs,
 * trend, distributions, facets and the paginated result list from a
 * single /intelligence/explore response, so widgets can never disagree.
 * Rebuilt on the workspace design system (tokens + primitives); the old
 * gradient/glass styling is gone.
 */

const PRESETS = [
  { id: "24h", label: "24H", days: 1 },
  { id: "7d", label: "7D", days: 7 },
  { id: "30d", label: "30D", days: 30 },
];

const SORTS = [
  { id: "event_date", label: "Event date" },
  { id: "importance", label: "Importance" },
  { id: "confidence", label: "Confidence" },
  { id: "reporting_volume", label: "Reporting volume" },
  { id: "recently_updated", label: "Recently updated" },
];

const formatCategory = (value) =>
  String(value || "Uncategorised").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

const dayLabel = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function presetRange(preset) {
  const end = new Date();
  const start = new Date(end.getTime() - preset.days * 86400000);
  return { start: start.toISOString(), end: end.toISOString(), label: `Last ${preset.id === "24h" ? "24 hours" : `${preset.days} days`}` };
}

function FacetGroup({ title, items, selected, onToggle, renderLabel, searchable = false, searchPlaceholder }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((item) => renderLabel(item).toLowerCase().includes(needle));
  }, [items, query, renderLabel]);
  if (!items.length) return null;
  return (
    <fieldset className="hx-facet">
      <legend>{title}</legend>
      {searchable && (
        <input
          type="search"
          className="hx-facet-search"
          aria-label={`Search ${title}`}
          placeholder={searchPlaceholder || `Search ${title.toLowerCase()}…`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      <div className="hx-facet-list">
        {visible.slice(0, 40).map((item) => {
          const value = item.value;
          const checked = selected.has(value);
          return (
            <label key={String(value)} className="hx-check">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggle(value)}
              />
              <span>{renderLabel(item)}</span>
              <span className="hx-facet-count">{item.count}</span>
            </label>
          );
        })}
        {visible.length === 0 && <p className="hx-muted">No matches in this range.</p>}
      </div>
    </fieldset>
  );
}

function TrendChart({ trend, onFocusDay }) {
  if (!trend.length) return <Empty title="No daily activity">No events were recorded on any day in this scope.</Empty>;
  const max = Math.max(...trend.map((row) => row.events), 1);
  const peakDay = trend.reduce((best, row) => (row.events > (best?.events ?? -1) ? row : best), null)?.day;
  const width = 640;
  const height = 160;
  const barWidth = width / trend.length;
  return (
    <div>
      <svg
        className="hx-trend"
        viewBox={`0 0 ${width} ${height}`}
        role={onFocusDay ? "group" : "img"}
        aria-label={`Daily event counts from ${trend[0].day} to ${trend[trend.length - 1].day}. Peak ${max} events in a day.${onFocusDay ? " Activate a bar to view that day only." : ""}`}
        preserveAspectRatio="none"
      >
        {trend.map((row, index) => {
          const barHeight = Math.max(2, (row.events / max) * (height - 24));
          return (
            <rect
              key={row.day}
              x={index * barWidth + 1}
              y={height - 20 - barHeight}
              width={Math.max(1, barWidth - 2)}
              height={barHeight}
              fill="var(--c-accent)"
              opacity={row.events === max ? 1 : 0.55}
              {...(onFocusDay
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-label": `Show records for ${row.day} only`,
                    style: { cursor: "pointer" },
                    onClick: () => onFocusDay(row.day),
                    onKeyDown: (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onFocusDay(row.day);
                      }
                    },
                  }
                : {})}
            >
              <title>{`${row.day}: ${row.events} events · ${row.articles} articles — activate to view this day only`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="hx-trend-axis" aria-hidden="true">
        <span>{trend[0].day}</span>
        <span>{trend[trend.length - 1].day}</span>
      </div>
      <p className="hx-trend-peak">Peak: {max} events on {peakDay} · hover a bar for its day, activate it to view that day only</p>
      <table className="sr-only">
        <caption>Daily event and article counts</caption>
        <thead><tr><th>Day</th><th>Events</th><th>Articles</th></tr></thead>
        <tbody>
          {trend.map((row) => (
            <tr key={row.day}><td>{row.day}</td><td>{row.events}</td><td>{row.articles}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HistoricalIntelligenceDashboard({ onBack, onOpenEvent, onNavigate }) {
  const [preset, setPreset] = useState("7d");
  const [range, setRange] = useState(() => presetRange(PRESETS[1]));
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [customError, setCustomError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [countries, setCountries] = useState(new Set());
  const [regions, setRegions] = useState(new Set());
  const [categories, setCategories] = useState(new Set());
  const [actors, setActors] = useState(new Set());
  const [sources, setSources] = useState(new Set());
  const [minImportance, setMinImportance] = useState("");
  const [minConfidence, setMinConfidence] = useState("");
  const [sort, setSort] = useState("event_date");
  const [direction, setDirection] = useState("desc");
  const [page, setPage] = useState(1);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [data, setData] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const toggle = (setter) => (value) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });

  const selectPreset = (next) => {
    setPreset(next.id);
    setRange(presetRange(next));
    setCustomError("");
    setPage(1);
  };

  const applyCustom = () => {
    if (!customStart || !customEnd) {
      setCustomError("Select both a start and an end date.");
      return;
    }
    const start = new Date(`${customStart}T00:00:00Z`);
    const endDay = new Date(`${customEnd}T00:00:00Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(endDay.getTime())) {
      setCustomError("Enter valid dates.");
      return;
    }
    if (endDay < start) {
      setCustomError("End date cannot be earlier than start date.");
      return;
    }
    const now = new Date();
    if (start > now) {
      setCustomError("Start date cannot be in the future.");
      return;
    }
    const todayUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (endDay.getTime() > todayUtcMs) {
      setCustomError("End date cannot be in the future.");
      return;
    }
    // The user's end date is inclusive; the API end stays an exclusive
    // next-midnight timestamp. `displayEnd` keeps the inclusive date
    // for display so the scope line never shows the following day.
    // The selected range is applied exactly as entered — never
    // silently clamped or modified.
    const end = new Date(endDay.getTime() + 86400000);
    setCustomError("");
    setPreset("custom");
    setRange({
      start: start.toISOString(),
      end: end.toISOString(),
      label: `${dayLabel(start)} – ${dayLabel(endDay)}`,
      displayEnd: `${customEnd}T00:00:00Z`,
    });
    setPage(1);
  };

  // Trend drill-down (Analyse Phase 4): activating a day bar scopes
  // the whole explorer — KPIs, facets, and results — to that single
  // day, through the same custom-range contract as Apply range.
  const focusDay = (day) => {
    const start = new Date(`${day}T00:00:00Z`);
    if (Number.isNaN(start.getTime())) return;
    const end = new Date(start.getTime() + 86400000);
    setCustomStart(day);
    setCustomEnd(day);
    setCustomError("");
    setPreset("custom");
    setRange({
      start: start.toISOString(),
      end: end.toISOString(),
      label: dayLabel(start),
      displayEnd: `${day}T00:00:00Z`,
    });
    setPage(1);
  };

  const clearFilters = useCallback(() => {
    setSearch("");
    setSearchInput("");
    setCountries(new Set());
    setRegions(new Set());
    setCategories(new Set());
    setActors(new Set());
    setSources(new Set());
    setMinImportance("");
    setMinConfidence("");
    setPage(1);
  }, []);

  const activeFilterCount =
    (search ? 1 : 0) + countries.size + regions.size + categories.size + actors.size +
    sources.size + (minImportance !== "" ? 1 : 0) + (minConfidence !== "" ? 1 : 0);

  const params = useMemo(() => {
    const query = {
      start: range.start,
      end: range.end,
      sort,
      direction,
      page,
      page_size: 25,
    };
    if (search) query.search = search;
    if (countries.size) query.countries = [...countries].join(",");
    if (regions.size) query.regions = [...regions].join(",");
    if (categories.size) query.categories = [...categories].join(",");
    if (actors.size) query.actors = [...actors].join(",");
    if (sources.size) query.sources = [...sources].join(",");
    if (minImportance !== "") query.min_importance = Number(minImportance);
    if (minConfidence !== "") query.min_confidence = Number(minConfidence);
    return query;
  }, [range, search, countries, regions, categories, actors, sources, minImportance, minConfidence, sort, direction, page]);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError("");
    try {
      const result = await getHistoricalExplore(params);
      if (request !== requestRef.current) return;
      setData(result);
    } catch (caught) {
      if (request !== requestRef.current) return;
      console.error(caught);
      setError("Historical intelligence could not be loaded. Check that FastAPI is running.");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [params]);

  useEffect(() => { load(); }, [load]);

  // Period comparison honours the date range; it accepts a single
  // country/category scope, so it is only shown when the active filters
  // fit that contract — otherwise the card explains itself instead of
  // silently comparing a different scope.
  const comparisonScope = useMemo(() => {
    if (search || regions.size || actors.size || sources.size || minImportance !== "" || minConfidence !== "") return null;
    if (countries.size > 1 || categories.size > 1) return null;
    return {
      country: countries.size ? [...countries][0] : undefined,
      category: categories.size ? [...categories][0] : undefined,
    };
  }, [search, regions, actors, sources, minImportance, minConfidence, countries, categories]);

  useEffect(() => {
    if (!comparisonScope) {
      setComparison(null);
      return;
    }
    let cancelled = false;
    const startMs = new Date(range.start).getTime();
    const endMs = new Date(range.end).getTime();
    const previous = {
      start: new Date(startMs - (endMs - startMs)).toISOString(),
      end: range.start,
    };
    compareHistoricalPeriods(previous, { start: range.start, end: range.end }, comparisonScope)
      .then((result) => { if (!cancelled) setComparison(result); })
      .catch(() => { if (!cancelled) setComparison(null); });
    return () => { cancelled = true; };
  }, [range, comparisonScope]);

  const summary = data?.statistics?.summary || {};
  const facets = data?.facets || {};
  const actorName = useMemo(() => {
    const map = new Map();
    (facets.actors || []).forEach((actor) => map.set(actor.id, actor.name));
    return map;
  }, [facets.actors]);

  const chips = [];
  if (search) chips.push({ key: "search", label: `Search: “${search}”`, clear: () => { setSearch(""); setSearchInput(""); setPage(1); } });
  countries.forEach((code) => chips.push({ key: `c-${code}`, label: `Country: ${code}`, clear: () => { toggle(setCountries)(code); setPage(1); } }));
  regions.forEach((name) => chips.push({ key: `r-${name}`, label: `Region: ${name}`, clear: () => { toggle(setRegions)(name); setPage(1); } }));
  categories.forEach((cat) => chips.push({ key: `cat-${cat}`, label: `Category: ${formatCategory(cat)}`, clear: () => { toggle(setCategories)(cat); setPage(1); } }));
  actors.forEach((id) => chips.push({ key: `a-${id}`, label: `Actor: ${actorName.get(id) || `#${id}`}`, clear: () => { toggle(setActors)(id); setPage(1); } }));
  sources.forEach((name) => chips.push({ key: `s-${name}`, label: `Source: ${name}`, clear: () => { toggle(setSources)(name); setPage(1); } }));
  if (minImportance !== "") chips.push({ key: "mi", label: `Importance ≥ ${minImportance}`, clear: () => { setMinImportance(""); setPage(1); } });
  if (minConfidence !== "") chips.push({ key: "mc", label: `Confidence ≥ ${Math.round(Number(minConfidence) * 100)}%`, clear: () => { setMinConfidence(""); setPage(1); } });

  return (
    <section className="hx-dashboard">
      <header className="hx-header">
        <button type="button" className="hx-back" onClick={onBack}>← Back</button>
        <div className="hx-title">
          <p className="eyebrow">HISTORICAL INTELLIGENCE</p>
          <h1>Historical Event Explorer</h1>
          <p className="hx-subtitle">
            Explore recorded events by when they occurred. Statistics, charts and results
            all share the filters below.
          </p>
        </div>
      </header>

      <AnalyseTabs active="historical" onNavigate={onNavigate} />

      <div className="hx-filterbar" role="region" aria-label="Historical filters">
        <div className="hx-row">
          <div className="hx-presets" role="group" aria-label="Date range">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={preset === item.id}
                className={preset === item.id ? "active" : ""}
                onClick={() => selectPreset(item)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={preset === "custom"}
              className={preset === "custom" ? "active" : ""}
              onClick={() => { setPreset("custom"); }}
            >
              Custom
            </button>
          </div>

          <form
            className="hx-search"
            onSubmit={(event) => {
              event.preventDefault();
              setSearch(searchInput.trim());
              setPage(1);
            }}
          >
            <label className="sr-only" htmlFor="hx-search-input">Search historical events</label>
            <input
              id="hx-search-input"
              type="search"
              placeholder="Search titles, places, actors, articles…"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
            />
            <button type="submit">Search</button>
            {search && (
              <button type="button" onClick={() => { setSearch(""); setSearchInput(""); setPage(1); }}>
                Clear search
              </button>
            )}
          </form>

          <div className="hx-sort">
            <label htmlFor="hx-sort">Sort</label>
            <select
              id="hx-sort"
              value={sort}
              onChange={(event) => { setSort(event.target.value); setPage(1); }}
            >
              {SORTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <button
              type="button"
              title="Toggle sort direction"
              onClick={() => { setDirection(direction === "desc" ? "asc" : "desc"); setPage(1); }}
            >
              {direction === "desc" ? "Descending ↓" : "Ascending ↑"}
            </button>
          </div>

          <button
            type="button"
            className="hx-filters-toggle"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}
          </button>
        </div>

        {preset === "custom" && (
          <div className="hx-custom">
            <label>
              Start date
              <input
                type="date"
                value={customStart}
                max={customEnd || undefined}
                onChange={(event) => setCustomStart(event.target.value)}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                value={customEnd}
                min={customStart || undefined}
                onChange={(event) => setCustomEnd(event.target.value)}
              />
            </label>
            <button type="button" className="hx-apply" onClick={applyCustom}>Apply range</button>
            <button
              type="button"
              onClick={() => {
                setCustomStart("");
                setCustomEnd("");
                setCustomError("");
                selectPreset(PRESETS[1]);
              }}
            >
              Reset
            </button>
            {customError && <p className="hx-error" role="alert">{customError}</p>}
            <p className="hx-muted">Dates are UTC calendar days; the end date is included in full.</p>
          </div>
        )}

        {filtersOpen && (
          <div className="hx-facets">
            <FacetGroup
              title="Countries"
              searchable
              items={(facets.countries || []).map((row) => ({ value: row.code, count: row.count }))}
              selected={countries}
              onToggle={(value) => { toggle(setCountries)(value); setPage(1); }}
              renderLabel={(item) => (facets.countries.find((row) => row.code === item.value)?.name || item.value)}
            />
            <FacetGroup
              title="Regions"
              items={(facets.regions || []).map((name) => ({ value: name, count: "" }))}
              selected={regions}
              onToggle={(value) => { toggle(setRegions)(value); setPage(1); }}
              renderLabel={(item) => item.value}
            />
            <FacetGroup
              title="Categories"
              items={(facets.categories || []).map((row) => ({ value: row.category, count: row.count }))}
              selected={categories}
              onToggle={(value) => { toggle(setCategories)(value); setPage(1); }}
              renderLabel={(item) => formatCategory(item.value)}
            />
            <FacetGroup
              title="Actors"
              searchable
              searchPlaceholder="Search actors…"
              items={(facets.actors || []).map((row) => ({ value: row.id, count: row.count }))}
              selected={actors}
              onToggle={(value) => { toggle(setActors)(value); setPage(1); }}
              renderLabel={(item) => actorName.get(item.value) || `#${item.value}`}
            />
            <FacetGroup
              title="Sources"
              items={(facets.sources || []).map((row) => ({ value: row.source, count: row.count }))}
              selected={sources}
              onToggle={(value) => { toggle(setSources)(value); setPage(1); }}
              renderLabel={(item) => item.value}
            />
            <fieldset className="hx-facet">
              <legend>Scores</legend>
              <label className="hx-field">
                <span>Minimum importance (0–10)</span>
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="1"
                  value={minImportance}
                  placeholder="Any"
                  onChange={(event) => { setMinImportance(event.target.value); setPage(1); }}
                />
              </label>
              <label className="hx-field">
                <span>Minimum confidence</span>
                <select
                  value={minConfidence}
                  onChange={(event) => { setMinConfidence(event.target.value); setPage(1); }}
                >
                  <option value="">Any (incl. unscored)</option>
                  <option value="0.25">≥ 25%</option>
                  <option value="0.5">≥ 50%</option>
                  <option value="0.75">≥ 75%</option>
                </select>
              </label>
              <p className="hx-muted">
                Confidence is shown only where it was scored. A minimum-confidence filter
                excludes unscored events rather than treating them as zero.
              </p>
            </fieldset>
          </div>
        )}

        <div className="hx-scope-line">
          <span role="status">
            {range.label} · {dayLabel(range.start)} – {dayLabel(range.displayEnd || range.end)} (UTC)
            {data && <> · {data.total} matching events</>}
          </span>
          {data?.data_quality?.events_without_occurrence_time > 0 && (
            <span className="hx-muted">
              {data.data_quality.events_without_occurrence_time} stored events have no occurrence
              time and are excluded from historical windows.
            </span>
          )}
        </div>

        {chips.length > 0 && (
          <div className="hx-chips" aria-label="Active filters">
            {chips.map((chip) => (
              <span key={chip.key} className="hx-chip">
                {chip.label}
                <button type="button" aria-label={`Remove filter ${chip.label}`} onClick={chip.clear}>×</button>
              </span>
            ))}
            <button type="button" className="hx-clear-all" onClick={clearFilters}>Clear all filters</button>
          </div>
        )}
      </div>

      {error && <ErrorState error={error} onRetry={load} title="Historical intelligence unavailable" />}

      {!error && loading && !data ? (
        <Loading label="Loading historical intelligence" />
      ) : !error && data ? (
        <>
          <div className="hx-kpis">
            {[
              ["Events", summary.events ?? 0],
              ["Articles", summary.articles ?? 0],
              ["Major events", summary.major_events ?? 0],
              ["Countries", summary.countries ?? 0],
              ["Avg importance", summary.average_importance == null ? "not assessed" : Number(summary.average_importance).toFixed(2)],
              ["Avg confidence", summary.average_confidence == null ? "not assessed" : `${Math.round(summary.average_confidence * 100)}%`],
            ].map(([label, value]) => (
              <div className="hx-kpi" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
                {label === "Avg confidence" && summary.average_confidence != null && (
                  <span className="hx-kpi-hint">scored for {Math.round((summary.confidence_coverage || 0) * 100)}% of events</span>
                )}
                {label === "Major events" && <span className="hx-kpi-hint">importance ≥ 8</span>}
              </div>
            ))}
          </div>

          <div className="hx-grid">
            <Panel title="Event activity" eyebrow="DAILY · SAME FILTERS">
              <TrendChart trend={data.trend || []} onFocusDay={focusDay} />
            </Panel>
            <Panel title="What changed?" eyebrow="VS PREVIOUS PERIOD">
              {comparison ? (
                <>
                  <div className="hx-change">
                    <strong>{comparison.summary.events_change >= 0 ? "+" : ""}{comparison.summary.events_change}</strong>
                    <span>events</span>
                    <strong>{comparison.summary.articles_change >= 0 ? "+" : ""}{comparison.summary.articles_change}</strong>
                    <span>articles</span>
                  </div>
                  <p className="hx-muted">
                    Recorded activity only — a change in collected records is not, by itself,
                    evidence that the real-world situation changed.
                  </p>
                  <ul className="hx-list">
                    {(comparison.category_changes || []).slice(0, 6).map((item) => (
                      <li key={item.key}><span>{formatCategory(item.key)}</span><b>{item.before} → {item.after}</b></li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="hx-muted">
                  Period comparison is available for a single country or category scope.
                  Adjust the filters to see it here.
                </p>
              )}
            </Panel>
          </div>

          <div className="hx-legend" aria-label="How to read the charts on this page">
            <span><i className="hx-swatch" aria-hidden="true" /> Bar length = count under the filters above</span>
            <span>Every chart and result on this page shares the same date range, search and filters — change a filter and all of them update together.</span>
          </div>

          <div className="hx-grid">
            <Panel title="Category distribution" eyebrow="SAME FILTERS">
              {(data.facets?.categories || []).length ? (
                <ul className="hx-bars">
                  {data.facets.categories.slice(0, 10).map((item) => {
                    const max = Math.max(...data.facets.categories.map((row) => row.count), 1);
                    return (
                      <li key={item.category}>
                        <span>{formatCategory(item.category)}</span>
                        <i style={{ width: `${Math.max(3, (item.count / max) * 100)}%` }} />
                        <b>{item.count}</b>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty title="No categories">No categorised events in this scope.</Empty>
              )}
            </Panel>
            <Panel title="Country distribution" eyebrow="SAME FILTERS">
              {(data.facets?.countries || []).length ? (
                <ul className="hx-list">
                  {data.facets.countries.slice(0, 10).map((item) => (
                    <li key={item.code}><span>{item.name || item.code}</span><b>{item.count}</b></li>
                  ))}
                </ul>
              ) : (
                <Empty title="No countries">No located events in this scope.</Empty>
              )}
            </Panel>
          </div>

          <Panel
            title="Historical events"
            eyebrow={`${data.total} RESULTS · PAGE ${data.page} OF ${Math.max(data.total_pages, 1)}`}
            className="hx-results"
          >
            {loading && <p className="hx-muted" role="status">Updating results…</p>}
            {data.items.length === 0 ? (
              <Empty title="No events match this scope">
                Nothing was recorded
                {search && <> matching “{search}”</>}
                {activeFilterCount > 0 && <> with the active filters</>}
                {" "}between {dayLabel(range.start)} and {dayLabel(range.end)}.
                <div>
                  <button type="button" className="hx-clear-all" onClick={clearFilters}>Clear all filters</button>
                </div>
              </Empty>
            ) : (
              <>
                <ul className="hx-events">
                  {data.items.map((event) => (
                    <li key={event.id} className="hx-event">
                      <div className="hx-event-main">
                        {onOpenEvent ? (
                          <button type="button" className="hx-event-title" onClick={() => onOpenEvent(event)}>
                            {event.title}
                          </button>
                        ) : (
                          <span className="hx-event-title-static">{event.title}</span>
                        )}
                        <p className="hx-event-meta">
                          {event.occurred_at ? formatDateTime(event.occurred_at) : "Occurrence time unknown"}
                          {event.occurred_at_precision && event.occurred_at_precision !== "timestamp" && (
                            <> · precision: {event.occurred_at_precision}</>
                          )}
                          {" · "}
                          {event.country || "Country unresolved"}
                          {event.location_text ? ` · ${event.location_text}` : ""}
                        </p>
                        {event.summary && <p className="hx-event-summary">{event.summary}</p>}
                        <p className="hx-event-sources">
                          {event.reporting_volume} article{event.reporting_volume === 1 ? "" : "s"}
                          {event.sources?.length ? <> · {event.sources.join(", ")}</> : " · source unattributed"}
                        </p>
                      </div>
                      <div className="hx-event-scores">
                        <Badge>{formatCategory(event.category)}</Badge>
                        <span>
                          Importance{" "}
                          <strong>{event.importance == null ? "not assessed" : `${event.importance}/10`}</strong>
                        </span>
                        <span>
                          Confidence{" "}
                          <strong>{event.confidence == null ? "not assessed" : `${Math.round(event.confidence * 100)}%`}</strong>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="hx-pagination">
                  <button
                    type="button"
                    disabled={data.page <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    ← Previous
                  </button>
                  <span role="status">
                    Page {data.page} of {Math.max(data.total_pages, 1)} · {data.total} results
                  </span>
                  <button
                    type="button"
                    disabled={data.page >= data.total_pages}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    Next →
                  </button>
                </div>
              </>
            )}
          </Panel>
        </>
      ) : null}
    </section>
  );
}

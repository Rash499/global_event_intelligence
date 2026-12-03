/**
 * Map primitives: the world canvas, markers, clusters, heat, and the floating
 * chrome that sits over the map. Shared by every workspace state so the nine
 * states differ in *content*, never in construction.
 */
import { TOKENS as T } from "./theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, line, textWidth } from "./svgkit.js";
import { countryPaths, graticule, project } from "./world.js";
import { SEVERITY_LABEL } from "./data/sampleEvents.js";

export const SEV_COLOUR = (s) =>
  s === null || s === undefined
    ? T.colour.sevUnassessed
    : s >= 8.5
      ? T.colour.sevCritical
      : s >= 6.5
        ? T.colour.sevHigh
        : s >= 4.5
          ? T.colour.sevModerate
          : s >= 2.5
            ? T.colour.sevLow
            : T.colour.sevMinimal;

// ---------------------------------------------------------------------------
// World canvas
// ---------------------------------------------------------------------------

/**
 * Draws graticule, land, optional heat shading and borders.
 * `box` is the viewport rectangle; pass a lon0/lat0/span to zoom.
 */
export function worldCanvas(box, { heat = {}, showBorders = true, graticuleStep = 20, dim = 1 } = {}) {
  const parts = [];
  parts.push(rect(box.x, box.y, box.w, box.h, { fill: "#040A12" }));

  // Graticule is clipped to the viewport in the geometry itself. Line
  // endpoints thousands of pixels outside the box broke the rasteriser's
  // bounding box, and a frame clip alone does not bound the geometry.
  for (const l of clippedGraticule(box, graticuleStep)) {
    parts.push(line(l.x1, l.y1, l.x2, l.y2, { stroke: "#0C1A28", "stroke-width": 0.6, opacity: 0.85 }));
  }

  // One path per country, not one merged path. A merged fill of 170 rings is
  // self-intersecting at the clip edges and its bounding-box pass degenerates;
  // per-country paths are also far easier to edit in Figma.
  const countries = countryPaths(box, { minArea: box.span ? 3 : 8 });
  parts.push(
    g(
      { name: "Land" },
      countries.map((c) => ({
        tag: "path",
        d: c.d,
        fill: "#12222F",
        stroke: showBorders ? "#1E3A4F" : "none",
        "stroke-width": showBorders ? 0.6 : 0,
        opacity: dim,
      }))
    )
  );

  const heated = countries.filter((c) => heat[c.iso]);
  if (heated.length) {
    parts.push(
      g({}, heated.map((c) => ({
        tag: "path",
        d: c.d,
        fill: SEV_COLOUR(heat[c.iso] * 10),
        opacity: heat[c.iso] * 0.16 * dim,
        stroke: SEV_COLOUR(heat[c.iso] * 10),
        "stroke-width": 0.6,
        "stroke-opacity": 0.3,
      })))
    );
  }

  // Borders on top so shading never erases the geography.
  parts.push(
    g(
      { name: "Borders" },
      countries.map((c) => ({
        tag: "path",
        d: c.d,
        fill: "none",
        stroke: "#33597A",
        "stroke-width": 0.55,
        opacity: 0.7 * dim,
      }))
    )
  );

  return g({}, parts);
}

/**
 * Graticule lines intersected with the viewport. Meridians span every latitude,
 * so at a regional zoom their endpoints land far outside the frame; clipping
 * them here keeps every coordinate inside the visible box.
 */
function clippedGraticule(box, step) {
  const out = [];
  const keep = (line) => {
    // Liang–Barsky style segment/rect intersection in parameter space.
    const dx = line.x2 - line.x1;
    const dy = line.y2 - line.y1;
    let t0 = 0;
    let t1 = 1;
    const clip = (p, q) => {
      if (Math.abs(p) < 1e-9) return q >= 0;
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    };
    if (!clip(-dx, line.x1 - box.x)) return null;
    if (!clip(dx, box.x + box.w - line.x1)) return null;
    if (!clip(-dy, line.y1 - box.y)) return null;
    if (!clip(dy, box.y + box.h - line.y1)) return null;
    const r = (v) => Math.round(v * 10) / 10;
    return {
      x1: r(line.x1 + t0 * dx),
      y1: r(line.y1 + t0 * dy),
      x2: r(line.x1 + t1 * dx),
      y2: r(line.y1 + t1 * dy),
    };
  };
  for (const l of graticule(box, { step })) {
    const c = keep(l);
    if (c) out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Markers
// ---------------------------------------------------------------------------

/**
 * Event marker. Size = importance, colour = severity band, and the *shape*
 * encodes "single source" (hollow ring) so a lone unconfirmed report never
 * reads the same as corroborated intelligence.
 */
export function marker(ev, box, { selected = false, muted = false, scale = 1 } = {}) {
  const [x, y] = project(ev.lon, ev.lat, box);
  const colour = SEV_COLOUR(ev.sev);
  const r = (2.4 + (ev.sev - 3) * 0.5) * scale;
  const parts = [];
  const a = muted ? 0.32 : 1;

  if (!muted) {
    parts.push(circle(x, y, r * 4.4, { fill: colour, opacity: 0.05 }));
    parts.push(circle(x, y, r * 2.2, { fill: colour, opacity: 0.09 }));
  }
  if (selected) {
    parts.push(circle(x, y, r + 11, { fill: "none", stroke: colour, "stroke-width": 0.8, opacity: 0.22 * a }));
    parts.push(circle(x, y, r + 6, { fill: "none", stroke: colour, "stroke-width": 1, opacity: 0.5 * a }));
  }
  // Single-source events are a hollow ring: never a solid dot.
  if (ev.evidence === "single") {
    parts.push(circle(x, y, r, { fill: "#040A12", opacity: a, stroke: colour, "stroke-width": 1.4 }));
  } else {
    parts.push(circle(x, y, r, { fill: colour, opacity: a }));
    parts.push(circle(x - r * 0.3, y - r * 0.3, r * 0.3, { fill: "#FFFFFF", opacity: 0.3 * a }));
  }
  return { node: g({}, parts), x, y, r, colour };
}

/** Cluster disc: count is always spelled out, never implied by radius alone. */
export function clusterMarker(cl, box, { selected = false } = {}) {
  const [x, y] = project(cl.lon, cl.lat, box);
  const colour = SEV_COLOUR(cl.sev);
  const r = 13 + Math.min(6, cl.count * 1.1);
  const label = String(cl.count);
  const w = Math.max(18, textWidth(label, { size: 11, weight: 600 }) + 10);
  return g({}, [
    circle(x, y, r + 5, { fill: colour, opacity: 0.06 }),
    circle(x, y, r, { fill: "rgba(8,18,30,0.86)", stroke: colour, "stroke-width": selected ? 2 : 1.2 }),
    circle(x, y, r - 3.5, { fill: "none", stroke: colour, "stroke-width": 0.6, opacity: 0.35 }),
    text(label, x, y + 3.8, { size: 11, weight: 600, fill: "#FFFFFF", anchor: "middle", family: "IBM Plex Mono" }),
    // A 90° severity arc: shape *and* colour, so the band is readable without
    // relying on hue, and without a text label on every cluster.
    {
      tag: "path",
      d: arcPath(x, y, r - 1.6, -90, -90 + 90 * Math.min(1, cl.sev / 10)),
      fill: "none",
      stroke: colour,
      "stroke-width": 2,
      "stroke-linecap": "round",
    },
  ]);
}

/**
 * Circular arc from `a0` to `a1` degrees, emitted as cubic Béziers.
 *
 * Figma's vectorPaths parser accepts M/L/C/Q/Z and rejects SVG arc commands,
 * so the generator never emits `A`. Each 90° span becomes one cubic segment.
 */
function arcPath(cx, cy, r, a0, a1) {
  const rad = (d) => (d * Math.PI) / 180;
  const delta = a1 - a0;
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 90));
  const step = delta / steps;
  const k = ((4 / 3) * Math.tan(rad(step) / 4)).toFixed(4);
  const pt = (a) => [cx + r * Math.cos(rad(a)), cy + r * Math.sin(rad(a))];
  const tan = (a) => [-Math.sin(rad(a)), Math.cos(rad(a))];
  let [x, y] = pt(a0);
  let d = `M${x.toFixed(2)} ${y.toFixed(2)}`;
  for (let i = 0; i < steps; i += 1) {
    const t0 = a0 + i * step;
    const t1 = t0 + step;
    const [sx, sy] = pt(t0);
    const [ex, ey] = pt(t1);
    const [dx0, dy0] = tan(t0);
    const [dx1, dy1] = tan(t1);
    d +=
      `C${(sx + k * r * dx0).toFixed(2)} ${(sy + k * r * dy0).toFixed(2)} ` +
      `${(ex - k * r * dx1).toFixed(2)} ${(ey - k * r * dy1).toFixed(2)} ` +
      `${ex.toFixed(2)} ${ey.toFixed(2)}`;
  }
  return d;
}

/** Heat layer toggle: soft radial discs sized by severity. */
export function heatLayer(events, box) {
  return g(
    {},
    events.map((ev) => {
      const [x, y] = project(ev.lon, ev.lat, box);
      return circle(x, y, 16 + ev.sev * 2.2, { fill: SEV_COLOUR(ev.sev), opacity: 0.05 });
    })
  );
}

// ---------------------------------------------------------------------------
// Floating chrome over the map
// ---------------------------------------------------------------------------

/** Top-left toolbar: dimension toggle, zoom, layer, fit, fullscreen. */
export function mapToolbar(x, y, { fullscreen = false, layersOpen = false, activeLayer = "severity" } = {}) {
  const parts = [];
  const w = 300;
  parts.push(rect(x, y, w, 36, { rx: 9, fill: "rgba(9,20,32,0.96)", stroke: T.colour.lineStrong, "stroke-width": 1 }));

  // 3D / 2D segmented control
  parts.push(rect(x + 34, y + 4, 32, 28, { rx: 6, fill: T.colour.raised }));
  parts.push(text("3D", x + 20, y + 22, { size: 10.5, weight: 600, fill: T.colour.textTertiary, anchor: "middle" }));
  parts.push(text("2D", x + 50, y + 22, { size: 10.5, weight: 600, fill: T.colour.accent, anchor: "middle" }));

  let tx = x + 76;
  parts.push(rect(tx - 4, y + 8, 1, 20, { fill: T.colour.line }));
  for (const t of ["plus", "minus", "reset"]) {
    parts.push(icon(t, tx + 6, y + 10, { size: 16, colour: T.colour.textSecondary }));
    tx += 28;
  }
  parts.push(rect(tx - 4, y + 8, 1, 20, { fill: T.colour.line }));

  // Layers (active when the panel is open)
  parts.push(rect(tx, y + 4, 30, 28, { rx: 6, fill: layersOpen ? T.colour.accentSoft : "none" }));
  parts.push(icon("layers", tx + 7, y + 10, { size: 16, colour: layersOpen ? T.colour.accent : T.colour.textSecondary }));
  // Fit to window
  parts.push(icon("nodes", tx + 37, y + 10, { size: 16, colour: T.colour.textSecondary }));
  // Fullscreen toggle
  parts.push(icon("expand", tx + 67, y + 10, { size: 16, colour: fullscreen ? T.colour.accent : T.colour.textSecondary }));
  parts.push(text(fullscreen ? "Exit" : "Full", tx + 86, y + 22, { size: 9.5, weight: 500, fill: fullscreen ? T.colour.accent : T.colour.textTertiary }));
  return g({}, parts);
}

/** Severity legend. Each row has a swatch AND the band name spelled out. */
export function legend(x, y, { layersOpen = false, w = 186 } = {}) {
  const rows = [
    ["Critical", "8.5+", T.colour.sevCritical],
    ["High", "6.5 – 8.4", T.colour.sevHigh],
    ["Moderate", "4.5 – 6.4", T.colour.sevModerate],
    ["Low", "2.5 – 4.4", T.colour.sevLow],
    ["Minimal", "< 2.5", T.colour.sevMinimal],
  ];
  const h = 34 + rows.length * 17 + 74;
  const parts = [
    rect(x, y, w, h, { rx: 9, fill: "rgba(9,20,32,0.96)", stroke: T.colour.lineStrong, "stroke-width": 1 }),
    eyebrow("SEVERITY", x + 13, y + 20),
  ];
  rows.forEach(([name, range, colour], i) => {
    const ly = y + 39 + i * 17;
    parts.push(circle(x + 17, ly - 3.5, 3.6, { fill: colour }));
    parts.push(text(name, x + 28, ly, { size: 10.5, weight: 500, fill: T.colour.textSecondary }));
    parts.push(text(range, x + w - 13, ly, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
  });
  const sy = y + 39 + rows.length * 17 + 8;
  parts.push(rule(x + 13, sy - 10, w - 26));
  parts.push(circle(x + 17, sy - 3, 3.2, { fill: "none", stroke: T.colour.textSecondary, "stroke-width": 1.3 }));
  parts.push(text("Ring = single source", x + 28, sy, { size: 9, fill: T.colour.textTertiary }));
  parts.push(text("Size = importance", x + 13, sy + 15, { size: 9, fill: T.colour.textTertiary }));
  parts.push(text("Arc = severity band", x + 13, sy + 29, { size: 9, fill: T.colour.textTertiary }));
  parts.push(rule(x + 13, sy + 40, w - 26));
  parts.push(text("Sample data", x + 13, sy + 55, { size: 9, weight: 600, fill: "#5A7186" }));
  return g({}, parts);
}

/** Layer controls panel — the real toggles, with state. */
export function layerPanel(x, y, w, { layers = [], title = "Map layers" } = {}) {
  const rows = layers.length ? layers : [
    { label: "Geographic borders", on: true, note: "ADM0" },
    { label: "Severity shading", on: true, note: "heat" },
    { label: "Event clusters", on: true, note: "auto" },
    { label: "Source density", on: false, note: "T1–T3" },
    { label: "Infrastructure", on: false, note: "ports, grid" },
    { label: "Airspace closures", on: false, note: "NOTAM" },
  ];
  const h = 40 + rows.length * 32 + 42;
  const parts = [
    rect(x, y, w, h, { rx: 10, fill: "rgba(9,20,32,0.97)", stroke: T.colour.lineStrong, "stroke-width": 1 }),
    text(title, x + 14, y + 22, { size: 11.5, weight: 600, fill: T.colour.textPrimary }),
    icon("close", x + w - 26, y + 11, { size: 13, colour: T.colour.textTertiary }),
    rule(x + 14, y + 32, w - 28),
  ];
  rows.forEach((row, i) => {
    const ry = y + 50 + i * 32;
    const trackX = x + w - 46;
    parts.push(rect(trackX, ry - 8, 30, 16, { rx: 8, fill: row.on ? T.colour.accent : T.colour.overlay, stroke: row.on ? T.colour.accent : T.colour.lineStrong, "stroke-width": 1 }));
    parts.push(circle(trackX + (row.on ? 22 : 8), ry, 5.6, { fill: row.on ? T.colour.textInverse : T.colour.textTertiary }));
    parts.push(text(row.label, x + 14, ry - 3, { size: 10.5, weight: 500, fill: row.on ? T.colour.textPrimary : T.colour.textSecondary }));
    parts.push(text(row.on ? "On · " + row.note : "Off · " + row.note, x + 14, ry + 9, { size: 8.5, fill: T.colour.textTertiary }));
  });
  parts.push(rule(x + 14, y + h - 34, w - 28));
  parts.push(text("Layers apply to the current view only", x + 14, y + h - 18, { size: 8.5, fill: "#5A7186" }));
  return g({}, parts);
}

/** Event callout pinned to a marker: band, title, and evidence provenance. */
export function callout(sx, sy, ev, { w = 262 } = {}) {
  const colour = SEV_COLOUR(ev.sev);
  const x = sx + 24;
  const y = sy - 52;
  const h = 74;
  return g({}, [
    { tag: "path", d: `M${sx + 7} ${sy - 5}L${x} ${y + 34}`, stroke: "#FFFFFF", "stroke-width": 0.8, opacity: 0.3, fill: "none" },
    rect(x, y, w, h, { rx: 9, fill: "#0C1926", stroke: "rgba(255,255,255,0.18)", "stroke-width": 1 }),
    rect(x, y, 3, h, { rx: 1.5, fill: colour }),
    text(`${SEVERITY_LABEL(ev.sev).toUpperCase()} · ${ev.sev.toFixed(1)}`, x + 14, y + 19, { size: 9, weight: 700, ls: 0.9, fill: colour }),
    text(ev.title, x + 14, y + 35, { size: 11.5, weight: 600, fill: T.colour.textPrimary }),
    text(`${ev.src} sources · ${ev.age} ago · ${Math.round(ev.conf * 100)}% confidence`, x + 14, y + 50, { size: 9.5, fill: T.colour.textTertiary }),
    text(ev.evidence === "single" ? "UNCONFIRMED · single source" : ev.evidence === "reported" ? "REPORTED · not officially confirmed" : "CORROBORATED · official + independent", x + 14, y + 65, { size: 8.5, weight: 500, fill: ev.evidence === "single" ? T.colour.stateWarn : T.colour.textTertiary }),
  ]);
}

/** Compass + scale bar: honest orientation furniture. */
export function scaleFurniture(x, y, w, spanDeg, boxW) {
  // km per pixel from the viewport, so the bar measures its own width.
  const km = boxW ? Math.round((w / boxW) * spanDeg * 111.32) : Math.round(spanDeg * 111.32);
  return g({}, [
    text("N", x, y - 10, { size: 9, weight: 700, ls: 1, fill: T.colour.textTertiary, anchor: "middle" }),
    { tag: "path", d: `M${x} ${y - 22}l4 9h-8Z`, fill: T.colour.textTertiary },
    rule(x + 18, y, w, T.colour.lineStrong),
    rect(x + 18, y - 3, 1, 6, { fill: T.colour.lineStrong }),
    rect(x + 18 + w, y - 3, 1, 6, { fill: T.colour.lineStrong }),
    text(`~${km.toLocaleString("en-US")} km`, x + 18 + w / 2, y + 14, { size: 8.5, fill: T.colour.textTertiary, anchor: "middle", family: "IBM Plex Mono" }),
  ]);
}

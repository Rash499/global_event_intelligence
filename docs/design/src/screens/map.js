/**
 * Screen 1 — GEOINT Workspace (Global Map).
 *
 * Mirrors components/workspace/MapView.jsx: compact filter bar, map canvas
 * with floating toolbar + legend, live timeline, events drawer below, and the
 * 360px intelligence panel on the right.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, meter, path, line, textWidth } from "../svgkit.js";
import { appShell, workspaceHeader, navigationRail, RAIL, HEADER } from "../chrome.js";
import { countryPaths, graticule, project } from "../world.js";
import { button, chip, panel, statTile, scoreRow, sectionLabel, liveDot, divider } from "../components.js";

export const MAP_W = 1512;
export const MAP_H = 982;

const INTEL_W = 360;
const DRAWER_H = 228;

const EVENTS = [
  { lon: 30.5, lat: 50.4, sev: 9.1, name: "Kyiv", mag: 7 },
  { lon: 34.8, lat: 32.1, sev: 8.7, name: "Gaza", mag: 6.5 },
  { lon: 51.4, lat: 35.7, sev: 7.4, name: "Tehran", mag: 5 },
  { lon: 39.2, lat: 21.5, sev: 6.8, name: "Jeddah", mag: 4.5 },
  { lon: 49.0, lat: 15.5, sev: 6.3, name: "Yemen", mag: 4 },
  { lon: 38.7, lat: 9.0, sev: 7.9, name: "Addis", mag: 5.5 },
  { lon: 31.2, lat: 30.0, sev: 5.6, name: "Cairo", mag: 3.5 },
  { lon: -74.1, lat: 4.7, sev: 6.1, name: "Bogotá", mag: 4 },
  { lon: -77.0, lat: -12.0, sev: 5.2, name: "Lima", mag: 3.5 },
  { lon: 121.5, lat: 31.2, sev: 6.6, name: "Shanghai", mag: 4.5 },
  { lon: 139.7, lat: 35.7, sev: 5.9, name: "Tokyo", mag: 3.5 },
  { lon: 77.2, lat: 28.6, sev: 5.4, name: "Delhi", mag: 3.5 },
  { lon: 28.0, lat: -26.2, sev: 6.0, name: "Johannesburg", mag: 4 },
  { lon: -46.6, lat: -23.5, sev: 5.0, name: "São Paulo", mag: 3.5 },
  { lon: 3.4, lat: 6.5, sev: 6.9, name: "Lagos", mag: 4.5 },
  { lon: 103.8, lat: 1.35, sev: 4.2, name: "Singapore", mag: 3 },
  { lon: -0.13, lat: 51.5, sev: 4.6, name: "London", mag: 3 },
  { lon: 13.4, lat: 52.5, sev: 4.0, name: "Berlin", mag: 3 },
  { lon: -118.2, lat: 34.05, sev: 5.1, name: "Los Angeles", mag: 3 },
  { lon: 72.8, lat: 19.1, sev: 5.8, name: "Mumbai", mag: 3.5 },
  { lon: 106.8, lat: -6.2, sev: 5.5, name: "Jakarta", mag: 3.5 },
  { lon: 118.2, lat: 14.6, sev: 5.7, name: "Philippines", mag: 3.5 },
  { lon: -99.1, lat: 19.4, sev: 5.3, name: "Mexico City", mag: 3.5 },
  { lon: 44.4, lat: 33.3, sev: 8.2, name: "Baghdad", mag: 6 },
];

const SEV_COLOUR = (s) =>
  s >= 8.5 ? T.colour.sevCritical : s >= 6.5 ? T.colour.sevHigh : s >= 4.5 ? T.colour.sevModerate : s >= 2.5 ? T.colour.sevLow : T.colour.sevMinimal;

export function mapScreen() {
  const W = MAP_W;
  const H = MAP_H;
  const mainX = RAIL;
  const mainY = HEADER;
  const intelX = W - INTEL_W;
  const mapX = mainX;
  const mapY = mainY + 104;
  const mapW = intelX - mainX;
  const mapH = H - mapY - 52 - DRAWER_H;

  const box = { x: mapX + 8, y: mapY + 4, w: mapW - 16, h: mapH - 8 };

  const parts = [appShell(W, H, { activeId: "map" })];

  /* ---------------- Filter bar ---------------- */
  const fbY = mainY + 14;
  const titleStyle = { size: 19, weight: 600, ls: -0.3 };
  const titleW = textWidth("Global map", titleStyle);

  parts.push(eyebrow("GEOINT WORKSPACE", mainX + 20, fbY + 10));
  parts.push(text("Global map", mainX + 20, fbY + 36, { ...titleStyle, fill: T.colour.textPrimary }));
  parts.push(liveDot(mainX + 20 + titleW + 14, fbY + 31, T.colour.stateOk, "LIVE"));

  const subStyle = { size: 11 };
  const subX = mainX + 20 + titleW + 92;
  parts.push(rect(subX - 16, fbY + 22, 1, 15, { fill: T.colour.line }));
  parts.push(text("2,418 active events  ·  96 countries  ·  window 24h", subX, fbY + 33, {
    ...subStyle,
    fill: T.colour.textTertiary,
  }));

  // Right-hand controls
  let cx = mapW - 20;
  cx -= 80;
  parts.push(button("Refresh", mainX + cx, fbY + 17, { w: 80, variant: "secondary", h: 32 }));
  cx -= 148;
  parts.push(button("Open in Explorer", mainX + cx, fbY + 17, { w: 140, variant: "secondary", iconName: "external", h: 32 }));

  // Filter chips row
  const chipsY = fbY + 58;
  let chx = mainX + 20;
  const chipDefs = [
    { label: "Scope", value: "All countries" },
    { label: "Precision", value: "Located + country" },
    { label: "Category", value: "All 16" },
    { label: "Severity", value: "≥ 2.5" },
    { label: "Window", value: "24h" },
  ];
  for (const c of chipDefs) {
    const made = chip(c.label, chx, chipsY, { value: c.value, removable: true });
    parts.push(made.node);
    chx += made.width + 8;
  }
  parts.push(text("+ 2 more", chx + 2, chipsY + 18, { size: 10.5, weight: 500, fill: T.colour.textTertiary }));
  chx += 62;
  parts.push(text("Clear all", chx + 2, chipsY + 18, { size: 10.5, weight: 500, fill: T.colour.accent }));

  parts.push(text("Showing 2,418 of 12,904", mapW - 20, chipsY + 18, {
    size: 10.5,
    fill: T.colour.textTertiary,
    anchor: "end",
  }));

  rule(mainX, mapY - 8, mapW);

  /* ---------------- Map canvas ---------------- */
  parts.push(rect(mapX, mapY, mapW, mapH, { fill: "#040A12" }));

  // Graticule
  const grid = graticule(box, { step: 30 });
  parts.push(
    g({ opacity: 0.5 }, grid.map((l) => line(l.x1, l.y1, l.x2, l.y2, { stroke: "#0E1D2C", "stroke-width": 0.6 })))
  );

  // Landmasses — three fills to create depth: base, then a soft highlight
  const countries = countryPaths(box, { minArea: 8 });
  parts.push(path(countries.map((c) => c.d).join(""), { fill: "#12222F", stroke: "#1E3A4F", "stroke-width": 0.6 }));

  // Country risk shading: a few countries tinted by severity (heat layer)
  const heatMap = { UKR: 0.62, RUS: 0.4, ISR: 0.7, PAL: 0.7, IRN: 0.44, YEM: 0.4, SDN: 0.52, ETH: 0.36, MMR: 0.42, SYR: 0.55, AFG: 0.4, COD: 0.3, PAK: 0.3, NGA: 0.3 };
  const heat = countries.filter((c) => heatMap[c.iso]);
  parts.push(
    g({}, heat.map((c) => path(c.d, { fill: T.colour.sevHigh, opacity: heatMap[c.iso] * 0.5, stroke: T.colour.sevHigh, 'stroke-width': 0.6, 'stroke-opacity': 0.35 })))
  );

  // Ocean glow under the marker cloud
  parts.push({ tag: "ellipse", cx: box.x + box.w * 0.53, cy: box.y + box.h * 0.42, rx: box.w * 0.2, ry: box.h * 0.16, fill: "#42C9FF", opacity: 0.035 });

  // Event markers: glow + ring + core. Size = importance, colour = severity.
  for (const ev of EVENTS) {
    const [x, y] = project(ev.lon, ev.lat, box);
    const colour = SEV_COLOUR(ev.sev);
    const r = 2.2 + (ev.mag - 3) * 0.42;
    parts.push(circle(x, y, r * 4.2, { fill: colour, opacity: 0.055 }));
    parts.push(circle(x, y, r * 2.1, { fill: colour, opacity: 0.1 }));
    if (ev.sev >= 8.5) {
      parts.push(circle(x, y, r + 5, { fill: "none", stroke: colour, "stroke-width": 1, opacity: 0.5 }));
      parts.push(circle(x, y, r + 9.5, { fill: "none", stroke: colour, "stroke-width": 0.8, opacity: 0.22 }));
    }
    parts.push(circle(x, y, r, { fill: colour }));
    parts.push(circle(x - r * 0.28, y - r * 0.28, r * 0.32, { fill: "#FFFFFF", opacity: 0.35 }));
  }

  // Cluster marker (Europe)
  const cluster = project(9.5, 48.5, box);
  parts.push(circle(cluster[0], cluster[1], 15, { fill: "rgba(66,201,255,0.12)", stroke: "rgba(66,201,255,0.4)", "stroke-width": 1 }));
  parts.push(text("142", cluster[0], cluster[1] + 4, { size: 11, weight: 600, fill: T.colour.accent, anchor: "middle" }));

  // Selected event callout
  const sel = { lon: 34.8, lat: 32.1 };
  const [sx, sy] = project(sel.lon, sel.lat, box);
  parts.push(circle(sx, sy, 7, { fill: "none", stroke: "#FFFFFF", "stroke-width": 1.5, opacity: 0.9 }));
  parts.push(circle(sx, sy, 13, { fill: "none", stroke: "#FFFFFF", "stroke-width": 0.8, opacity: 0.25 }));
  const calloutW = 232;
  const calloutX = sx + 22;
  const calloutY = sy - 46;
  parts.push(path(`M${sx + 6} ${sy - 4}L${calloutX} ${calloutY + 30}`, { stroke: "#FFFFFF", "stroke-width": 0.8, opacity: 0.35, fill: "none" }));
  parts.push(rect(calloutX, calloutY, calloutW, 60, { rx: 8, fill: "#0C1926", stroke: "rgba(255,255,255,0.16)", "stroke-width": 1 }));
  parts.push(rect(calloutX, calloutY, 3, 60, { rx: 1.5, fill: T.colour.sevCritical }));
  parts.push(text("CRITICAL · 9.1", calloutX + 13, calloutY + 18, { size: 9, weight: 700, ls: 0.9, fill: T.colour.sevCritical }));
  parts.push(text("Airstrike, northern Gaza", calloutX + 13, calloutY + 34, { size: 11.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("14 sources · 2h ago · 94% confidence", calloutX + 13, calloutY + 49, { size: 9.5, fill: T.colour.textTertiary }));

  /* ---------------- Floating toolbar (top-left) ---------------- */
  const tbX = mapX + 16;
  const tbY = mapY + 16;
  parts.push(rect(tbX, tbY, 256, 36, { rx: 9, fill: "rgba(9,20,32,0.94)", stroke: T.colour.lineStrong, "stroke-width": 1 }));

  // 3D / 2D segmented control
  parts.push(rect(tbX + 34, tbY + 4, 32, 28, { rx: 6, fill: T.colour.raised }));
  parts.push(text("3D", tbX + 20, tbY + 22, { size: 10.5, weight: 600, fill: T.colour.textTertiary, anchor: "middle" }));
  parts.push(text("2D", tbX + 50, tbY + 22, { size: 10.5, weight: 600, fill: T.colour.accent, anchor: "middle" }));

  const tools = [
    { icon: "plus", active: false },
    { icon: "minus", active: false },
    { icon: "reset", active: false },
    { icon: "expand", active: false },
  ];
  let tx = tbX + 76;
  parts.push(rect(tx - 4, tbY + 8, 1, 20, { fill: T.colour.line }));
  for (const t of tools) {
    parts.push(icon(t.icon, tx + 6, tbY + 10, { size: 16, colour: T.colour.textSecondary }));
    tx += 28;
  }
  parts.push(rect(tx - 4, tbY + 8, 1, 20, { fill: T.colour.line }));
  // Heat / cluster toggles
  parts.push(rect(tx, tbY + 4, 30, 28, { rx: 6, fill: T.colour.accentSoft }));
  parts.push(icon("layers", tx + 7, tbY + 10, { size: 16, colour: T.colour.accent }));
  parts.push(icon("nodes", tx + 37, tbY + 10, { size: 16, colour: T.colour.textSecondary }));
  parts.push(icon("chevron", tx + 64, tbY + 10, { size: 16, colour: T.colour.textTertiary }));

  // Legend card (top-right of canvas)
  const lgW = 176;
  const lgH = 132;
  const lgX = mapX + mapW - lgW - 16;
  const lgY = mapY + 16;
  parts.push(rect(lgX, lgY, lgW, lgH, { rx: 9, fill: "rgba(9,20,32,0.94)", stroke: T.colour.lineStrong, "stroke-width": 1 }));
  parts.push(eyebrow("Severity", lgX + 12, lgY + 20));
  const legend = [
    ["Critical", "≥ 8.5", T.colour.sevCritical],
    ["High", "6.5 – 8.4", T.colour.sevHigh],
    ["Moderate", "4.5 – 6.4", T.colour.sevModerate],
    ["Low", "2.5 – 4.4", T.colour.sevLow],
    ["Minimal", "< 2.5", T.colour.sevMinimal],
  ];
  legend.forEach(([name, range, colour], i) => {
    const ly = lgY + 36 + i * 16;
    parts.push(dot(lgX + 16, ly - 3.5, 3.4, colour));
    parts.push(text(name, lgX + 26, ly, { size: 10, weight: 500, fill: T.colour.textSecondary }));
    parts.push(text(range, lgX + lgW - 12, ly, { size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
  });
  parts.push(text("Size = importance · hover for detail", lgX + 12, lgY + lgH - 10, { size: 8.5, fill: "#4E6478" }));

  // Scroll hint (capture-phase wheel policy)
  parts.push(rect(mapX + mapW / 2 - 92, mapY + mapH - 30, 184, 20, { rx: 10, fill: "rgba(9,20,32,0.8)", stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(text("Scroll to read · Ctrl + scroll to zoom", mapX + mapW / 2, mapY + mapH - 16, {
    size: 9,
    fill: T.colour.textTertiary,
    anchor: "middle",
  }));

  /* ---------------- Live timeline ---------------- */
  const tlY = mapY + mapH;
  const tlH = 52;
  parts.push(rect(mapX, tlY, mapW, tlH, { fill: "#070F1A" }));
  parts.push(rect(mapX, tlY, mapW, 1, { fill: T.colour.line }));
  parts.push(icon("clock", mapX + 14, tlY + 18, { size: 16, colour: T.colour.textTertiary }));
  parts.push(text("Timeline", mapX + 38, tlY + 22, { size: 10.5, weight: 600, fill: T.colour.textSecondary }));
  parts.push(text("24h window", mapX + 38, tlY + 36, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));

  const trackX = mapX + 160;
  const trackW = mapW - 320;
  // Histogram of activity
  const bars = [6, 9, 5, 7, 12, 18, 26, 22, 16, 19, 24, 30, 28, 21, 17, 23, 31, 37, 29, 24, 18, 21, 27, 33, 25, 19, 14, 11, 9, 7, 6, 5];
  const bw = trackW / bars.length;
  const maxBar = Math.max(...bars);
  bars.forEach((b, i) => {
    const bh = (b / maxBar) * 22;
    const hot = i > 15 && i < 25;
    parts.push(rect(trackX + i * bw, tlY + 34 - bh, bw - 1.4, bh, { rx: 1, fill: hot ? T.colour.accent : "#22384C", opacity: hot ? 0.8 : 1 }));
  });
  parts.push(rect(trackX, tlY + 35, trackW, 1, { fill: T.colour.lineStrong }));
  // Playhead
  const ph = trackX + trackW * 0.62;
  parts.push(line(ph, tlY + 10, ph, tlY + 40, { stroke: "#FFFFFF", "stroke-width": 1, opacity: 0.6 }));
  parts.push(circle(ph, tlY + 10, 3.4, { fill: "#FFFFFF" }));
  // Time ticks
  ["00:00", "06:00", "12:00", "18:00", "24:00"].forEach((t, i) => {
    const tx2 = trackX + (trackW / 4) * i;
    parts.push(text(t, tx2, tlY + 51, {
      family: "IBM Plex Mono",
      size: 8.5,
      fill: "#4E6478",
      anchor: i === 0 ? "start" : i === 4 ? "end" : "middle",
    }));
    if (i > 0 && i < 4) parts.push(rect(tx2, tlY + 38, 1, 3, { fill: "#2A4157" }));
  });
  // Play control
  parts.push(circle(mapX + mapW - 30, tlY + 26, 12, { fill: T.colour.accent }));
  parts.push(path(`M${mapX + mapW - 33} ${tlY + 20}l9 6-9 6Z`, { fill: T.colour.textInverse }));

  /* ---------------- Events drawer ---------------- */
  const drY = tlY + tlH;
  const drH = H - drY - 8;
  parts.push(rect(mapX, drY, mapW, drH, { fill: T.colour.canvas }));
  parts.push(rect(mapX, drY, mapW, 1, { fill: T.colour.line }));

  // Drawer header
  parts.push(rect(mainX + 20, drY + 12, 3, 16, { rx: 1.5, fill: T.colour.accent }));
  parts.push(text("Events in this window", mainX + 32, drY + 25, { size: 12, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("2,418", mainX + 166, drY + 25, { family: "IBM Plex Mono", size: 11, fill: T.colour.accent }));
  parts.push(text("sorted by priority", mainX + 216, drY + 25, { size: 10, fill: T.colour.textTertiary }));
  parts.push(icon("chevron", mapW - 34, drY + 14, { size: 16, colour: T.colour.textTertiary }));

  // Column headers
  const cols = [
    ["SEVERITY", 20],
    ["EVENT", 92],
    ["CATEGORY", 458],
    ["LOCATION", 618],
    ["IMPORTANCE", 796],
    ["CONF.", 900],
    ["SRC", 960],
    ["AGE", 1008],
  ];
  cols.forEach(([label, dx]) => {
    parts.push(text(label, mainX + dx, drY + 50, { size: 8.5, weight: 600, ls: 0.9, fill: "#4E6478" }));
  });
  rule(mainX + 20, drY + 58, mapW - 40);

  const rows = [
    { sev: 9.1, title: "Airstrike on northern Gaza district", cat: "Armed conflict", sub: "Airstrike", loc: "Gaza, PS", imp: 8.8, conf: 0.94, src: 14, age: "2h" },
    { sev: 8.7, title: "Missile strikes hit Kyiv energy grid", cat: "Energy infra.", sub: "Power disruption", loc: "Kyiv, UA", imp: 8.4, conf: 0.91, src: 22, age: "4h" },
    { sev: 8.2, title: "Armed clashes reported in Baghdad outskirts", cat: "Armed conflict", sub: "Armed clash", loc: "Baghdad, IQ", imp: 7.6, conf: 0.78, src: 9, age: "5h" },
    { sev: 7.9, title: "Drought emergency declared in eastern Ethiopia", cat: "Humanitarian", sub: "Food insecurity", loc: "Somali, ET", imp: 7.2, conf: 0.86, src: 11, age: "7h" },
  ];

  rows.forEach((row, i) => {
    const ry = drY + 72 + i * 30;
    if (i === 0) parts.push(rect(mainX + 10, ry - 10, mapW - 20, 30, { rx: 6, fill: "rgba(66,201,255,0.055)" }));
    const colour = SEV_COLOUR(row.sev);
    // severity
    parts.push(rect(mainX + 20, ry - 2, 3, 14, { rx: 1.5, fill: colour }));
    parts.push(text(row.sev.toFixed(1), mainX + 30, ry + 9, { family: "IBM Plex Mono", size: 11, weight: 500, fill: colour }));
    // event
    parts.push(text(row.title, mainX + 92, ry + 4, { size: 11.5, weight: 500, fill: T.colour.textPrimary }));
    parts.push(text(`${row.sub} · developing`, mainX + 92, ry + 16, { size: 9, fill: T.colour.textTertiary }));
    // category
    parts.push(text(row.cat, mainX + 458, ry + 9, { size: 10.5, fill: T.colour.textSecondary }));
    // location
    parts.push(icon("globe", mainX + 618, ry - 2, { size: 12, colour: T.colour.textTertiary }));
    parts.push(text(row.loc, mainX + 634, ry + 9, { size: 10.5, fill: T.colour.textSecondary }));
    // importance
    parts.push(meter(mainX + 796, ry + 4, 52, row.imp, 10, T.colour.accent, { h: 4 }));
    parts.push(text(row.imp.toFixed(1), mainX + 856, ry + 9, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary }));
    // confidence
    parts.push(text(`${Math.round(row.conf * 100)}%`, mainX + 900, ry + 9, { family: "IBM Plex Mono", size: 10, fill: row.conf >= 0.85 ? T.colour.stateOk : T.colour.textSecondary }));
    // sources
    parts.push(text(String(row.src), mainX + 960, ry + 9, { family: "IBM Plex Mono", size: 10, fill: T.colour.textSecondary }));
    // age
    parts.push(text(row.age, mainX + 1008, ry + 9, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary }));
    if (i < rows.length - 1) rule(mainX + 20, ry + 21, mapW - 40, "#101F2E");
  });

  /* ---------------- Intelligence panel ---------------- */
  parts.push(rect(intelX, mainY, INTEL_W, H - mainY, { fill: "#080F19" }));
  parts.push(rect(intelX, mainY, 1, H - mainY, { fill: T.colour.line }));

  const ix = intelX + 18;
  const iw = INTEL_W - 36;
  let cy = mainY + 30;

  parts.push(eyebrow("INTELLIGENCE PANEL", ix, cy));
  parts.push(icon("close", intelX + INTEL_W - 32, cy - 9, { size: 14, colour: T.colour.textTertiary }));

  // Severity accent + title
  cy += 12;
  parts.push(rect(ix, cy, iw, 3, { rx: 1.5, fill: T.colour.sevCritical }));
  cy += 30;
  parts.push(text("CRITICAL · SEVERITY 9.1", ix, cy, { size: 9.5, weight: 700, ls: 1, fill: T.colour.sevCritical }));
  cy += 20;
  parts.push(text("Airstrike on northern", ix, cy, { size: 15, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
  cy += 17;
  parts.push(text("Gaza district", ix, cy, { size: 15, weight: 600, ls: -0.2, fill: T.colour.textPrimary }));
  cy += 19;
  parts.push(text("Gaza · Palestinian Territories", ix, cy, { size: 10.5, fill: T.colour.textSecondary }));
  cy += 15;
  parts.push(text("31.50°N 34.47°E · precision: city", ix, cy, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));

  // Score strip
  cy += 14;
  parts.push(rect(ix, cy, iw, 62, { rx: 9, fill: T.colour.raised, stroke: T.colour.line, "stroke-width": 1 }));
  const scores = [
    ["SEVERITY", "9.1", T.colour.sevCritical],
    ["IMPORTANCE", "8.8", T.colour.accent],
    ["CONFIDENCE", "0.94", T.colour.stateOk],
    ["PRIORITY", "P1", T.colour.stateWarn],
  ];
  const cellW = (iw - 24) / 4;
  scores.forEach(([label, value, colour], i) => {
    const sx2 = ix + 12 + i * cellW;
    parts.push(text(label, sx2, cy + 20, { size: 7.5, weight: 600, ls: 0.7, fill: T.colour.textTertiary }));
    parts.push(text(value, sx2, cy + 42, { family: "IBM Plex Mono", size: 15, weight: 600, fill: colour }));
    if (i < 3) parts.push(rect(sx2 + cellW - 5, cy + 14, 1, 34, { fill: T.colour.line }));
  });
  cy += 62;

  // How this was scored
  cy += 24;
  parts.push(text("How this was scored", ix, cy, { size: 11, weight: 600, fill: T.colour.textSecondary }));
  parts.push(icon("chevron", ix + iw - 16, cy - 10, { size: 14, colour: T.colour.textTertiary }));

  cy += 18;
  parts.push(eyebrow("SEVERITY COMPONENTS", ix, cy, T.colour.textTertiary));
  const components = [
    ["Physical magnitude", 9.4],
    ["Casualties", 8.8],
    ["Disruption", 9.1],
    ["Category baseline", 7.5],
  ];
  components.forEach(([label, value]) => {
    cy += 26;
    parts.push(text(label, ix, cy, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(value.toFixed(1), ix + iw, cy, { family: "IBM Plex Mono", size: 10, fill: T.colour.textPrimary, anchor: "end" }));
    parts.push(meter(ix, cy + 6, iw, value, 10, T.colour.sevHigh, { h: 3 }));
  });

  cy += 32;
  parts.push(eyebrow("CONFIDENCE INPUTS", ix, cy, T.colour.textTertiary));
  cy += 18;
  ["14 independent sources across 6 languages;", "two official statements and geotagged", "imagery corroborate the strike."].forEach((lineText, i) => {
    parts.push(text(lineText, ix, cy + i * 13, { size: 9.5, fill: T.colour.textTertiary }));
  });

  // Model assessment
  cy += 46;
  parts.push(rect(ix, cy, iw, 44, { rx: 8, fill: "rgba(139,124,255,0.08)", stroke: "rgba(139,124,255,0.26)", "stroke-width": 1 }));
  parts.push(icon("nodes", ix + 11, cy + 13, { size: 15, colour: T.colour.stateAi }));
  parts.push(text("Model assessment", ix + 34, cy + 18, { size: 10, weight: 600, fill: "#C6BFFF" }));
  parts.push(text("Escalating · 3 linked events in 48h", ix + 34, cy + 32, { size: 9.5, fill: "#9C93C9" }));

  // Actions
  cy += 58;
  const btnW = (iw - 8) / 2;
  parts.push(button("Investigate", ix, cy, { w: btnW, variant: "primary", h: 32 }));
  parts.push(button("Add to report", ix + btnW + 8, cy, { w: btnW, variant: "secondary", h: 32 }));

  // Country risk
  cy += 48;
  divider(ix, cy, iw);
  cy += 22;
  parts.push(eyebrow("COUNTRY RISK · PALESTINE", ix, cy, T.colour.textTertiary));
  cy += 20;
  parts.push(text("Instability score", ix, cy, { size: 10.5, fill: T.colour.textSecondary }));
  parts.push(text("8.4", ix + iw, cy, { family: "IBM Plex Mono", size: 11, weight: 600, fill: T.colour.sevCritical, anchor: "end" }));
  parts.push(meter(ix, cy + 6, iw, 8.4, 10, T.colour.sevCritical, { h: 4 }));
  cy += 24;
  parts.push(text("↑ 1.2 over 7d · rank 3 of 177", ix, cy, { size: 9, fill: T.colour.textTertiary }));

  // Linked events
  cy += 26;
  divider(ix, cy, iw);
  cy += 22;
  parts.push(eyebrow("LINKED EVENTS", ix, cy, T.colour.textTertiary));
  const linked = [
    { sev: 8.9, title: "Ground operation, Khan Younis", age: "6h" },
    { sev: 8.4, title: "Aid convoy halted at Rafah", age: "11h" },
    { sev: 7.8, title: "Displacement order, north Gaza", age: "19h" },
  ];
  linked.forEach((l) => {
    cy += 22;
    parts.push(circle(ix + 3, cy - 3.5, 3.4, { fill: SEV_COLOUR(l.sev) }));
    parts.push(text(l.title, ix + 15, cy, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(l.age, ix + iw, cy, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
  });

  // Latest sources
  cy += 24;
  divider(ix, cy, iw);
  cy += 22;
  parts.push(eyebrow("LATEST SOURCES", ix, cy, T.colour.textTertiary));
  parts.push(text("View all 14", ix + iw, cy, { size: 9.5, weight: 500, fill: T.colour.accent, anchor: "end" }));
  const sources = [
    { name: "Reuters", tier: "T1", age: "2h" },
    { name: "Al Jazeera", tier: "T1", age: "3h" },
    { name: "AP News", tier: "T1", age: "3h" },
    { name: "Local stringer · Gaza", tier: "T3", age: "5h" },
  ];
  sources.forEach((src) => {
    cy += 22;
    parts.push(icon("doc", ix, cy - 9, { size: 12, colour: T.colour.textTertiary }));
    parts.push(text(src.name, ix + 18, cy, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(src.tier, ix + 150, cy, { family: "IBM Plex Mono", size: 8.5, fill: src.tier === "T1" ? T.colour.stateOk : T.colour.textTertiary }));
    parts.push(text(src.age, ix + iw, cy, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
  });

  // Source note footer
  parts.push(rect(intelX, H - 36, INTEL_W, 36, { fill: "#070E17" }));
  parts.push(rect(intelX, H - 36, INTEL_W, 1, { fill: T.colour.line }));
  parts.push(icon("clock", intelX + 18, H - 24, { size: 12, colour: T.colour.textTertiary }));
  parts.push(text("Updated 04:12 UTC · 16/16 providers live", intelX + 36, H - 18, { size: 9, fill: T.colour.textTertiary }));
  parts.push(text("Counts are stored events, not confirmed incidents", intelX + 36, H - 7, { size: 8.5, fill: "#44586B" }));

  return g({}, parts);
}

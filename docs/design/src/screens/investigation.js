/**
 * Screen 3 — Event Investigation.
 *
 * Mirrors components/workspace/EventInvestigation.jsx: back link, header with
 * location/precision/time, the four-score strip, then a two-column body —
 * narrative + confidence explanation + timeline on the left, severity
 * breakdown + entities + sources on the right.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, meter, path, line, textWidth } from "../svgkit.js";
import { appShell, RAIL, HEADER } from "../chrome.js";
import { button, panel, sectionLabel, divider, liveDot } from "../components.js";

const SEV = T.colour.sevCritical;
const SEV_HIGH = T.colour.sevHigh;

export function investigationScreen() {
  const W = 1512;
  const H = 982;
  const mainX = RAIL;
  const mainY = HEADER;
  const x0 = mainX + 24;
  const contentW = W - x0 - 24;
  const parts = [appShell(W, H, { activeId: "map" })];

  /* ---------------- Breadcrumb / head ---------------- */
  let y = mainY + 24;
  parts.push(icon("arrowRight", x0, y - 10, { size: 13, colour: T.colour.textTertiary }));
  parts.push(text("Global map", x0 + 18, y, { size: 10.5, fill: T.colour.textTertiary }));
  parts.push(text("/", x0 + 18 + textWidth("Global map", { size: 10.5 }) + 7, y, { size: 10.5, fill: "#3E5568" }));
  parts.push(text("Event investigation", x0 + 18 + textWidth("Global map", { size: 10.5 }) + 18, y, { size: 10.5, fill: T.colour.textSecondary }));

  // Right-side actions
  let ax = W - 24;
  ax -= 96;
  parts.push(button("Add to report", ax, y - 16, { w: 96, variant: "secondary", h: 30 }));
  ax -= 88;
  parts.push(button("Share", ax, y - 16, { w: 80, variant: "secondary", h: 30 }));
  ax -= 76;
  parts.push(button("Copy link", ax, y - 16, { w: 68, variant: "ghost", h: 30 }));

  /* ---------------- Title block ---------------- */
  y += 34;
  parts.push(rect(x0, y, 3, 54, { rx: 1.5, fill: SEV }));
  parts.push(text("CRITICAL · SEVERITY 9.1 · P1", x0 + 16, y + 12, { size: 9.5, weight: 700, ls: 1.1, fill: SEV }));
  parts.push(text("Airstrike on northern Gaza district", x0 + 16, y + 36, { size: 24, weight: 600, ls: -0.5, fill: T.colour.textPrimary }));
  y += 74;
  const meta = [
    { icon: "globe", label: "Gaza, Palestine", mono: false },
    { icon: "clock", label: "Occurred 2h ago", mono: false },
    { icon: "nodes", label: "31.50°N 34.47°E", mono: true },
    { icon: "doc", label: "precision: city", mono: false },
    { icon: "check", label: "state: escalating", mono: false },
  ];
  let mx = x0 + 16;
  meta.forEach((m, i) => {
    parts.push(icon(m.icon, mx, y - 11, { size: 13, colour: T.colour.textTertiary }));
    const style = { size: 10.5, fill: T.colour.textSecondary, family: m.mono ? "IBM Plex Mono" : "Inter" };
    parts.push(text(m.label, mx + 19, y, style));
    mx += 19 + textWidth(m.label, style) + 18;
    if (i < meta.length - 1) parts.push(rect(mx - 10, y - 10, 1, 12, { fill: T.colour.line }));
  });

  /* ---------------- Score strip ---------------- */
  y += 18;
  const stripH = 72;
  parts.push(rect(x0, y, contentW, stripH, { rx: 10, fill: T.colour.panel, stroke: T.colour.line, "stroke-width": 1 }));
  const scores = [
    { label: "SEVERITY", value: "9.1", colour: SEV, caption: "critical band · ≥ 8.5" },
    { label: "IMPORTANCE", value: "8.8", colour: T.colour.accent, caption: "rank 4 of 2,418 active" },
    { label: "CONFIDENCE", value: "0.94", colour: T.colour.stateOk, caption: "14 sources · 6 languages" },
    { label: "PRIORITY", value: "P1", colour: T.colour.stateWarn, caption: "act within 12h" },
  ];
  const scW = contentW / 4;
  scores.forEach((s, i) => {
    const sx = x0 + i * scW + 20;
    parts.push(text(s.label, sx, y + 24, { size: 8.5, weight: 600, ls: 1, fill: T.colour.textTertiary }));
    parts.push(text(s.value, sx, y + 52, { family: "IBM Plex Mono", size: 22, weight: 600, ls: -0.5, fill: s.colour }));
    parts.push(text(s.caption, sx + textWidth(s.value, { family: "IBM Plex Mono", size: 22, weight: 600 }) + 12, y + 52, {
      size: 9.5,
      fill: T.colour.textTertiary,
    }));
    if (i < 3) parts.push(rect(x0 + (i + 1) * scW, y + 16, 1, stripH - 32, { fill: T.colour.line }));
  });

  /* ---------------- Body columns ---------------- */
  y += stripH + 18;
  const leftW = contentW * 0.615;
  const rightX = x0 + leftW + 20;
  const rightW = contentW - leftW - 20;
  const bodyH = H - y - 24;

  /* --- Left: narrative --- */
  const narrH = 186;
  parts.push(panel(x0, y, leftW, narrH));
  parts.push(eyebrow("WHAT HAPPENED", x0 + 18, y + 26));
  parts.push(icon("external", x0 + leftW - 32, y + 16, { size: 14, colour: T.colour.textTertiary }));

  const narr = [
    "Multiple munitions struck a residential district in the northern Gaza Strip shortly after",
    "22:00 local time. Local civil-defence teams report at least 26 fatalities and more than 60",
    "injuries across three collapsed buildings; casualty figures are provisional and come from",
    "one official statement plus five independent newsrooms.",
    "",
    "Two official statements confirm the strike. No party has claimed responsibility in the",
    "reporting window. Independent geolocated imagery is consistent with the described damage.",
  ];
  narr.forEach((lineText, i) => {
    if (!lineText) return;
    parts.push(text(lineText, x0 + 18, y + 56 + i * 17, { size: 11.5, fill: i >= 5 ? T.colour.textTertiary : T.colour.textSecondary }));
  });

  // Confidence explanation block
  const confY = y + narrH + 16;
  const confH = 150;
  parts.push(panel(x0, confY, leftW, confH));
  parts.push(eyebrow("CONFIDENCE EXPLANATION", x0 + 18, confY + 26));
  parts.push(text("0.94", x0 + leftW - 18, confY + 26, { family: "IBM Plex Mono", size: 12, weight: 600, fill: T.colour.stateOk, anchor: "end" }));

  const confInputs = [
    { label: "Independent sources", value: 14, max: 20, note: "3 tier-1 wires" },
    { label: "Official confirmation", value: 2, max: 2, note: "confirmed" },
    { label: "Language coverage", value: 6, max: 8, note: "en ar he fr es de" },
    { label: "Location precision", value: 3, max: 3, note: "city" },
  ];
  const cw = (leftW - 36 - 3 * 12) / 4;
  confInputs.forEach((c, i) => {
    const cx = x0 + 18 + i * (cw + 12);
    parts.push(text(String(c.value), cx, confY + 62, { family: "IBM Plex Mono", size: 19, weight: 600, fill: T.colour.textPrimary }));
    parts.push(text(`/ ${c.max}`, cx + textWidth(String(c.value), { family: "IBM Plex Mono", size: 19, weight: 600 }) + 5, confY + 62, {
      family: "IBM Plex Mono",
      size: 9,
      fill: T.colour.textTertiary,
    }));
    parts.push(text(c.label, cx, confY + 80, { size: 9.5, weight: 500, fill: T.colour.textSecondary }));
    parts.push(meter(cx, confY + 88, cw, c.value, c.max, T.colour.stateOk, { h: 3 }));
    parts.push(text(c.note, cx, confY + 104, { size: 8.5, fill: "#4E6478" }));
  });
  parts.push(rect(x0 + 18, confY + 118, leftW - 36, 1, { fill: T.colour.line }));
  parts.push(text("Limitations: casualties unverified by a third party; responsibility unclaimed.", x0 + 18, confY + 136, {
    size: 9.5,
    fill: T.colour.textTertiary,
  }));

  /* --- Left: evolution timeline --- */
  const tlY = confY + confH + 16;
  const tlH = y + bodyH - tlY;
  parts.push(panel(x0, tlY, leftW, tlH));
  parts.push(eyebrow("EVENT EVOLUTION", x0 + 18, tlY + 26));
  parts.push(text("4 updates", x0 + leftW - 18, tlY + 26, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
  parts.push(text("How the record changed over time", x0 + 18, tlY + 46, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));

  const updates = [
    { time: "22:14", sev: 8.2, title: "Initial reports of explosions in the northern district", src: "3 sources · Reuters, AP, Al Jazeera" },
    { time: "22:51", sev: 8.6, title: "Civil defence confirms multiple collapsed buildings", src: "6 sources · first casualty figure (11)" },
    { time: "00:32", sev: 9.1, title: "Casualty figure revised; geolocated imagery corroborates", src: "11 sources · 26 fatalities reported" },
    { time: "02:05", sev: 9.1, title: "Official statement issued; state set to escalating", src: "14 sources · no claim of responsibility" },
  ];
  const spineX = x0 + 62;
  parts.push(rect(spineX, tlY + 74, 1, tlH - 100, { fill: T.colour.lineStrong }));
  updates.forEach((u, i) => {
    const uy = tlY + 82 + i * 52;
    parts.push(circle(spineX, uy - 4, 4.5, { fill: T.colour.canvas }));
    parts.push(circle(spineX, uy - 4, 3, { fill: i === updates.length - 1 ? T.colour.accent : "#3D5A72" }));
    parts.push(text(u.time, x0 + 18, uy, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary }));
    parts.push(text(u.title, x0 + 80, uy, { size: 11.5, weight: 500, fill: T.colour.textPrimary }));
    parts.push(text(u.src, x0 + 80, uy + 15, { size: 9.5, fill: T.colour.textTertiary }));
    parts.push(rect(x0 + leftW - 26, uy - 10, 3, 14, { rx: 1.5, fill: u.sev >= 8.5 ? SEV : SEV_HIGH }));
    parts.push(text(u.sev.toFixed(1), x0 + leftW - 36, uy + 2, { family: "IBM Plex Mono", size: 9, fill: u.sev >= 8.5 ? SEV : SEV_HIGH, anchor: "end" }));
  });

  /* --- Right: severity breakdown --- */
  let ry = y;
  const sevH = 196;
  parts.push(panel(rightX, ry, rightW, sevH));
  parts.push(eyebrow("SCORE BREAKDOWN", rightX + 18, ry + 26));
  parts.push(text("Severity 9.1", rightX + rightW - 18, ry + 26, { family: "IBM Plex Mono", size: 9.5, fill: SEV, anchor: "end" }));
  parts.push(text("Why this score", rightX + 18, ry + 46, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));

  const comps = [
    ["Physical magnitude", 9.4, "munitions on a dense residential block"],
    ["Casualties", 8.8, "26 reported fatalities, 60+ injuries"],
    ["Disruption", 9.1, "three structures collapsed; access limited"],
    ["Category baseline", 7.5, "armed_conflict → airstrike"],
    ["Geographic scale", 6.2, "district-level footprint"],
    ["Duration", 5.0, "single strike, ongoing response"],
  ];
  comps.forEach(([label, value, note], i) => {
    const cy = ry + 72 + i * 20;
    parts.push(text(label, rightX + 18, cy, { size: 10, fill: T.colour.textSecondary }));
    parts.push(meter(rightX + 132, cy - 4, rightW - 132 - 44, value, 10, value >= 8.5 ? SEV : SEV_HIGH, { h: 3 }));
    parts.push(text(value.toFixed(1), rightX + rightW - 18, cy, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textPrimary, anchor: "end" }));
  });
  parts.push(text("Weights: magnitude 0.30 · casualties 0.25 · disruption 0.20 · baseline 0.15 · scale 0.10",
    rightX + 18, ry + sevH - 10, { size: 8.5, fill: "#4E6478" }));

  /* --- Right: entities --- */
  ry += sevH + 16;
  const entH = 152;
  parts.push(panel(rightX, ry, rightW, entH));
  parts.push(eyebrow("ENTITIES", rightX + 18, ry + 26));
  parts.push(text("8 extracted", rightX + rightW - 18, ry + 26, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
  const entities = [
    { type: "LOC", name: "Gaza Strip", count: 14 },
    { type: "LOC", name: "Jabalia", count: 6 },
    { type: "ORG", name: "Gaza Civil Defence", count: 4 },
    { type: "ORG", name: "IDF", count: 9 },
    { type: "PER", name: "Unnamed spokesperson", count: 2 },
  ];
  const typeColour = { LOC: T.colour.accent, ORG: T.colour.stateAi, PER: T.colour.textSecondary };
  entities.forEach((e, i) => {
    const ey = ry + 54 + i * 19;
    parts.push(rect(rightX + 18, ey - 9, 30, 13, { rx: 3, fill: "rgba(255,255,255,0.04)" }));
    parts.push(text(e.type, rightX + 33, ey + 0.5, { family: "IBM Plex Mono", size: 7.5, weight: 600, fill: typeColour[e.type], anchor: "middle" }));
    parts.push(text(e.name, rightX + 56, ey, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(`${e.count}×`, rightX + rightW - 18, ey, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary, anchor: "end" }));
  });

  /* --- Right: sources --- */
  ry += entH + 16;
  const srcH = ry + 0;
  const sourcesH = y + bodyH - ry;
  parts.push(panel(rightX, ry, rightW, sourcesH));
  parts.push(eyebrow("SOURCES", rightX + 18, ry + 26));
  parts.push(text("5 of 14 shown", rightX + rightW - 18, ry + 26, { family: "IBM Plex Mono", size: 8.5, fill: T.colour.textTertiary, anchor: "end" }));
  parts.push(text("Evidence trail", rightX + 18, ry + 46, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));

  const sources = [
    { name: "Reuters", tier: "T1", title: "Gaza strikes kill at least 26, medics say", age: "2h", cred: 0.96 },
    { name: "AP News", tier: "T1", title: "Airstrike levels three buildings in north Gaza", age: "3h", cred: 0.95 },
    { name: "Al Jazeera", tier: "T1", title: "Dozens injured as district hit overnight", age: "3h", cred: 0.93 },
    { name: "BBC Arabic", tier: "T1", title: "Civil defence: rescue operation ongoing", age: "4h", cred: 0.92 },
    { name: "Wafa (official)", tier: "OFF", title: "Ministry statement on the incident", age: "4h", cred: 0.9 },
  ];
  sources.forEach((s, i) => {
    const sy = ry + 76 + i * 38;
    if (i === 0) parts.push(rect(rightX + 10, sy - 16, rightW - 20, 40, { rx: 6, fill: "rgba(66,201,255,0.04)" }));
    parts.push(icon("doc", rightX + 18, sy - 14, { size: 14, colour: T.colour.textTertiary }));
    parts.push(text(s.name, rightX + 40, sy, { size: 10.5, weight: 500, fill: T.colour.textSecondary }));
    const tierColour = s.tier === "T1" ? T.colour.stateOk : s.tier === "OFF" ? T.colour.accent : T.colour.textTertiary;
    parts.push(text(s.tier, rightX + 40 + textWidth(s.name, { size: 10.5, weight: 500 }) + 7, sy, { family: "IBM Plex Mono", size: 8, weight: 600, fill: tierColour }));
    parts.push(text(s.title, rightX + 40, sy + 13, { size: 9.5, fill: T.colour.textTertiary }));
    parts.push(text(s.age, rightX + rightW - 18, sy - 2, { family: "IBM Plex Mono", size: 8.5, fill: "#4E6478", anchor: "end" }));
    parts.push(meter(rightX + rightW - 70, sy + 9, 52, s.cred, 1, s.cred >= 0.85 ? T.colour.stateOk : T.colour.textTertiary, { h: 2.5 }));
  });

  return g({}, parts);
}

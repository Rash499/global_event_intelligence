/**
 * Screen 2 — Operations Overview.
 *
 * Mirrors components/workspace/OverviewView.jsx: stat grid over the live
 * digest, severity mix, convergence clusters, anomalies and the ranked
 * signal list. Every figure is a stored-event count and says so.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, rule, icon, circle, dot, meter, path, line, textWidth } from "../svgkit.js";
import { appShell } from "../chrome.js";
import { button, panel, statTile, sectionLabel, divider } from "../components.js";
import { RAIL, HEADER } from "../chrome.js";

export const W = 1512;
export const H = 982;

const SEV = (s) =>
  s >= 8.5 ? T.colour.sevCritical : s >= 6.5 ? T.colour.sevHigh : s >= 4.5 ? T.colour.sevModerate : s >= 2.5 ? T.colour.sevLow : T.colour.sevMinimal;

export function overviewScreen() {
  const W = 1512;
  const H = 982;
  const mainX = RAIL;
  const mainY = HEADER;
  const contentX = mainX + 24;
  const contentW = W - contentX - 24;
  const parts = [appShell(W, H, { activeId: "overview" })];

  /* ---------------- View head ---------------- */
  let y = mainY + 30;
  parts.push(eyebrow("OPERATIONS OVERVIEW", contentX, y));
  y += 28;
  parts.push(text("Global situation", contentX, y, { size: 24, weight: 600, ls: -0.5, fill: T.colour.textPrimary }));

  // head meta, right-aligned
  const metaY = y - 10;
  const refreshBtnW = 84;
  const refreshX = W - 24 - refreshBtnW;
  parts.push(button("Refresh", refreshX, metaY, { w: refreshBtnW, variant: "secondary", h: 30 }));
  const updLabel = "Updated 2m ago";
  const updW = textWidth(updLabel, { size: 10, family: "IBM Plex Mono" });
  parts.push(dot(refreshX - 22 - updW, metaY + 15, 3, T.colour.stateOk, { glow: true }));
  parts.push(text(updLabel, refreshX - 16 - updW, metaY + 18, { family: "IBM Plex Mono", size: 10, fill: T.colour.textTertiary }));

  y += 20;
  parts.push(text("Counts come from stored events and articles. “Last ingestion” shows how fresh the picture is — an empty", contentX, y, { size: 11.5, fill: T.colour.textTertiary }));
  y += 16;
  parts.push(text("feed means nothing was collected, not that nothing happened.", contentX, y, { size: 11.5, fill: T.colour.textTertiary }));

  /* ---------------- Stat grid (8 stats, 4 x 2) ---------------- */
  y += 26;
  const statsRow1 = [
    { label: "Active events", value: "2,418", hint: "not resolved or archived" },
    { label: "Events last 24h", value: "612", hint: "by occurrence time" },
    { label: "Critical severity", value: "34", hint: "severity ≥ 8.5", tone: T.colour.sevCritical },
    { label: "High confidence", value: "807", hint: "evidence score ≥ 0.75", tone: T.colour.stateOk },
  ];
  const statsRow2 = [
    { label: "Developing / escalating", value: "126", hint: "state changed in 48h", tone: T.colour.stateWarn },
    { label: "Countries affected", value: "96", hint: "of 177 with geometry" },
    { label: "Open alerts", value: "7", hint: "unacknowledged", tone: T.colour.sevHigh },
    { label: "Anomalies detected", value: "12", hint: "vs 30-day baseline", tone: T.colour.stateWarn },
  ];
  const statW = (contentW - 3 * 12) / 4;
  const statH = 84;
  [...statsRow1, ...statsRow2].forEach((s, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    parts.push(statTile(contentX + col * (statW + 12), y + row * (statH + 12), statW, statH, s));
  });
  y += statH * 2 + 12 + 26;

  /* ---------------- Two-column body ---------------- */
  const leftW = contentW * 0.62;
  const rightW = contentW - leftW - 20;
  const rightX = contentX + leftW + 20;
  const bodyY = y;
  const bodyH = H - bodyY - 24;

  /* Severity mix */
  const mixH = 206;
  parts.push(panel(contentX, bodyY, leftW, mixH));
  parts.push(eyebrow("ALL STORED EVENTS", contentX + 18, bodyY + 24));
  parts.push(text("Severity mix", contentX + 18, bodyY + 44, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("2,418 assessed", contentX + leftW - 18, bodyY + 44, { family: "IBM Plex Mono", size: 10, fill: T.colour.textTertiary, anchor: "end" }));

  const mix = [
    { label: "Critical", range: "8.5 – 10", count: 34, colour: T.colour.sevCritical },
    { label: "High", range: "6.5 – 8.4", count: 201, colour: T.colour.sevHigh },
    { label: "Moderate", range: "4.5 – 6.4", count: 684, colour: T.colour.sevModerate },
    { label: "Low", range: "2.5 – 4.4", count: 1_022, colour: T.colour.sevLow },
    { label: "Minimal", range: "0 – 2.4", count: 477, colour: T.colour.sevMinimal },
  ];
  const maxCount = Math.max(...mix.map((m) => m.count));
  const barX = contentX + 108;
  const barW = leftW - 96 - 168;
  mix.forEach((m, i) => {
    const by = bodyY + 74 + i * 22;
    parts.push(text(m.label, contentX + 18, by + 4, { size: 10.5, weight: 500, fill: T.colour.textSecondary }));
    parts.push(text(m.range, barX - 12, by + 4, { family: "IBM Plex Mono", size: 8.5, fill: "#4E6478", anchor: "end" }));
    parts.push(rect(barX, by - 5, barW, 12, { rx: 3, fill: "#0F1C29" }));
    parts.push(rect(barX, by - 5, Math.max(3, (m.count / maxCount) * barW), 12, { rx: 3, fill: m.colour, opacity: 0.85 }));
    parts.push(text(m.count.toLocaleString("en-US"), contentX + leftW - 92, by + 4, { family: "IBM Plex Mono", size: 10, weight: 500, fill: T.colour.textPrimary, anchor: "end" }));
    parts.push(text(`${((m.count / 2418) * 100).toFixed(1)}%`, contentX + leftW - 18, by + 4, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));
  });
  parts.push(text("Severity is assessed per event from physical magnitude, casualties, geographic scale and duration.", contentX + 18, bodyY + mixH - 14, { size: 9, fill: "#4E6478" }));

  /* Convergence */
  const convY = bodyY + mixH + 16;
  const convH = bodyH - mixH - 16;
  parts.push(panel(contentX, convY, leftW, convH));
  parts.push(eyebrow("GEOGRAPHIC CONVERGENCE", contentX + 18, convY + 24));
  parts.push(text("Clusters forming now", contentX + 18, convY + 44, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("3+ categories in 7 days", contentX + leftW - 18, convY + 44, { family: "IBM Plex Mono", size: 9.5, fill: T.colour.textTertiary, anchor: "end" }));

  const clusters = [
    {
      country: "Palestine",
      iso: "PS",
      cats: ["Armed conflict", "Humanitarian", "Political dev."],
      events: 62,
      sources: 118,
      sev: 9.1,
      delta: "+34%",
      trend: "escalating",
    },
    {
      country: "Ukraine",
      iso: "UA",
      cats: ["Armed conflict", "Energy infra.", "Transportation"],
      events: 94,
      sources: 201,
      sev: 8.7,
      delta: "+12%",
      trend: "escalating",
    },
    {
      country: "Sudan",
      iso: "SD",
      cats: ["Armed conflict", "Humanitarian", "Public health"],
      events: 41,
      sources: 63,
      sev: 8.2,
      delta: "+8%",
      trend: "developing",
    },
    {
      country: "Myanmar",
      iso: "MM",
      cats: ["Protest unrest", "Armed conflict", "Cyber & tech"],
      events: 28,
      sources: 44,
      sev: 7.4,
      delta: "-3%",
      trend: "stable",
    },
    {
      country: "Ethiopia",
      iso: "ET",
      cats: ["Humanitarian", "Severe weather", "Public health"],
      events: 33,
      sources: 51,
      sev: 7.9,
      delta: "+21%",
      trend: "escalating",
    },
    {
      country: "Haiti",
      iso: "HT",
      cats: ["Crime & safety", "Protest unrest", "Humanitarian"],
      events: 24,
      sources: 37,
      sev: 7.6,
      delta: "+9%",
      trend: "developing",
    },
  ];

  clusters.forEach((c, i) => {
    const rowY = convY + 66 + i * 44;
    if (i === 0) parts.push(rect(contentX + 10, rowY - 12, leftW - 20, 42, { rx: 6, fill: "rgba(66,201,255,0.045)" }));
    parts.push(rect(contentX + 18, rowY - 4, 3, 28, { rx: 1.5, fill: SEV(c.sev) }));
    parts.push(text(c.country, contentX + 30, rowY + 6, { size: 12, weight: 600, fill: T.colour.textPrimary }));
    parts.push(text(c.iso, contentX + 30 + textWidth(c.country, { size: 12, weight: 600 }) + 7, rowY + 6, {
      family: "IBM Plex Mono",
      size: 8.5,
      fill: T.colour.textTertiary,
    }));
    parts.push(text(c.cats.join(" · "), contentX + 30, rowY + 21, { size: 9.5, fill: T.colour.textTertiary }));

    const colEvents = contentX + leftW - 268;
    const colDelta = contentX + leftW - 158;
    const colScore = contentX + leftW - 92;
    parts.push(text(`${c.events} events`, colEvents, rowY + 6, { family: "IBM Plex Mono", size: 10, fill: T.colour.textSecondary }));
    parts.push(text(`${c.sources} sources`, colEvents, rowY + 21, { family: "IBM Plex Mono", size: 9, fill: T.colour.textTertiary }));
    parts.push(text(c.delta, colDelta, rowY + 6, {
      family: "IBM Plex Mono",
      size: 10,
      fill: c.delta.startsWith("\u2212") ? T.colour.stateOk : T.colour.sevHigh,
    }));
    parts.push(text(c.trend, colDelta, rowY + 21, { size: 9, fill: T.colour.textTertiary }));
    parts.push(meter(colScore, rowY + 3, 56, c.sev, 10, SEV(c.sev), { h: 3 }));
    parts.push(text(c.sev.toFixed(1), colScore, rowY + 21, { family: "IBM Plex Mono", size: 9.5, fill: SEV(c.sev) }));
    if (i < clusters.length - 1) rule(contentX + 18, rowY + 33, leftW - 36, "#101F2E");
  });
  parts.push(text("Convergence = three or more distinct categories reported in the same country within seven days.", contentX + 18, convY + convH - 16, { size: 9, fill: "#4E6478" }));

  /* ---------------- Right column ---------------- */
  const riskH = 228;
  parts.push(panel(rightX, bodyY, rightW, riskH));
  parts.push(eyebrow("COUNTRY RISK", rightX + 18, bodyY + 24));
  parts.push(text("Highest instability", rightX + 18, bodyY + 44, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("7d change", rightX + rightW - 18, bodyY + 44, { family: "IBM Plex Mono", size: 8.5, fill: T.colour.textTertiary, anchor: "end" }));

  const risks = [
    { name: "Palestine", score: 9.4, delta: "+1.2" },
    { name: "Sudan", score: 8.9, delta: "+0.7" },
    { name: "Ukraine", score: 8.6, delta: "+0.3" },
    { name: "Yemen", score: 8.2, delta: "-0.4" },
    { name: "Myanmar", score: 7.9, delta: "+0.5" },
    { name: "Haiti", score: 7.6, delta: "+0.9" },
  ];
  risks.forEach((r, i) => {
    const ry = bodyY + 70 + i * 25;
    parts.push(text(String(i + 1).padStart(2, "0"), rightX + 18, ry, { family: "IBM Plex Mono", size: 9, fill: "#4E6478" }));
    parts.push(text(r.name, rightX + 40, ry, { size: 11, weight: 500, fill: T.colour.textSecondary }));
    parts.push(meter(rightX + 132, ry - 4, rightW - 132 - 104, r.score, 10, SEV(r.score), { h: 4 }));
    parts.push(text(r.score.toFixed(1), rightX + rightW - 48, ry, { family: "IBM Plex Mono", size: 10.5, weight: 500, fill: SEV(r.score), anchor: "end" }));
    parts.push(text(r.delta, rightX + rightW - 18, ry, {
      family: "IBM Plex Mono",
      size: 9,
      fill: r.delta.startsWith("-") ? T.colour.stateOk : T.colour.sevHigh,
      anchor: "end",
    }));
  });

  // Anomalies
  const anomY = bodyY + riskH + 16;
  const anomH = 180;
  parts.push(panel(rightX, anomY, rightW, anomH));
  parts.push(eyebrow("ANOMALIES", rightX + 18, anomY + 24));
  parts.push(text("Beyond baseline", rightX + 18, anomY + 44, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(rect(rightX + rightW - 44, anomY + 30, 26, 16, { rx: 8, fill: "rgba(245,208,107,0.14)", stroke: "rgba(245,208,107,0.35)", "stroke-width": 1 }));
  parts.push(text("12", rightX + rightW - 31, anomY + 41.5, { family: "IBM Plex Mono", size: 8.5, weight: 600, fill: T.colour.stateWarn, anchor: "middle" }));

  const anomalies = [
    { sig: "3.4×", label: "Fatality reports, Gaza", base: "baseline 34/wk" },
    { sig: "2.8×", label: "Grid-failure mentions, Ukraine", base: "baseline 12/wk" },
    { sig: "2.2×", label: "Cholera mentions, Sudan", base: "baseline 6/wk" },
    { sig: "1.9×", label: "Border incidents, Sahel", base: "baseline 9/wk" },
  ];
  anomalies.forEach((a, i) => {
    const ay = anomY + 72 + i * 28;
    parts.push(text(a.sig, rightX + 18, ay, { family: "IBM Plex Mono", size: 9.5, weight: 600, fill: T.colour.stateWarn }));
    parts.push(text(a.label, rightX + 60, ay, { size: 10.5, fill: T.colour.textSecondary }));
    parts.push(text(a.base, rightX + rightW - 18, ay, { family: "IBM Plex Mono", size: 8.5, fill: "#4E6478", anchor: "end" }));
    if (i < anomalies.length - 1) rule(rightX + 18, ay + 16, rightW - 36, "#101F2E");
  });

  // Provider freshness
  const provY = anomY + anomH + 16;
  const provH = H - 24 - provY;
  parts.push(panel(rightX, provY, rightW, provH));
  parts.push(eyebrow("PROVIDER FRESHNESS", rightX + 18, provY + 24));
  parts.push(text("Collection health", rightX + 18, provY + 44, { size: 13.5, weight: 600, fill: T.colour.textPrimary }));
  parts.push(text("16/16 live", rightX + rightW - 18, provY + 44, { family: "IBM Plex Mono", size: 9, fill: T.colour.stateOk, anchor: "end" }));

  const providers = [
    { name: "GDELT", age: "4m", ok: true },
    { name: "Google News RSS", age: "9m", ok: true },
    { name: "ReliefWeb", age: "21m", ok: true },
    { name: "ACLED", age: "2h", ok: false },
    { name: "USGS", age: "12m", ok: true },
  ];
  providers.forEach((p, i) => {
    const py = provY + 70 + i * 20;
    parts.push(dot(rightX + 21, py - 3.5, 3, p.ok ? T.colour.stateOk : T.colour.stateWarn, { glow: true }));
    parts.push(text(p.name, rightX + 34, py, { size: 10, fill: T.colour.textSecondary }));
    parts.push(text(p.age, rightX + rightW - 18, py, { family: "IBM Plex Mono", size: 9, fill: p.ok ? T.colour.textTertiary : T.colour.stateWarn, anchor: "end" }));
  });

  return g({}, parts);
}

/**
 * Login screen — "modern web app" direction.
 *
 * Explicit route back to the sign-in template from the workspace. One centred
 * card on a dark, softly-lit canvas: pill tabs, 52px fields with leading
 * icons, a full-width solid primary, a divider and a secondary action.
 * Product credibility comes from a single stat row and a mini globe, not a
 * full-width marketing panel.
 */
import { TOKENS as T } from "../theme.js";
import { g, rect, text, eyebrow, icon, circle, path, line, textWidth } from "../svgkit.js";
import { brandMark } from "../chrome.js";
import { orthographic } from "../world.js";

const W = 1280;
const H = 860;

const GLOBE = { cx: W * 0.66, cy: 466, r: 292 };

function stat(label, value, x, y, { colour = T.colour.textPrimary } = {}) {
  return g({}, [
    text(value, x, y, { size: 19, weight: 600, ls: -0.4, fill: colour, anchor: "middle", family: "IBM Plex Mono" }),
    text(label, x, y + 17, { size: 9, ls: 1.1, fill: T.colour.textTertiary, anchor: "middle" }),
  ]);
}

export function loginScreenModern() {
  const parts = [];

  /* ---------------- canvas ---------------- */
  parts.push({
    raw: `<defs>
      <radialGradient id="glowTop" cx="52%" cy="-6%" r="78%">
        <stop offset="0%" stop-color="#2E7FC4" stop-opacity="0.30"/>
        <stop offset="30%" stop-color="#20608F" stop-opacity="0.16"/>
        <stop offset="62%" stop-color="#13324C" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="#04080F" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="glowViolet" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#7E5BFF" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#7E5BFF" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="globeHalo" cx="50%" cy="50%" r="50%">
        <stop offset="62%" stop-color="#42C9FF" stop-opacity="0"/>
        <stop offset="86%" stop-color="#42C9FF" stop-opacity="0.10"/>
        <stop offset="100%" stop-color="#42C9FF" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="globeFade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#04080F" stop-opacity="0"/>
        <stop offset="45%" stop-color="#04080F" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#04080F" stop-opacity="1"/>
      </linearGradient>
    </defs>`,
  });
  parts.push(rect(0, 0, W, H, { fill: "#04080F" }));
  parts.push(rect(0, 0, W, H, { fill: "url(#glowTop)" }));
  parts.push({ tag: "ellipse", cx: W * 0.9, cy: H * 0.9, rx: W * 0.42, ry: H * 0.5, fill: "url(#glowViolet)" });

  /* ---------------- brand (top-left) ---------------- */
  parts.push(brandMark(40, 34, 26, T.colour.accent));
  parts.push(text("GLOBAL EVENT", 76, 45, { size: 10.5, weight: 600, ls: 0.9, fill: T.colour.textPrimary }));
  parts.push(text("INTELLIGENCE", 76, 58, { size: 10.5, weight: 600, ls: 0.9, fill: T.colour.accent }));

  // top-right status
  parts.push(rect(W - 172, 38, 132, 26, { rx: 13, fill: "rgba(87,224,174,0.07)", stroke: "rgba(87,224,174,0.24)", "stroke-width": 1 }));
  parts.push(circle(W - 158, 51, 3.2, { fill: T.colour.stateOk }));
  parts.push(circle(W - 158, 51, 6.5, { fill: T.colour.stateOk, opacity: 0.14 }));
  parts.push(text("16 / 16 providers live", W - 148, 55, { size: 9.5, weight: 500, fill: "#8FE3C4" }));

  /* ---------------- globe ---------------- */
  const globe = orthographic(GLOBE, { lon0: -14, lat0: 18 });
  // atmosphere
  parts.push(circle(GLOBE.cx, GLOBE.cy, GLOBE.r * 1.45, { fill: "url(#globeHalo)" }));
  parts.push(circle(GLOBE.cx, GLOBE.cy, GLOBE.r, { fill: "#071624" }));
  // land
  parts.push(
    g({}, [
      path(globe.countries.map((c) => c.d).join(""), { fill: "#173B52", stroke: "#2E6E8F", "stroke-width": 0.6 }),
    ])
  );
  // graticule
  for (let lat = -75; lat <= 75; lat += 15) {
    const pts = [];
    for (let lon = -180; lon <= 180; lon += 4) pts.push(globe.projectPoint(lon, lat));
    const visible = pts.filter((p) => p.z > 0.02);
    if (visible.length > 2) {
      parts.push(path(`M${visible.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`, {
        fill: "none",
        stroke: "#2C5B7A",
        "stroke-width": 0.4,
        opacity: 0.35,
      }));
    }
  }
  // rim
  parts.push(circle(GLOBE.cx, GLOBE.cy, GLOBE.r, { fill: "none", stroke: "#3A87AD", "stroke-width": 1.1, opacity: 0.8 }));
  parts.push(circle(GLOBE.cx, GLOBE.cy, GLOBE.r - 1, { fill: "none", stroke: "#42C9FF", "stroke-width": 0.6, opacity: 0.35 }));

  // event markers on the visible hemisphere
  const marks = [
    [30.5, 50.4, 9.1, "Kyiv"],
    [34.8, 32.1, 9.4, "Gaza"],
    [51.4, 35.7, 7.4, "Tehran"],
    [31.2, 30.0, 5.6, "Cairo"],
    [-74.1, 4.7, 6.1, "Bogotá"],
    [-77.0, -12.0, 5.2, "Lima"],
    [28.0, -26.2, 6.0, "Johannesburg"],
    [3.4, 6.5, 6.9, "Lagos"],
    [-0.13, 51.5, 4.6, "London"],
    [13.4, 52.5, 4.0, "Berlin"],
    [-3.7, 40.4, 3.6, "Madrid"],
    [38.7, 9.0, 7.9, "Addis"],
    [44.4, 33.3, 8.2, "Baghdad"],
    [49.0, 15.5, 6.3, "Yemen"],
    [72.8, 19.1, 5.8, "Mumbai"],
    [118.2, 14.6, 5.7, "Manila"],
    [106.8, -6.2, 5.5, "Jakarta"],
  ];
  const sev = (s) => (s >= 8.5 ? T.colour.sevCritical : s >= 6.5 ? T.colour.sevHigh : s >= 4.5 ? T.colour.sevModerate : T.colour.sevLow);
  for (const [lon, lat, severity] of marks) {
    const p = globe.projectPoint(lon, lat);
    if (p.z <= 0.06) continue;
    const depth = 0.45 + p.z * 0.55;
    const colour = sev(severity);
    parts.push(circle(p.x, p.y, 10, { fill: colour, opacity: 0.09 * depth }));
    parts.push(circle(p.x, p.y, 5, { fill: colour, opacity: 0.2 * depth }));
    parts.push(circle(p.x, p.y, 2.3, { fill: colour, opacity: depth }));
  }
  // fade the globe into the canvas at the bottom so it reads as atmosphere
  parts.push(rect(0, GLOBE.cy + GLOBE.r - 330, W, 330, { fill: "url(#globeFade)" }));

  /* ---------------- headline ---------------- */
  const cx = W / 2;
  parts.push(text("See the signals.", cx, 150, { size: 44, weight: 600, ls: -1.2, fill: "#F2F9FF", anchor: "middle" }));
  parts.push(text("Understand the story.", cx, 194, { size: 44, weight: 600, ls: -1.2, fill: "#7BA8C7", anchor: "middle" }));
  parts.push(
    text("Live global events, emerging risks and the connections between them — one workspace for analysts.", cx, 228, {
      size: 12.5,
      fill: "#8BA3B6",
      anchor: "middle",
    })
  );

  /* ---------------- card ---------------- */
  const cardW = 420;
  const cardH = 396;
  const cardX = cx - cardW / 2;
  const cardY = 292;

  // card body
  parts.push(rect(cardX, cardY, cardW, cardH, { rx: 18, fill: "rgba(8,16,26,0.88)", stroke: "rgba(120,180,220,0.16)", "stroke-width": 1 }));
  // subtle inner top highlight
  parts.push(rect(cardX + 1, cardY + 1, cardW - 2, 1, { fill: "rgba(255,255,255,0.06)" }));

  const ix = cardX + 32;
  const iw = cardW - 64;

  parts.push(text("YOUR INTELLIGENCE DESK", ix, cardY + 34, { size: 9, weight: 600, ls: 1.5, fill: T.colour.accent }));
  parts.push(text("Sign in", ix, cardY + 64, { size: 24, weight: 600, ls: -0.6, fill: T.colour.textPrimary }));
  parts.push(
    text("Follow events and join the discussion.", ix, cardY + 84, {
      size: 11.5,
      fill: T.colour.textTertiary,
    })
  );

  // pill tabs
  const tabW = iw / 2;
  const tabY = cardY + 102;
  parts.push(rect(ix, tabY, iw, 34, { rx: 17, fill: "#0B1723", stroke: T.colour.line, "stroke-width": 1 }));
  parts.push(rect(ix + 3, tabY + 3, tabW - 3, 28, { rx: 14, fill: "rgba(66,201,255,0.13)", stroke: "rgba(66,201,255,0.32)", "stroke-width": 1 }));
  parts.push(text("Sign in", ix + tabW / 2, tabY + 21, { size: 11, weight: 600, fill: "#DFF2FF", anchor: "middle" }));
  parts.push(text("Register", ix + tabW + tabW / 2, tabY + 21, { size: 11, weight: 500, fill: "#7D95A8", anchor: "middle" }));

  // email field
  const fY = tabY + 52;
  parts.push(text("EMAIL", ix, fY + 11, { size: 9, weight: 600, ls: 1, fill: T.colour.textTertiary }));
  const inY = fY + 20;
  parts.push(rect(ix, inY, iw, 44, { rx: 10, fill: "#060F19", stroke: "#1B3145", "stroke-width": 1 }));
  parts.push(icon("globe", ix + 14, inY + 14, { size: 15, colour: "#5A7488" }));
  parts.push(text("you@example.com", ix + 38, inY + 27, { size: 12, fill: "#566D80" }));

  // password field (focused)
  const pY = inY + 56;
  parts.push(text("PASSWORD", ix, pY + 0, { size: 9, weight: 600, ls: 1, fill: T.colour.textTertiary }));
  const pinY = pY + 9;
  parts.push(rect(ix, pinY, iw, 44, { rx: 10, fill: "#060F19", stroke: T.colour.accent, "stroke-width": 1.4 }));
  parts.push(rect(ix - 2, pinY - 2, iw + 4, 48, { rx: 12, fill: "none", stroke: "rgba(66,201,255,0.18)", "stroke-width": 2 }));
  parts.push(icon("list", ix + 14, pinY + 15, { size: 15, colour: "#5A7488" }));
  // masked dots
  for (let i = 0; i < 8; i += 1) {
    parts.push(circle(ix + 42 + i * 9, pinY + 22, 2.6, { fill: "#A9BECE" }));
  }
  parts.push(text("SHOW", ix + iw - 16, pinY + 26, { size: 8.5, weight: 600, ls: 0.8, fill: "#7D95A8", anchor: "end" }));

  // remember + forgot
  const rowY = pinY + 62;
  parts.push(rect(ix, rowY - 8, 14, 14, { rx: 4, fill: T.colour.accent, stroke: "none" }));
  parts.push(path(`M${ix + 3.4} ${rowY - 1}l2.4 2.6 4.6-5`, { stroke: "#04121C", "stroke-width": 1.7, fill: "none" }));
  parts.push(text("Remember me", ix + 22, rowY + 2, { size: 10.5, fill: T.colour.textSecondary }));
  parts.push(text("Forgot password?", ix + iw, rowY + 2, { size: 10.5, weight: 500, fill: T.colour.accent, anchor: "end" }));

  // primary button
  const btnY = rowY + 20;
  parts.push(rect(ix, btnY, iw, 46, { rx: 10, fill: T.colour.accent }));
  {
    const label = "Sign in to the map";
    const labelW = textWidth(label, { size: 12.5, weight: 600 });
    const groupW = labelW + 8 + 15;
    const startX = ix + (iw - groupW) / 2;
    parts.push(text(label, startX, btnY + 28, { size: 12.5, weight: 600, fill: "#04121C" }));
    parts.push(icon("arrowRight", startX + labelW + 8, btnY + 15, { size: 15, colour: "#04121C", strokeWidth: 2 }));
  }

  // footer note sits under the card, clear of the primary action
  parts.push(
    text("Accounts are required to like or comment on events.", cx, cardY + cardH + 24, {
      size: 9.5,
      fill: "#5A7488",
      anchor: "middle",
    })
  );

  /* ---------------- stat row under the card ---------------- */
  const statsY = cardY + cardH + 84;
  const stats = [
    ["SIGNALS TRACKED", "12,904", T.colour.textPrimary],
    ["CRITICAL NOW", "34", T.colour.sevCritical],
    ["COUNTRIES", "177", T.colour.textPrimary],
    ["PROVIDERS", "16", T.colour.stateOk],
  ];
  const gap = 176;
  stats.forEach(([label, value, colour], i) => {
    parts.push(stat(label, value, cx + (i - (stats.length - 1) / 2) * gap, statsY, { colour }));
    if (i < stats.length - 1) {
      parts.push(rect(cx + (i - (stats.length - 1) / 2) * gap + gap / 2, statsY - 15, 1, 24, { fill: "rgba(120,180,220,0.10)" }));
    }
  });

  /* ---------------- footer ---------------- */
  parts.push(text("GLOBAL EVENT INTELLIGENCE", 40, H - 26, { size: 8, weight: 600, ls: 1.4, fill: "#3E5568" }));
  parts.push(text("NEWS · WEATHER · CONTEXT", W / 2, H - 26, { size: 8, weight: 600, ls: 1.4, fill: "#3E5568", anchor: "middle" }));
  parts.push(text("FASTAPI · SQLITE · LIVE SOURCES", W - 40, H - 26, { size: 8, weight: 600, ls: 1.4, fill: "#3E5568", anchor: "end" }));

  return g({}, parts);
}

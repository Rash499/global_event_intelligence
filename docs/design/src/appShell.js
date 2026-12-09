/**
 * Faithful application shell — the real chrome, not the design system's.
 *
 * Every measurement here is taken from the application CSS, not from the
 * Figma design system:
 *
 *   header   52px, flex 0 0 52px, rgba(4,14,25,.94)        shell.css:48
 *   rail     68px collapsed / 218px expanded                shell.css:95,109
 *   drawer   232px fixed, top 52px, translateX(-105%)       shell.css:220-241
 *   sheet    fixed bottom, max-height 72dvh, radius 16 16 0 shell.css (workspace)
 *   canvas   58dvh, min 380px at <=860px                    workspace.css
 *   panel    overlay at <=860px, docked above                workspace.css:1267
 *
 * The app is dark-only and uses the tokens generated from this repo's
 * theme.js, so the palettes agree by construction.
 */
import { TOKENS as T } from "./theme.js";
import { g, rect, text, rule, circle, path, textWidth, icon } from "./svgkit.js";

export const C = T.colour;
export const MONO = "IBM Plex Mono";

/* Real application geometry ------------------------------------------- */
export const APP = {
  header: 52,
  rail: 68,
  railExpanded: 218,
  drawer: 232,
  desktopW: 1512,
  desktopH: 982,
  tabletW: 1024,
  tabletH: 768,
  mobileW: 390,
  mobileH: 844,
  canvasH: 901,
};

/**
 * Severity palette used by the recreation screens.
 *
 * CORRECTED: this previously mirrored a drifted copy of the palette
 * (`#ff5d7a`, `#ff9f43`, …) and claimed to be "the application's own severity
 * palette (format.jsx severityColour)". That was wrong. The running app's
 * `severityColour()` resolves from the shared PALETTE and matches the tokens
 * exactly; the drifted values live in MapView.jsx, the weather layer and
 * country.css. The recreation should show the product as it behaves, not as its
 * defects look. Now bound to the design-system tokens.
 */
export const SEV = {
  critical: C.sevCritical,
  high: C.sevHigh,
  moderate: C.sevModerate,
  low: C.sevLow,
  minimal: C.sevMinimal,
  unassessed: C.sevUnassessed,
};

export const SEV_LABEL = {
  critical: "Critical",
  high: "High",
  moderate: "Moderate",
  low: "Low",
  minimal: "Minimal",
  unassessed: "Unassessed",
};

/** Rail sections, grouped exactly as workspaceNav.js exports them. */
export const SECTIONS = [
  { group: "Monitor", id: "map", label: "Global Map", glyph: "globe" },
  { group: "Monitor", id: "events", label: "Events", glyph: "list" },
  { group: "Monitor", id: "alerts", label: "Alerts", glyph: "bell" },
  { group: "Analyse", id: "countries", label: "Countries", glyph: "flag" },
  { group: "Analyse", id: "entities", label: "Entities", glyph: "nodes" },
  { group: "Analyse", id: "historical", label: "Historical Intelligence", glyph: "clock" },
  { group: "Operate", id: "reports", label: "Reports", glyph: "doc" },
  { group: "Operate", id: "providers", label: "Providers", glyph: "plug" },
  { group: "Operate", id: "system", label: "System", glyph: "gear" },
  { group: "Operate", id: "evaluation", label: "Evaluation", glyph: "check" },
];

/* ------------------------------------------------------------------ */
/* Header                                                              */
/* ------------------------------------------------------------------ */

/**
 * 52px header. Order follows WorkspaceHeader.jsx: burger (mobile only),
 * brand, spacer, search, health pill, live status, alert badge, collect,
 * account.
 */
export function appHeader(x, y, w, {
  active = "map",
  compact = false,
  burger = false,
  alertCount = 2,
  health = "ok",
  account = "AR",
  accountName = "A. Rossi",
} = {}) {
  const parts = [
    rect(x, y, w, APP.header, { fill: "rgba(4,14,25,0.94)" }),
    rect(x, y + APP.header - 1, w, 1, { fill: C.line }),
  ];
  let cx = x + 12;

  // Phone width: the full cluster cannot fit, so the header drops to the
  // controls a phone actually keeps (shell.css:220 hides the rest).
  if (w <= 480) {
    parts.push(rect(cx, y + 10, 34, 32, { rx: 8, fill: "transparent", stroke: C.line, "stroke-width": 1 }));
    parts.push(icon("list", cx + 9, y + 18, { size: 15, colour: C.textPrimary }));
    parts.push(circle(cx + 52, y + 26, 10, { fill: "none", stroke: C.accent, "stroke-width": 1.4 }));
    parts.push(circle(cx + 52, y + 26, 4.6, { fill: "none", stroke: C.accent, "stroke-width": 1, opacity: 0.6 }));
    parts.push(circle(cx + 52, y + 26, 1.8, { fill: C.accent }));
    let rx2 = x + w - 10;
    parts.push(rect(rx2 - 32, y + 10, 32, 32, { rx: 16, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(account, rx2 - 16, y + 31, { size: 10.5, weight: 700, fill: C.textPrimary, anchor: "middle" }));
    rx2 -= 42;
    if (alertCount > 0) {
      parts.push(rect(rx2 - 40, y + 12, 40, 28, { rx: 999, fill: "rgba(245,158,11,0.10)", stroke: "rgba(245,158,11,0.45)", "stroke-width": 1 }));
      parts.push(icon("bell", rx2 - 33, y + 18, { size: 13, colour: "#fcd9a0" }));
      parts.push(text(String(alertCount), rx2 - 17, y + 30, { size: 11, weight: 700, fill: "#fcd9a0" }));
      rx2 -= 48;
    }
    parts.push(rect(rx2 - 56, y + 14, 56, 24, { rx: 999, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(circle(rx2 - 44, y + 26, 3.2, { fill: C.stateOk }));
    parts.push(text("Live", rx2 - 34, y + 30, { size: 10, weight: 600, fill: C.textSecondary }));
    return g({ name: "App header · phone" }, parts);
  }

  if (burger) {
    parts.push(rect(cx, y + 10, 96, 32, { rx: 9, fill: "transparent", stroke: C.line, "stroke-width": 1 }));
    parts.push(icon("list", cx + 10, y + 18, { size: 16, colour: C.textSecondary }));
    parts.push(text("Sections", cx + 32, y + 31, { size: 12, weight: 700, fill: C.textPrimary }));
    cx += 108;
  } else {
    // navbar-orbit brand mark: three rings
    parts.push(circle(cx + 11, y + 26, 9, { fill: "none", stroke: C.accent, "stroke-width": 1.3, opacity: 0.9 }));
    parts.push(circle(cx + 11, y + 26, 4.2, { fill: "none", stroke: C.accent, "stroke-width": 1, opacity: 0.55 }));
    parts.push(circle(cx + 11, y + 26, 1.7, { fill: C.accent }));
    parts.push(text("Global Intelligence", cx + 28, y + 24, { size: 14, weight: 700, fill: C.textPrimary, ls: 0.1 }));
    if (!compact) {
      parts.push(text("OPERATIONS WORKSPACE", cx + 28, y + 37, {
        size: 8.5, weight: 600, ls: 1.5, fill: C.textTertiary,
      }));
    }
    cx += compact ? 200 : 214;
  }

  // Right cluster, laid out from the right edge inwards.
  const avatarW = 112;
  let rx = x + w - 12;

  parts.push(rect(rx - 34, y + 9, 34, 34, { rx: 17, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(text(account, rx - 17, y + 31, { size: 11, weight: 700, fill: C.textPrimary, anchor: "middle" }));
  if (!compact) {
    parts.push(text(accountName, rx - 44, y + 24, { size: 11.5, weight: 600, fill: C.textPrimary, anchor: "end" }));
    parts.push(text("ONLINE", rx - 44, y + 36, { size: 8, weight: 600, ls: 1.2, fill: C.stateOk, anchor: "end" }));
  }
  rx -= avatarW;

  // Collect
  const collectW = compact ? 34 : 86;
  parts.push(rect(rx - collectW, y + 10, collectW, 32, { rx: 8, fill: C.accent, stroke: C.accent }));
  parts.push(icon("plus", rx - collectW + 12, y + 18, { size: 14, colour: C.textInverse }));
  if (!compact) parts.push(text("Collect", rx - collectW + 32, y + 31, { size: 12, weight: 700, fill: C.textInverse }));
  rx -= collectW + 10;

  // Alert badge (only when alertCount > 0)
  if (alertCount > 0) {
    parts.push(rect(rx - 52, y + 11, 52, 30, { rx: 999, fill: "rgba(245,158,11,0.10)", stroke: "rgba(245,158,11,0.45)", "stroke-width": 1 }));
    parts.push(icon("bell", rx - 44, y + 18, { size: 14, colour: "#fcd9a0" }));
    parts.push(text(String(alertCount), rx - 26, y + 31, { size: 12, weight: 700, fill: "#fcd9a0" }));
    rx -= 62;
  }

  // Live status pill
  const liveW = 92;
  parts.push(rect(rx - liveW, y + 14, liveW, 24, { rx: 999, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  if (!compact) {
    parts.push(circle(rx - liveW + 12, y + 26, 3.4, { fill: C.stateOk }));
    parts.push(text("Live", rx - liveW + 21, y + 30, { size: 10.5, weight: 600, fill: C.textSecondary }));
    parts.push(text("12", rx - 14, y + 30, { size: 10.5, weight: 700, fill: C.accent, anchor: "end" }));
  } else {
    parts.push(circle(rx - liveW / 2, y + 26, 3.4, { fill: C.stateOk }));
  }
  rx -= liveW + 10;

  // Provider health
  const tone = health === "ok" ? C.stateOk : health === "warn" ? C.stateWarn : health === "danger" ? C.stateDanger : C.textTertiary;
  const healthLabel = health === "ok" ? "Feeds OK" : health === "warn" ? "Feed issues" : "Feeds";
  if (!compact) {
    const hw = 88;
    parts.push(rect(rx - hw, y + 14, hw, 24, { rx: 999, fill: "transparent", stroke: C.line, "stroke-width": 1 }));
    parts.push(circle(rx - hw + 12, y + 26, 3.4, { fill: tone }));
    parts.push(text(healthLabel, rx - hw + 21, y + 30, { size: 10.5, weight: 600, fill: C.textSecondary }));
    rx -= hw + 10;
  }

  // Search
  const searchW = compact ? 34 : 132;
  parts.push(rect(rx - searchW, y + 9, searchW, 34, { rx: 9, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
  parts.push(icon("search", rx - searchW + 11, y + 18, { size: 15, colour: C.textTertiary }));
  if (!compact) {
    parts.push(text("Search", rx - searchW + 32, y + 31, { size: 11.5, fill: C.textTertiary }));
    parts.push(text("Ctrl K", rx - 12, y + 31, { size: 9.5, fill: C.textTertiary, anchor: "end" }));
  }

  return g({ name: `App header · ${active}` }, parts);
}

/* ------------------------------------------------------------------ */
/* Navigation rail                                                     */
/* ------------------------------------------------------------------ */

/** 68px icon strip or 218px expanded rail, with three group labels. */
export function appRail(x, y, h, { active = "map", expanded = false, alertCount = 2 } = {}) {
  const w = expanded ? APP.railExpanded : APP.rail;
  const parts = [
    rect(x, y, w, h, { fill: "rgba(4,14,25,0.9)" }),
    rect(x + w - 1, y, 1, h, { fill: C.line }),
  ];

  let cy = y + 10;
  const groups = ["Monitor", "Analyse", "Operate"];
  for (const group of groups) {
    if (expanded) {
      parts.push(text(group.toUpperCase(), x + 18, cy + 12, {
        size: 9, weight: 600, ls: 1.3, fill: C.textTertiary,
      }));
      cy += 18;
    } else {
      parts.push(rect(x + 24, cy + 6, 20, 1, { fill: C.line }));
      cy += 14;
    }

    for (const item of SECTIONS.filter((s) => s.group === group)) {
      const isActive = item.id === active;
      const itemH = 36;
      if (isActive) {
        parts.push(rect(x + 6, cy, w - 12, itemH, { rx: 8, fill: "rgba(66,201,255,0.10)", stroke: "rgba(66,201,255,0.30)", "stroke-width": 1 }));
        parts.push(rect(x + 6, cy + 7, 2, itemH - 14, { rx: 1, fill: C.accent }));
      }
      parts.push(icon(item.glyph, expanded ? x + 20 : x + w / 2 - 8, cy + 10, {
        size: 17, colour: isActive ? C.accent : C.textSecondary,
      }));
      if (expanded) {
        parts.push(text(item.label, x + 46, cy + 22, {
          size: 11.5, weight: isActive ? 600 : 400,
          fill: isActive ? C.textPrimary : C.textSecondary,
        }));
      }
      if (item.id === "alerts" && alertCount > 0) {
        const bx = expanded ? x + w - 34 : x + w - 20;
        parts.push(circle(bx + 8, cy + 10, 8, { fill: C.stateWarn }));
        parts.push(text(String(alertCount), bx + 8, cy + 13.5, {
          size: 9, weight: 700, fill: C.textInverse, anchor: "middle",
        }));
      }
      cy += itemH + 2;
    }
    cy += 8;
  }

  // Rail collapse toggle
  parts.push(rect(x + 6, y + h - 40, w - 12, 30, { rx: 8, fill: "transparent", stroke: C.line, "stroke-width": 1 }));
  parts.push(icon("chevron", expanded ? x + 20 : x + w / 2 - 8, y + h - 33, {
    size: 15, colour: C.textTertiary,
  }));
  if (expanded) {
    parts.push(text("Collapse", x + 46, y + h - 21, { size: 11, fill: C.textTertiary }));
  }
  return g({ name: `Nav rail · ${expanded ? "expanded" : "collapsed"}` }, parts);
}

/* ------------------------------------------------------------------ */
/* Page frame                                                          */
/* ------------------------------------------------------------------ */

/** The `.ws-view` page head: eyebrow + h1 + optional subtitle + meta. */
export function viewHead(x, y, w, { eyebrow: eye, title, subtitle = null, meta = [] }) {
  const parts = [
    text(eye.toUpperCase(), x, y + 10, { size: 10, weight: 600, ls: 1.4, fill: C.textTertiary }),
    text(title, x, y + 40, { size: 23, weight: 600, ls: -0.3, fill: C.textPrimary }),
  ];
  if (subtitle) {
    parts.push(text(subtitle, x, y + 62, { size: 12, fill: C.textSecondary }));
  }
  let mx = x + w;
  for (const item of [...meta].reverse()) {
    const tw = textWidth(item.label, { size: 11.5 });
    mx -= tw + 12;
    parts.push(text(item.label, mx + tw, y + 40, { size: 11.5, fill: item.tone || C.textTertiary, anchor: "end" }));
    mx -= (item.gap || 8);
  }
  return g({ name: "View head" }, parts);
}

/** The `.ws-panel` card used by every section screen. */
export function appPanel(x, y, w, h, { title, eyebrowLabel, actions = [], footer = null } = {}) {
  const parts = [
    rect(x, y, w, h, { rx: 12, fill: C.panel, stroke: C.line, "stroke-width": 1 }),
  ];
  let bodyY = y + 14;
  if (title || eyebrowLabel) {
    if (eyebrowLabel) {
      parts.push(text(eyebrowLabel.toUpperCase(), x + 16, y + 24, {
        size: 9, weight: 600, ls: 1.3, fill: C.textTertiary,
      }));
    }
    parts.push(text(title, x + 16, eyebrowLabel ? y + 44 : y + 32, {
      size: 14, weight: 600, fill: C.textPrimary, ls: -0.1,
    }));
    let ax = x + w - 16;
    for (const label of [...actions].reverse()) {
      const aw = textWidth(label, { size: 10.5 }) + 20;
      ax -= aw;
      parts.push(rect(ax, y + 18, aw, 24, { rx: 7, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
      parts.push(text(label, ax + aw / 2, y + 34, { size: 10.5, fill: C.textSecondary, anchor: "middle" }));
      ax -= 6;
    }
    bodyY = eyebrowLabel ? y + 58 : y + 44;
    parts.push(rule(x + 16, bodyY - 10, w - 32, C.line));
    bodyY += 4;
  }
  if (footer) {
    parts.push(rule(x + 16, y + h - 26, w - 32, C.line));
    parts.push(text(footer, x + 16, y + h - 10, { size: 10, fill: C.textTertiary }));
  }
  return { node: g({ name: `Panel · ${title || eyebrowLabel || "untitled"}` }, parts), bodyY, bodyX: x + 16, bodyW: w - 32 };
}

/** Stat tile: label / mono value / hint, with an optional tone. */
export function statTile(x, y, w, { label, value, hint = null, tone = null, h = 74 }) {
  const accent =
    tone === "danger" ? C.stateDanger : tone === "warn" ? C.stateWarn : tone === "ok" ? C.stateOk : null;
  const parts = [
    rect(x, y, w, h, { rx: 10, fill: C.raised, stroke: C.line, "stroke-width": 1 }),
    text(label.toUpperCase(), x + 12, y + 20, { size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary }),
    text(String(value), x + 12, y + 48, {
      family: MONO, size: 21, weight: 600, ls: -0.5,
      fill: accent || C.textPrimary,
    }),
  ];
  if (hint) parts.push(text(hint, x + 12, y + h - 8, { size: 9, fill: C.textTertiary }));
  if (accent) parts.push(rect(x, y, 2, h, { rx: 1, fill: accent }));
  return g({ name: `Stat · ${label}` }, parts);
}

/** A row of stat tiles with 12px gaps. */
export function statRow(x, y, w, items, { perRow = items.length, h = 74, gap = 12 } = {}) {
  const tw = (w - gap * (perRow - 1)) / perRow;
  const parts = [];
  items.forEach((item, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    parts.push(statTile(x + col * (tw + gap), y + row * (h + gap), tw, { ...item, h }));
  });
  return g({ name: "Stat row" }, parts);
}

/** Severity badge: colour + the band name, never colour alone. */
export function sevBadge(x, y, key, { label = null, w = null } = {}) {
  const colour = SEV[key] || SEV.unassessed;
  const name = label || SEV_LABEL[key] || "Unassessed";
  const width = w || textWidth(name, { size: 10, weight: 600 }) + 20;
  return g({ name: `Severity badge · ${name}` }, [
    rect(x, y, width, 18, { rx: 999, fill: colour, opacity: 0.16 }),
    rect(x, y, width, 18, { rx: 999, fill: "none", stroke: colour, "stroke-width": 1, opacity: 0.55 }),
    circle(x + 9, y + 9, 2.6, { fill: colour }),
    text(name, x + 16, y + 12.5, { size: 10, weight: 600, fill: colour }),
  ]);
}

/** Neutral state badge (event_state): developing, escalating, resolved... */
export function stateBadge(x, y, label, tone = "muted") {
  const colour = tone === "warn" ? C.stateWarn : tone === "danger" ? C.stateDanger : tone === "ok" ? C.stateOk : C.textTertiary;
  const w = textWidth(label, { size: 10, weight: 600 }) + 16;
  return g({ name: `State badge · ${label}` }, [
    rect(x, y, w, 17, { rx: 4, fill: C.raised, stroke: colour, "stroke-width": 1, opacity: 0.9 }),
    text(label, x + 8, y + 12, { size: 10, weight: 600, fill: colour }),
  ]);
}

/** Tabular list header + rows, the `.ws-table` grammar. */
export function dataTable(x, y, w, { columns, rows, rowH = 32, headH = 26, onRow = null }) {
  const parts = [];
  let cy = y;
  parts.push(rect(x, y, w, headH, { fill: C.raised }));
  let cx = x + 10;
  columns.forEach((col) => {
    const cw = col.w || (w - 20) / columns.length;
    parts.push(text(col.label.toUpperCase(), col.align === "right" ? cx + cw - 10 : cx, cy + 17, {
      size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary,
      anchor: col.align === "right" ? "end" : "start",
    }));
    cx += cw;
  });
  cy += headH;

  rows.forEach((row, r) => {
    const selected = row.__selected;
    if (r % 2 === 1) parts.push(rect(x, cy, w, rowH, { fill: "rgba(16,28,44,0.45)" }));
    if (selected) parts.push(rect(x, cy, w, rowH, { fill: "rgba(66,201,255,0.09)" }));
    if (selected) parts.push(rect(x, cy, 2, rowH, { fill: C.accent }));
    parts.push(rule(x, cy + rowH - 1, w, C.line));
    let rx = x + 10;
    columns.forEach((col, ci) => {
      const cw = col.w || (w - 20) / columns.length;
      const value = row[col.key];
      if (value !== undefined && value !== null) {
        parts.push(text(String(value), col.align === "right" ? rx + cw - 10 : rx, cy + rowH / 2 + 4, {
          size: 11, fill: ci === 0 ? C.textPrimary : C.textSecondary,
          family: col.mono ? MONO : "Inter",
          anchor: col.align === "right" ? "end" : "start",
        }));
      }
      rx += cw;
    });
    cy += rowH;
  });
  return g({ name: "Data table" }, parts);
}

/** Skeleton block used by every loading state. */
export function skeleton(x, y, w, h, { rx = 6, opacity = 0.5 } = {}) {
  return rect(x, y, w, h, { rx, fill: C.raised, opacity });
}

/** Empty state: glyph, title, body — matches primitives.jsx `<Empty>`. */
export function emptyState(x, y, w, { title, body = null, glyph = "◎", h = 120 }) {
  const parts = [
    text(glyph, x + w / 2, y + 34, { size: 22, fill: C.textTertiary, anchor: "middle" }),
    text(title, x + w / 2, y + 60, { size: 12.5, weight: 600, fill: C.textSecondary, anchor: "middle" }),
  ];
  if (body) parts.push(text(body, x + w / 2, y + 78, { size: 11, fill: C.textTertiary, anchor: "middle" }));
  return g({ name: `Empty · ${title}` }, parts);
}

/** Error state: strong title, message, optional retry — `primitives.jsx ErrorState`. */
export function errorState(x, y, w, { title = "Could not load this data", message, status = null, retry = "Try again" }) {
  const parts = [
    rect(x, y, w, 96, { rx: 10, fill: "rgba(255,93,115,0.06)", stroke: "rgba(255,93,115,0.35)", "stroke-width": 1 }),
    text("!", x + 16, y + 30, { size: 14, weight: 700, fill: C.stateDanger }),
    text(title, x + 34, y + 30, { size: 12, weight: 600, fill: C.stateDanger }),
    text(message, x + 34, y + 50, { size: 11, fill: C.textSecondary }),
  ];
  if (status) parts.push(text(status, x + 34, y + 66, { size: 10, fill: C.textTertiary, family: MONO }));
  if (retry) {
    const rw = textWidth(retry, { size: 10.5 }) + 22;
    parts.push(rect(x + 34, y + 72, rw, 22, { rx: 7, fill: C.raised, stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(text(retry, x + 34 + rw / 2, y + 87, { size: 10.5, fill: C.textPrimary, anchor: "middle" }));
  }
  return g({ name: `Error · ${title}` }, parts);
}

/** Spinner + label, `primitives.jsx <Loading>`. */
export function loadingState(x, y, w, label = "Loading data") {
  const cx = x + w / 2;
  return g({ name: `Loading · ${label}` }, [
    path(`M ${cx - 8} ${y} a 8 8 0 1 0 8 -8`, { fill: "none", stroke: C.accent, "stroke-width": 2, "stroke-linecap": "round" }),
    text(label, cx, y + 24, { size: 11, fill: C.textTertiary, anchor: "middle" }),
  ]);
}

/** Filter chip with an optional remove glyph. */
export function filterChip(x, y, label, { active = false, removable = false } = {}) {
  const w = textWidth(label, { size: 10.5 }) + (removable ? 34 : 20);
  return g({ name: `Chip · ${label}` }, [
    rect(x, y, w, 26, {
      rx: 999,
      fill: active ? "rgba(66,201,255,0.14)" : C.raised,
      stroke: active ? "rgba(66,201,255,0.55)" : C.line,
      "stroke-width": 1,
    }),
    text(label, x + 11, y + 17, { size: 10.5, fill: active ? C.accent : C.textSecondary }),
    removable ? text("×", x + w - 12, y + 18, { size: 13, fill: C.textTertiary, anchor: "middle" }) : null,
  ].filter(Boolean));
}

/** Segmented control (`.ws-segmented`): options with one pressed. */
export function segmented(x, y, options, { active = 0, h = 28, pad = 12 } = {}) {
  const widths = options.map((o) => textWidth(o, { size: 10.5, weight: 500 }) + pad * 2);
  const total = widths.reduce((a, b) => a + b, 0) + 4;
  const parts = [
    rect(x, y, total, h, { rx: 8, fill: C.raised, stroke: C.line, "stroke-width": 1 }),
  ];
  let cx = x + 2;
  options.forEach((o, i) => {
    if (i === active) {
      parts.push(rect(cx, y + 2, widths[i], h - 4, { rx: 6, fill: C.overlay, stroke: C.lineStrong, "stroke-width": 1 }));
    }
    parts.push(text(o, cx + widths[i] / 2, y + h / 2 + 4, {
      size: 10.5, weight: i === active ? 600 : 400,
      fill: i === active ? C.textPrimary : C.textTertiary, anchor: "middle",
    }));
    cx += widths[i];
  });
  return { node: g({ name: `Segmented · ${options[active]}` }, parts), w: total };
}

/** Text input with a placeholder, matching `.ws-field`. */
export function field(x, y, w, placeholder, { label = null, value = null, h = 30, invalid = false } = {}) {
  const parts = [];
  let fy = y;
  if (label) {
    parts.push(text(label, x, y + 10, { size: 10, fill: C.textTertiary }));
    fy = y + 16;
  }
  parts.push(rect(x, fy, w, h, {
    rx: 7, fill: C.canvas,
    stroke: invalid ? C.stateDanger : C.line,
    "stroke-width": 1,
  }));
  parts.push(text(value || placeholder, x + 10, fy + 19, {
    size: 11, fill: value ? C.textPrimary : C.textTertiary,
  }));
  return { node: g({ name: `Field · ${label || placeholder}` }, parts), bottom: fy + h, h: fy + h - y };
}

/** Button in the app's three practical styles. */
export function appButton(x, y, label, { variant = "secondary", h = 28, iconName = null, w = null } = {}) {
  const width = w || textWidth(label, { size: 11, weight: 600 }) + (iconName ? 40 : 24);
  const styles = {
    primary: { fill: C.accent, stroke: C.accent, fg: C.textInverse },
    secondary: { fill: C.raised, stroke: C.line, fg: C.textSecondary },
    ghost: { fill: "transparent", stroke: C.line, fg: C.textSecondary },
    danger: { fill: "rgba(255,93,115,0.12)", stroke: "rgba(255,93,115,0.5)", fg: C.stateDanger },
  }[variant];
  const parts = [
    rect(x, y, width, h, { rx: 7, fill: styles.fill, stroke: styles.stroke, "stroke-width": 1 }),
  ];
  if (iconName) parts.push(icon(iconName, x + 9, y + h / 2 - 7, { size: 13, colour: styles.fg }));
  parts.push(text(label, iconName ? x + 26 : x + width / 2, y + h / 2 + 4, {
    size: 11, weight: 600, fill: styles.fg, anchor: iconName ? "start" : "middle",
  }));
  return { node: g({ name: `Button · ${label}` }, parts), w: width };
}

/** Field label + value pair used in the app's `<dl class="ws-facts">`. */
export function fact(x, y, w, label, value) {
  return g({ name: `Fact · ${label}` }, [
    text(label, x, y + 10, { size: 10, fill: C.textTertiary }),
    text(value, x + w, y + 10, { size: 10.5, fill: C.textSecondary, anchor: "end" }),
  ]);
}

/** Horizontal bar list (`ws-bars` / `ws-rank-list`). */
export function barRow(x, y, w, { label, value, pct, colour = C.accent, mono = true }) {
  const labelW = w * 0.34;
  const valueW = 42;
  const trackW = w - labelW - valueW - 8;
  return g({ name: `Bar · ${label}` }, [
    text(label, x, y + 9, { size: 10.5, fill: C.textSecondary }),
    rect(x + labelW, y + 2, trackW, 7, { rx: 3.5, fill: C.line }),
    rect(x + labelW, y + 2, Math.max(3, trackW * pct), 7, { rx: 3.5, fill: colour }),
    text(String(value), x + w, y + 9, {
      family: mono ? MONO : "Inter", size: 10, fill: C.textTertiary, anchor: "end",
    }),
  ]);
}

export { g, rect, text, rule, circle, path, icon, textWidth };

/**
 * Proposal screens for modules the current application does NOT have.
 *
 * Everything in this file is a *proposal*. The application today has no
 * Situations module, no Cases module and no AI assistant (the audit in
 * FIGMA-SCREEN-INVENTORY.md §10 records all three as NOT IMPLEMENTED).
 *
 * The rule these screens are built to: a reviewer must never be able to
 * mistake a proposal for something that exists. Each frame carries a
 * PROPOSED badge, and the AI assistant never presents generated text as
 * evidence.
 */
import {
  C, APP, SEV, MONO,
  appHeader, appRail, viewHead, appPanel, statRow, sevBadge, stateBadge,
  dataTable, emptyState, errorState, loadingState, filterChip, segmented,
  field, appButton, fact, barRow, skeleton,
  g, rect, text, rule, circle, path, icon, textWidth,
} from "../appShell.js";

const PROPOSED = "#8B7CFF";

/** A badge that says, unambiguously, this frame is a proposal. */
export function proposedBadge(x, y, what = "PROPOSED · NOT IN THE CURRENT APPLICATION") {
  const w = textWidth(what, { size: 9, weight: 700, ls: 0.7 }) + 26;
  return g({ name: "Proposed badge" }, [
    rect(x, y, w, 20, { rx: 4, fill: "rgba(139,124,255,0.14)", stroke: PROPOSED, "stroke-width": 1 }),
    circle(x + 11, y + 10, 2.6, { fill: PROPOSED }),
    text(what, x + 19, y + 13.5, { size: 9, weight: 700, ls: 0.7, fill: PROPOSED }),
  ]);
}

/** Header + rail for a proposal screen, with the proposal badge under the head. */
function shell(w, h, active) {
  return [
    rect(0, 0, w, h, { fill: C.canvas }),
    appHeader(0, 0, w, { active, alertCount: 2 }),
    appRail(0, APP.header, h - APP.header, { active, alertCount: 2 }),
  ];
}

/* ------------------------------------------------------------------ */
/* Situations                                                          */
/* ------------------------------------------------------------------ */

export function situationsScreen({ w = 1512, h = 982 } = {}) {
  // One new rail entry is proposed; the rail itself is drawn from the app.
  const parts = [...shell(w, h, "situations")];
  const x = APP.rail + 20;
  const bw = w - APP.rail - 40;

  parts.push(viewHead(x, 68, bw, {
    eyebrow: "SITUATIONS",
    title: "Situations",
    subtitle: "Sustained developments that group related events, entities and a shared timeline.",
  }));
  parts.push(proposedBadge(x, 132));

  // A situation is not an event: say what it is, in the UI, not a tooltip.
  parts.push(rect(x, 162, bw, 44, { rx: 9, fill: "rgba(139,124,255,0.06)", stroke: "rgba(139,124,255,0.35)", "stroke-width": 1 }));
  parts.push(text("A situation is analyst-curated or rule-assembled. It is not an event, and its severity is the maximum of its linked events — never an average.",
    x + 14, 189, { size: 10.5, fill: C.textSecondary }));

  const listW = 560;
  const list = appPanel(x, 220, listW, h - 220 - 44, {
    title: "Active situations",
    eyebrowLabel: "7 ACTIVE · 2 MONITORING",
    actions: ["New situation"],
  });
  parts.push(list.node);

  const rows = [
    ["Gaza crossing closures", "ESCALATING", "critical", "41", "+6", "14 d"],
    ["Sudan health system collapse", "ESCALATING", "high", "33", "+9", "22 d"],
    ["Ukraine grid disruption", "DEVELOPING", "high", "28", "+3", "30 d"],
    ["Haiti cholera outbreak", "MONITORING", "moderate", "19", "+2", "11 d"],
    ["Sahel displacement", "MONITORING", "moderate", "16", "0", "60 d"],
    ["Red Sea shipping", "DEVELOPING", "high", "12", "+1", "18 d"],
    ["Yemen fuel crisis", "MONITORING", "low", "9", "-1", "45 d"],
  ];
  let ry = list.bodyY;
  rows.forEach(([name, status, sev, events, delta, age], i) => {
    const rowH = 62;
    if (i === 0) parts.push(rect(x + 8, ry, listW - 16, rowH - 4, { rx: 8, fill: "rgba(66,201,255,0.07)", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(rect(x + 8, ry, 3, rowH - 10, { fill: SEV[sev] }));
    parts.push(text(name, x + 22, ry + 20, { size: 12, weight: 600, fill: C.textPrimary }));
    parts.push(stateBadge(x + 22 + textWidth(name, { size: 12, weight: 600 }) + 10, ry + 8, status, status === "ESCALATING" ? "danger" : status === "DEVELOPING" ? "warn" : "muted"));
    parts.push(text(`${events} events · ${delta} in 7d · open ${age}`, x + 22, ry + 40, { size: 9.5, fill: C.textTertiary }));
    // Trend sparkline: 7 points, no axis claim — it is a shape, labelled as counts.
    const sx = x + listW - 130;
    const pts = [[0, 9], [1, 7], [2, 8], [3, 5], [4, 6], [5, 3], [6, 2]];
    const d = pts.map(([i2, v], k) => `${k === 0 ? "M" : "L"} ${sx + i2 * 16} ${ry + 14 + v * 2.2}`).join(" ");
    parts.push(path(d, { fill: "none", stroke: SEV[sev], "stroke-width": 1.6, "stroke-linecap": "round" }));
    for (const [i2, v] of pts) parts.push(circle(sx + i2 * 16, ry + 14 + v * 2.2, 1.5, { fill: SEV[sev] }));
    parts.push(text("events/day", sx, ry + 46, { size: 7.5, fill: C.textTertiary }));
    parts.push(rule(x + 16, ry + rowH - 2, listW - 32, C.line));
    ry += rowH;
  });

  /* ---- detail ---- */
  const dx = x + listW + 16;
  const dw = bw - listW - 16;

  parts.push(text("SITUATION · OPENED 16 NOV 2026 · OWNER A. ROSSI", dx, 232, {
    size: 8.5, weight: 600, ls: 1.2, fill: C.textTertiary,
  }));
  parts.push(text("Gaza crossing closures", dx, 258, { size: 21, weight: 600, ls: -0.3, fill: C.textPrimary }));
  parts.push(sevBadge(dx, 270, "critical", { label: "Severity 8.7 · from linked events" }));
  parts.push(stateBadge(dx + 190, 270, "ESCALATING", "danger"));

  const stats = appPanel(dx, 300, dw, 76, {});
  parts.push(stats.node);
  parts.push(statRow(dx + 12, 310, dw - 24, [
    { label: "Linked events", value: 41 }, { label: "Entities", value: 12 },
    { label: "Countries", value: 2 }, { label: "Sources", value: 27 },
    { label: "Confidence", value: "0.82" },
  ], { perRow: 5, h: 56, gap: 8 }));

  const tl = appPanel(dx, 388, dw, 210, { title: "Evolution", eyebrowLabel: "EVENTS BY DAY · SEVERITY BAND" });
  parts.push(tl.node);
  const days = 14;
  const base = tl.bodyY + 104;
  for (let i = 0; i < days; i += 1) {
    const bh = [18, 24, 16, 30, 26, 38, 34, 22, 30, 42, 38, 46, 40, 48][i];
    const bx = dx + 16 + i * ((dw - 32) / days);
    const colour = bh > 40 ? SEV.critical : bh > 30 ? SEV.high : SEV.moderate;
    parts.push(rect(bx, base - bh, (dw - 32) / days - 5, bh, { rx: 2, fill: colour, opacity: 0.8 }));
  }
  parts.push(rect(dx + 16, base, dw - 32, 1, { fill: C.lineStrong }));
  parts.push(text("16 Nov", dx + 16, base + 14, { size: 8, fill: C.textTertiary }));
  parts.push(text("30 Nov", dx + dw - 16, base + 14, { size: 8, fill: C.textTertiary, anchor: "end" }));
  parts.push(text("Bar height = events that day. Colour = the highest band that day.", dx + 16, base + 30, {
    size: 8.5, fill: C.textTertiary,
  }));

  const ent = appPanel(dx, 610, dw, 150, { title: "Involved entities", eyebrowLabel: "ACTORS AND ORGANISATIONS" });
  parts.push(ent.node);
  ["UNRWA", "Israel Defense Forces", "Hamas", "Egyptian Red Crescent", "WFP"].forEach((name, i) => {
    const ex = dx + 16 + (i % 3) * ((dw - 32) / 3);
    const ey = ent.bodyY + Math.floor(i / 3) * 34;
    parts.push(rect(ex, ey, (dw - 32) / 3 - 8, 28, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(name, ex + 10, ey + 18, { size: 10, fill: C.textSecondary }));
  });
  parts.push(text("Entity links open the entity profile; the situation keeps its place.", dx + 16, 610 + 138, { size: 8.5, fill: C.textTertiary }));

  const ev = appPanel(dx, 772, dw, h - 772 - 44, { title: "Linked events", eyebrowLabel: "MOST RECENT FIRST" });
  parts.push(ev.node);
  [["Border crossing closure at Rafah", "critical", "8.7", "6h"],
   ["Aid convoy delayed at Kerem Shalom", "moderate", "5.4", "9h"],
   ["Fuel deliveries suspended into Gaza", "high", "7.1", "1d"]].forEach(([t, sev, score, ago], i) => {
    const ey = ev.bodyY + i * 30;
    parts.push(text(t, dx + 16, ey + 12, { size: 10.5, fill: C.accent }));
    parts.push(text(ago, dx + dw - 130, ey + 12, { size: 9, fill: C.textTertiary }));
    parts.push(sevBadge(dx + dw - 110, ey + 2, sev, { label: `${sev} ${score}` }));
    parts.push(rule(dx + 16, ey + 22, dw - 32, C.line));
  });

  return g({ name: "Situations · proposed" }, parts);
}

/* ------------------------------------------------------------------ */
/* Cases                                                               */
/* ------------------------------------------------------------------ */

export function casesScreen({ w = 1512, h = 982 } = {}) {
  const parts = [...shell(w, h, "cases")];
  const x = APP.rail + 20;
  const bw = w - APP.rail - 40;

  parts.push(viewHead(x, 68, bw, {
    eyebrow: "CASES",
    title: "Cases",
    subtitle: "An analyst's working record: what is being examined, by whom, and what it has produced.",
  }));
  parts.push(proposedBadge(x, 132));
  parts.push(text("A case is owned work with a lifecycle. It cites events; it never edits them.", x, 190, {
    size: 10.5, fill: C.textTertiary,
  }));

  const listW = 420;
  const list = appPanel(x, 212, listW, h - 212 - 44, { title: "My cases", eyebrowLabel: "4 OPEN · 1 AWAITING REVIEW", actions: ["New case"] });
  parts.push(list.node);
  const rows = [
    ["CASE-0114", "Gaza crossing closures", "OPEN", "A. Rossi", "3 evidence items", 0],
    ["CASE-0111", "Sudan health capacity", "IN REVIEW", "M. Chen", "9 evidence items", 2],
    ["CASE-0107", "Ukraine grid attacks", "OPEN", "A. Rossi", "6 evidence items", 0],
    ["CASE-0102", "Sahel displacement drivers", "OPEN", "T. Okafor", "4 evidence items", 1],
    ["CASE-0098", "Red Sea routing risk", "CLOSED", "M. Chen", "12 evidence items", 0],
  ];
  let ry = list.bodyY;
  rows.forEach(([id, name, status, owner, ev, unread], i) => {
    const rowH = 72;
    if (i === 0) parts.push(rect(x + 8, ry, listW - 16, rowH - 6, { rx: 8, fill: "rgba(66,201,255,0.07)", stroke: C.lineStrong, "stroke-width": 1 }));
    parts.push(text(id, x + 18, ry + 16, { family: MONO, size: 9, fill: C.accent }));
    parts.push(text(name, x + 18, ry + 34, { size: 12, weight: 600, fill: C.textPrimary }));
    const tone = status === "OPEN" ? "ok" : status === "IN REVIEW" ? "warn" : "muted";
    parts.push(stateBadge(x + 18, ry + 42, status, tone));
    parts.push(text(`${owner} · ${ev}`, x + 18 + 76, ry + 54, { size: 9, fill: C.textTertiary }));
    if (unread) {
      parts.push(circle(x + listW - 26, ry + 22, 7, { fill: C.accent }));
      parts.push(text(String(unread), x + listW - 26, ry + 25, { size: 8.5, weight: 700, fill: C.textInverse, anchor: "middle" }));
    }
    parts.push(rule(x + 16, ry + rowH - 8, listW - 32, C.line));
    ry += rowH;
  });

  const dx = x + listW + 16;
  const dw = bw - listW - 16;

  parts.push(text("CASE-0114 · OPEN · OWNER A. ROSSI · OPENED 16 NOV", dx, 224, { size: 8.5, weight: 600, ls: 1.2, fill: C.textTertiary }));
  parts.push(text("Gaza crossing closures", dx, 250, { size: 21, weight: 600, ls: -0.3, fill: C.textPrimary }));
  parts.push(segmented(dx, 262, ["Overview", "Evidence", "Entities", "Notes"], { active: 0 }).node);

  // Progress is a lifecycle with named steps, not a percentage.
  const prog = appPanel(dx, 300, dw, 108, { title: "Progress", eyebrowLabel: "CASE LIFECYCLE" });
  parts.push(prog.node);
  const steps = ["Opened", "Evidence gathered", "Assessment", "In review", "Closed"];
  const trackY = prog.bodyY + 14;
  steps.forEach((s, i) => {
    const sx = dx + 24 + i * ((dw - 60) / 5);
    const done = i <= 1;
    parts.push(circle(sx, trackY, 7, { fill: done ? C.accent : C.raised, stroke: done ? C.accent : C.lineStrong, "stroke-width": 1.5 }));
    if (i < 4) parts.push(rect(sx + 10, trackY - 1, (dw - 60) / 5 - 20, 2, { fill: i < 1 ? C.accent : C.line }));
    parts.push(text(s, sx, trackY + 22, { size: 8.5, fill: done ? C.textSecondary : C.textTertiary }));
  });

  const evd = appPanel(dx, 420, dw, 232, { title: "Evidence", eyebrowLabel: "5 ITEMS · 3 LINKED EVENTS", actions: ["Add evidence"] });
  parts.push(evd.node);
  [["Event", "Border crossing closure at Rafah", "critical", "linked"],
   ["Event", "Aid convoy delayed at Kerem Shalom", "moderate", "linked"],
   ["Source", "Reuters — official statement", null, "cited"],
   ["Note", "Cross-checking with port authority statement", null, "own"],
   ["Event", "Fuel deliveries suspended into Gaza", "high", "linked"]].forEach(([kind, label, sev, state], i) => {
    const ey = evd.bodyY + i * 34;
    const kindColour = kind === "Note" ? C.stateWarn : kind === "Source" ? C.textTertiary : C.accent;
    parts.push(text(kind.toUpperCase(), dx + 16, ey + 13, { size: 7.5, weight: 600, ls: 1, fill: kindColour }));
    parts.push(text(label, dx + 74, ey + 13, { size: 10.5, fill: C.textPrimary }));
    if (sev) parts.push(sevBadge(dx + dw - 130, ey + 2, sev, { label: sev }));
    parts.push(text(state, dx + dw - 16, ey + 13, { size: 8.5, fill: C.textTertiary, anchor: "end" }));
    parts.push(rule(dx + 16, ey + 24, dw - 32, C.line));
  });

  const act = appPanel(dx, 664, dw, 150, { title: "Activity", eyebrowLabel: "AUDIT TRAIL · NEWEST FIRST" });
  parts.push(act.node);
  [["A. Rossi", "linked event to case", "6h ago"],
   ["M. Chen", "requested review", "1d ago"],
   ["A. Rossi", "opened case", "14d ago"]].forEach(([who, what, ago], i) => {
    const ay = act.bodyY + i * 28;
    parts.push(circle(dx + 22, ay + 6, 2.5, { fill: C.textTertiary }));
    parts.push(text(who, dx + 34, ay + 10, { size: 10, weight: 600, fill: C.textSecondary }));
    parts.push(text(what, dx + 34 + textWidth(who, { size: 10, weight: 600 }) + 8, ay + 10, { size: 10, fill: C.textTertiary }));
    parts.push(text(ago, dx + dw - 16, ay + 10, { size: 8.5, fill: C.textTertiary, anchor: "end" }));
  });

  const notes = appPanel(dx, 826, dw, h - 826 - 44, { title: "Notes", eyebrowLabel: "INTERNAL · NOT EVIDENCE" });
  parts.push(notes.node);
  parts.push(rect(dx + 16, notes.bodyY, dw - 32, 54, { rx: 6, fill: "rgba(245,208,107,0.06)", stroke: "rgba(245,208,107,0.30)", "stroke-width": 1 }));
  parts.push(text("Analyst notes are visible to the case team only. They are never shown as evidence on an event.", dx + 26, notes.bodyY + 22, {
    size: 9.5, fill: C.stateWarn,
  }));
  parts.push(text("Draft: confirm whether the closure is open-ended.", dx + 26, notes.bodyY + 40, { size: 10, fill: C.textSecondary }));

  return g({ name: "Cases · proposed" }, parts);
}

/* ------------------------------------------------------------------ */
/* AI assistant                                                        */
/* ------------------------------------------------------------------ */

export function assistantScreen({ w = 1512, h = 982 } = {}) {
  const parts = [...shell(w, h, "assistant")];
  const x = APP.rail + 20;
  const bw = w - APP.rail - 40;

  parts.push(viewHead(x, 68, bw, {
    eyebrow: "ASSISTANT",
    title: "Analysis assistant",
    subtitle: "Ask about stored events. Every answer is either a citation or an explicitly labelled model reading.",
  }));
  parts.push(proposedBadge(x, 132));

  /* ---- conversations ---- */
  const convW = 320;
  const conv = appPanel(x, 212, convW, h - 212 - 44, { title: "Conversations", eyebrowLabel: "LAST 7 DAYS", actions: ["New"] });
  parts.push(conv.node);
  [["Gaza crossing status", "2 min ago", true],
   ["Sudan health signals", "1 h ago", false],
   ["Compare Sahel 7d vs 30d", "Yesterday", false],
   ["Entity: UNRWA activity", "Mon", false]].forEach(([t, ago, active], i) => {
    const cy = conv.bodyY + i * 40;
    if (active) parts.push(rect(x + 8, cy - 4, convW - 16, 36, { rx: 7, fill: "rgba(66,201,255,0.08)" }));
    parts.push(text(t, x + 18, cy + 13, { size: 10.5, weight: active ? 600 : 400, fill: active ? C.textPrimary : C.textSecondary }));
    parts.push(text(ago, x + 18, cy + 26, { size: 8.5, fill: C.textTertiary }));
  });

  /* ---- thread ---- */
  const provW = 300;
  const cx = x + convW + 16;
  const tw = bw - convW - 16 - provW - 16;

  const turn = (y, textBody, { label = null } = {}) => {
    const tw2 = textWidth(textBody, { size: 11 }) + 24;
    parts.push(rect(cx + tw - tw2, y, tw2, 30, { rx: 9, fill: C.overlay }));
    parts.push(text(textBody, cx + tw - tw2 + 12, y + 20, { size: 11, fill: C.textPrimary }));
    if (label) parts.push(text(label, cx + tw, y + 46, { size: 8, fill: C.textTertiary, anchor: "end" }));
    return y + 30;
  };

  const cited = (y, n, claim, cite) => {
    parts.push(rect(cx, y, tw, 52, { rx: 8, fill: C.panel, stroke: C.line, "stroke-width": 1 }));
    parts.push(rect(cx, y, 3, 52, { rx: 1.5, fill: C.stateOk }));
    parts.push(rect(cx + 13, y + 9, 16, 16, { rx: 8, fill: "rgba(87,224,174,0.16)", stroke: C.stateOk, "stroke-width": 1 }));
    parts.push(text(String(n), cx + 21, y + 20, { size: 9, weight: 700, fill: C.stateOk, anchor: "middle" }));
    parts.push(text(claim, cx + 38, y + 20, { size: 10.5, fill: C.textPrimary }));
    parts.push(text(cite, cx + 38, y + 38, { size: 9, fill: C.textTertiary }));
    return y + 60;
  };

  // Earlier exchange — a thread has history, so show one.
  parts.push(text("TODAY · 09:12", cx, 228, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  let y = turn(240, "Which sources corroborate the closure?");
  y = cited(y + 14, 1, "Two independent publishers carry the closure.", "Reuters, AP · 04:22Z");
  parts.push(text("2 sources cited · model reading not used", cx + 38, y + 6, { size: 8.5, fill: C.stateOk }));

  // Current question
  parts.push(text("TODAY · 09:31", cx, y + 38, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  y = turn(y + 50, "What changed at the Rafah crossing in the last 24 hours?");

  parts.push(text("ASSISTANT · 2 SOURCES CITED · 1 MODEL READING", cx, y + 34, {
    size: 8.5, weight: 600, ls: 1.1, fill: C.textTertiary,
  }));
  y = cited(y + 46, 1, "The crossing closed to movement at 04:10Z on 29 Nov.", "Reuters, AP — corroborated · 2 independent publishers");
  y = cited(y + 4, 2, "Aid convoys were turned back; no reopening time was given.", "Reuters — official statement");

  // Model reading — visually distinct, labelled twice.
  parts.push(rect(cx, y + 8, tw, 66, { rx: 8, fill: "rgba(139,124,255,0.07)", stroke: "rgba(139,124,255,0.45)", "stroke-width": 1, "stroke-dasharray": "5 4" }));
  parts.push(text("MODEL READING · NOT VERIFIED EVIDENCE", cx + 14, y + 26, { size: 8.5, weight: 700, ls: 1, fill: PROPOSED }));
  parts.push(text("The closure likely constrains medical supply movement within 48h,", cx + 14, y + 44, { size: 10.5, fill: C.textSecondary }));
  parts.push(text("based on the two prior closures in this situation.", cx + 14, y + 58, { size: 10.5, fill: C.textSecondary }));
  y += 90;

  parts.push(text("Was this useful?", cx, y, { size: 9.5, fill: C.textTertiary }));
  parts.push(appButton(cx + 84, y - 12, "Yes", { variant: "ghost", h: 24, w: 52 }).node);
  parts.push(appButton(cx + 142, y - 12, "No", { variant: "ghost", h: 24, w: 52 }).node);
  parts.push(appButton(cx + 204, y - 12, "Show sources", { variant: "secondary", h: 24, w: 102 }).node);

  /* ---- provenance ---- */
  const px = cx + tw + 16;
  const prov = appPanel(px, 212, provW, h - 212 - 44, { title: "Answer provenance", eyebrowLabel: "WHY THIS ANSWER" });
  parts.push(prov.node);
  let py = prov.bodyY;
  parts.push(text("RETRIEVED", px + 16, py + 8, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  py += 16;
  [["3 events", "matched on Rafah + 24h"], ["1 situation", "Gaza crossing closures"], ["2 publishers", "Reuters, AP"]].forEach(([k, v]) => {
    parts.push(text(k, px + 16, py + 12, { size: 10.5, weight: 600, fill: C.textSecondary }));
    parts.push(text(v, px + 16, py + 26, { size: 9, fill: C.textTertiary }));
    py += 36;
  });
  parts.push(rule(px + 16, py, provW - 32, C.line));
  py += 16;
  parts.push(text("SOURCES CITED", px + 16, py + 8, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  py += 16;
  ["Reuters — Reuters, 04:22Z", "Associated Press — AP, 04:40Z"].forEach((src) => {
    parts.push(rect(px + 16, py, provW - 32, 34, { rx: 6, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(src, px + 26, py + 21, { size: 9, fill: C.textSecondary }));
    py += 40;
  });
  parts.push(rule(px + 16, py, provW - 32, C.line));
  py += 16;
  parts.push(text("NOT USED", px + 16, py + 8, { size: 8, weight: 600, ls: 1, fill: C.textTertiary }));
  py += 16;
  parts.push(rect(px + 16, py, provW - 32, 52, { rx: 6, fill: "rgba(245,208,107,0.05)", stroke: "rgba(245,208,107,0.28)", "stroke-width": 1 }));
  parts.push(text("2 single-source claims were", px + 26, py + 20, { size: 9, fill: C.textSecondary }));
  parts.push(text("excluded as uncorroborated.", px + 26, py + 34, { size: 9, fill: C.textSecondary }));
  py += 64;
  parts.push(text("Excluded claims stay visible so a", px + 16, py, { size: 8.5, fill: C.textTertiary }));
  parts.push(text("reviewer can see what was left out.", px + 16, py + 13, { size: 8.5, fill: C.textTertiary }));

  /* ---- composer ---- */
  const compY = h - 112;
  parts.push(text("SUGGESTED", cx, compY - 30, { size: 8.5, weight: 600, ls: 1.2, fill: C.textTertiary }));
  let qx = cx;
  ["Which events are corroborated by 2+ sources?", "What is unverified here?", "Compare with 16 Nov"].forEach((q) => {
    const qw = textWidth(q, { size: 9.5 }) + 24;
    if (qx + qw > cx + tw) return;
    parts.push(rect(qx, compY - 22, qw, 22, { rx: 999, fill: C.raised, stroke: C.line, "stroke-width": 1 }));
    parts.push(text(q, qx + 12, compY - 7, { size: 9.5, fill: C.textSecondary }));
    qx += qw + 8;
  });

  parts.push(rect(cx, compY, tw, 56, { rx: 10, fill: C.panel, stroke: C.lineStrong, "stroke-width": 1 }));
  parts.push(text("Ask about events, countries, entities or this situation…", cx + 16, compY + 24, { size: 10.5, fill: C.textTertiary }));
  parts.push(text("Answers cite stored evidence. Model readings are labelled.", cx + 16, compY + 42, { size: 9, fill: C.textTertiary }));
  parts.push(appButton(cx + tw - 92, compY + 14, "Send", { variant: "primary", h: 28, w: 76 }).node);

  return g({ name: "Assistant · proposed" }, parts);
}

/* ------------------------------------------------------------------ */
/* Page composition                                                    */
/* ------------------------------------------------------------------ */

const CAP = 54;

function frame(x, y, w, h, { name, caption, source, node }) {
  return {
    tag: "section",
    name,
    x,
    y,
    w,
    h: h + CAP,
    children: [
      text(name, 0, 16, { size: 13, weight: 600, fill: C.textPrimary }),
      text(caption, 0, 32, { size: 10.5, fill: C.textSecondary }),
      text(`PROPOSED · not in the current application · ${source}`, 0, 46, {
        size: 8.5, weight: 600, ls: 0.9, fill: PROPOSED,
      }),
      g({ name: `${name} · screen`, transform: `translate(0 ${CAP})` }, [node]),
    ],
  };
}

export function proposalsPage() {
  const parts = [
    text("05 · Future Design — Proposed Modules", 64, 78, { size: 30, weight: 600, ls: -0.4, fill: C.textPrimary }),
    text("Three modules the current application does not have. Kept on their own page, badged, and never mixed with the recreation.", 64, 106, {
      size: 13, fill: C.textSecondary,
    }),
    rect(64, 126, 96, 3, { rx: 1.5, fill: PROPOSED }),
  ];

  const y = 176;
  parts.push(frame(64, y, 1512, 982, {
    name: "Proposed / Situations",
    caption: "Groups related events into a sustained development with one timeline, one severity and named ownership.",
    source: "no equivalent in frontend/src",
    node: situationsScreen(),
  }));
  parts.push(frame(64, y + 1112, 1512, 982, {
    name: "Proposed / Cases",
    caption: "Owned analyst work with a lifecycle, an evidence list and private notes kept separate from evidence.",
    source: "no equivalent in frontend/src",
    node: casesScreen(),
  }));
  parts.push(frame(64, y + 2224, 1512, 982, {
    name: "Proposed / Analysis Assistant",
    caption: "Answers are citations or labelled model readings. The distinction is structural, not a disclaimer.",
    source: "no chatbot UI exists (removed 2026-11-29)",
    node: assistantScreen(),
  }));

  const H = y + 2224 + 982 + CAP + 60;
  // The build reads .children / .nodes / extras off the returned object, so
  // the page has to be the returned node itself, not a tuple.
  return { ...g({ name: "Proposals page" }, parts), w: 1640, h: H };
}

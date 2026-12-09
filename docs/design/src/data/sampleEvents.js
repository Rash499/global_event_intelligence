/**
 * SAMPLE DATA for the GEOINT workspace designs.
 *
 * Every value here is illustrative and is labelled as sample data wherever it
 * appears in a screen. Nothing in this file is a real intelligence report, a
 * real severity assessment, or a real source count.
 *
 * The taxonomy below exists so the designs can show the distinction the
 * product requires:
 *
 *   evidence: "corroborated" | "reported" | "single" | "assessed"
 *      corroborated — 2+ independent sources, one of them official
 *      reported     — 2+ independent sources, none official
 *      single       — exactly one source; treat with caution
 *      assessed     — model interpretation, not a verified fact
 *
 *   A band is ALWAYS spelled out next to its colour, so severity never
 *   depends on hue alone.
 */

export const SAMPLE_EVENTS = [
  // --- Levant / Middle East ------------------------------------------------
  { id: "ev-1041", title: "Airstrike on northern Gaza district", cat: "Armed conflict", sub: "Airstrike", place: "Gaza", country: "Palestinian Territories", iso: "PSE", lon: 34.47, lat: 31.5, sev: 9.1, imp: 8.8, conf: 0.94, src: 14, age: "2h", evidence: "corroborated", precision: "city", ai: true },
  { id: "ev-1038", title: "Ground operation reported near Khan Younis", cat: "Armed conflict", sub: "Ground operation", place: "Khan Younis", country: "Palestinian Territories", iso: "PSE", lon: 34.3, lat: 31.34, sev: 8.9, imp: 8.5, conf: 0.81, src: 9, age: "6h", evidence: "reported", precision: "city" },
  { id: "ev-1052", title: "Aid convoy halted at Rafah crossing", cat: "Humanitarian", sub: "Access denial", place: "Rafah", country: "Palestinian Territories", iso: "PSE", lon: 34.25, lat: 31.29, sev: 8.4, imp: 7.9, conf: 0.88, src: 11, age: "11h", evidence: "corroborated", precision: "site" },
  { id: "ev-1067", title: "Displacement order issued for north Gaza", cat: "Humanitarian", sub: "Displacement", place: "North Gaza", country: "Palestinian Territories", iso: "PSE", lon: 34.5, lat: 31.55, sev: 7.8, imp: 7.4, conf: 0.9, src: 7, age: "19h", evidence: "corroborated", precision: "district" },
  { id: "ev-1098", title: "Armed clashes reported in Baghdad outskirts", cat: "Armed conflict", sub: "Armed clash", place: "Baghdad", country: "Iraq", iso: "IRQ", lon: 44.4, lat: 33.3, sev: 8.2, imp: 7.6, conf: 0.78, src: 9, age: "5h", evidence: "reported", precision: "city" },
  { id: "ev-1112", title: "Militia checkpoint closes highway north of Mosul", cat: "Security", sub: "Movement restriction", place: "Mosul", country: "Iraq", iso: "IRQ", lon: 43.13, lat: 36.34, sev: 6.4, imp: 5.9, conf: 0.64, src: 4, age: "9h", evidence: "single", precision: "route" },
  { id: "ev-1120", title: "Drone incursion detected over northern Israel", cat: "Armed conflict", sub: "Air incursion", place: "Upper Galilee", country: "Israel", iso: "ISR", lon: 35.5, lat: 33.05, sev: 7.6, imp: 7.1, conf: 0.86, src: 8, age: "3h", evidence: "corroborated", precision: "region" },
  { id: "ev-1131", title: "Refinery fire under investigation, Homs", cat: "Energy infra.", sub: "Industrial fire", place: "Homs", country: "Syria", iso: "SYR", lon: 36.72, lat: 34.73, sev: 6.9, imp: 6.3, conf: 0.59, src: 5, age: "8h", evidence: "reported", precision: "site" },
  { id: "ev-1140", title: "Air-defence activity reported near Isfahan", cat: "Armed conflict", sub: "Air defence", place: "Isfahan", country: "Iran", iso: "IRN", lon: 51.67, lat: 32.65, sev: 7.4, imp: 7.2, conf: 0.71, src: 6, age: "4h", evidence: "reported", precision: "region" },
  { id: "ev-1153", title: "Port congestion rises at Jeddah after berth closure", cat: "Economic", sub: "Logistics disruption", place: "Jeddah", country: "Saudi Arabia", iso: "SAU", lon: 39.17, lat: 21.49, sev: 5.2, imp: 4.8, conf: 0.83, src: 6, age: "14h", evidence: "corroborated", precision: "site" },
  { id: "ev-1166", title: "Aid access blocked in Hodeidah governorate", cat: "Humanitarian", sub: "Access denial", place: "Hodeidah", country: "Yemen", iso: "YEM", lon: 42.95, lat: 14.8, sev: 7.1, imp: 6.6, conf: 0.62, src: 5, age: "16h", evidence: "single", precision: "region" },

  // --- Europe / Eurasia ----------------------------------------------------
  { id: "ev-1201", title: "Missile strikes hit Kyiv energy grid", cat: "Energy infra.", sub: "Power disruption", place: "Kyiv", country: "Ukraine", iso: "UKR", lon: 30.52, lat: 50.45, sev: 8.7, imp: 8.4, conf: 0.91, src: 22, age: "4h", evidence: "corroborated", precision: "city" },
  { id: "ev-1207", title: "Transformer substations offline across Kharkiv oblast", cat: "Energy infra.", sub: "Power disruption", place: "Kharkiv", country: "Ukraine", iso: "UKR", lon: 36.23, lat: 49.99, sev: 7.9, imp: 7.5, conf: 0.87, src: 12, age: "5h", evidence: "corroborated", precision: "region" },
  { id: "ev-1215", title: "Rail freight suspended on Mariupol corridor", cat: "Transport", sub: "Route closure", place: "Mariupol", country: "Ukraine", iso: "UKR", lon: 37.55, lat: 47.1, sev: 5.8, imp: 5.4, conf: 0.66, src: 4, age: "12h", evidence: "reported", precision: "route" },
  { id: "ev-1230", title: "Border-crossing queues exceed 30 km at Medyka", cat: "Migration", sub: "Displacement flow", place: "Medyka", country: "Poland", iso: "POL", lon: 22.9, lat: 49.8, sev: 4.6, imp: 4.1, conf: 0.9, src: 8, age: "10h", evidence: "corroborated", precision: "site" },
  { id: "ev-1244", title: "Cargo vessel AIS signal lost in Kerch Strait", cat: "Maritime", sub: "Signal loss", place: "Kerch Strait", country: "Russia", iso: "RUS", lon: 36.6, lat: 45.2, sev: 6.2, imp: 6.0, conf: 0.55, src: 3, age: "7h", evidence: "single", precision: "area" },
  { id: "ev-1250", title: "Airline reroutes over Belarus airspace", cat: "Transport", sub: "Airspace restriction", place: "Minsk FIR", country: "Belarus", iso: "BLR", lon: 27.57, lat: 53.9, sev: 4.9, imp: 4.3, conf: 0.79, src: 6, age: "20h", evidence: "reported", precision: "area" },
  { id: "ev-1262", title: "Protest turnout in Belgrade exceeds 40,000", cat: "Civil unrest", sub: "Demonstration", place: "Belgrade", country: "Serbia", iso: "SRB", lon: 20.46, lat: 44.79, sev: 4.1, imp: 3.8, conf: 0.85, src: 9, age: "13h", evidence: "corroborated", precision: "city" },
  { id: "ev-1270", title: "Wildfire front approaches Attica settlements", cat: "Natural hazard", sub: "Wildfire", place: "Attica", country: "Greece", iso: "GRC", lon: 23.73, lat: 37.98, sev: 6.8, imp: 6.2, conf: 0.92, src: 13, age: "6h", evidence: "corroborated", precision: "region" },

  // --- Africa -------------------------------------------------------------
  { id: "ev-1301", title: "Drought emergency declared in eastern Ethiopia", cat: "Humanitarian", sub: "Food insecurity", place: "Somali", country: "Ethiopia", iso: "ETH", lon: 44.0, lat: 9.0, sev: 7.9, imp: 7.2, conf: 0.86, src: 11, age: "7h", evidence: "corroborated", precision: "region" },
  { id: "ev-1310", title: "Armed group seizes checkpoint on Sudan–Chad route", cat: "Armed conflict", sub: "Territorial control", place: "El Geneina", country: "Sudan", iso: "SDN", lon: 22.45, lat: 13.45, sev: 7.7, imp: 7.0, conf: 0.6, src: 4, age: "9h", evidence: "single", precision: "route" },
  { id: "ev-1318", title: "Cholera cases double in North Kivu camps", cat: "Health", sub: "Disease outbreak", place: "Goma", country: "DR Congo", iso: "COD", lon: 29.22, lat: -1.68, sev: 6.5, imp: 6.8, conf: 0.74, src: 7, age: "22h", evidence: "reported", precision: "site" },
  { id: "ev-1326", title: "Pipeline pumping station shutdown in Niger delta", cat: "Energy infra.", sub: "Production halt", place: "Port Harcourt", country: "Nigeria", iso: "NGA", lon: 7.0, lat: 4.8, sev: 6.1, imp: 5.7, conf: 0.68, src: 5, age: "15h", evidence: "reported", precision: "site" },
  { id: "ev-1334", title: "Currency slides 9% against dollar in Lagos", cat: "Economic", sub: "Market stress", place: "Lagos", country: "Nigeria", iso: "NGA", lon: 3.38, lat: 6.52, sev: 5.5, imp: 5.2, conf: 0.89, src: 10, age: "17h", evidence: "corroborated", precision: "country" },
  { id: "ev-1342", title: "Port operations halted at Port Sudan", cat: "Transport", sub: "Port closure", place: "Port Sudan", country: "Sudan", iso: "SDN", lon: 37.22, lat: 19.62, sev: 6.7, imp: 6.1, conf: 0.72, src: 6, age: "18h", evidence: "reported", precision: "site" },
  { id: "ev-1350", title: "Locust swarm crossing into Kenyan highlands", cat: "Natural hazard", sub: "Crop threat", place: "Turkana", country: "Kenya", iso: "KEN", lon: 35.6, lat: 3.12, sev: 4.8, imp: 4.4, conf: 0.81, src: 5, age: "21h", evidence: "corroborated", precision: "region" },

  // --- South / East Asia --------------------------------------------------
  { id: "ev-1401", title: "Naval exercise announced around Taiwan Strait", cat: "Security", sub: "Military exercise", place: "Taiwan Strait", country: "Taiwan", iso: "TWN", lon: 119.5, lat: 24.5, sev: 7.3, imp: 7.0, conf: 0.93, src: 18, age: "8h", evidence: "corroborated", precision: "area" },
  { id: "ev-1409", title: "Semiconductor export controls tightened", cat: "Economic", sub: "Trade restriction", place: "Taipei", country: "Taiwan", iso: "TWN", lon: 121.56, lat: 25.03, sev: 5.9, imp: 6.5, conf: 0.95, src: 14, age: "12h", evidence: "corroborated", precision: "country" },
  { id: "ev-1417", title: "Missile test detected near Sinpo", cat: "Security", sub: "Missile test", place: "Sinpo", country: "North Korea", iso: "PRK", lon: 128.2, lat: 40.03, sev: 7.8, imp: 7.4, conf: 0.88, src: 11, age: "3h", evidence: "corroborated", precision: "site" },
  { id: "ev-1425", title: "Monsoon flooding displaces 80,000 in Sylhet", cat: "Natural hazard", sub: "Flooding", place: "Sylhet", country: "Bangladesh", iso: "BGD", lon: 91.87, lat: 24.9, sev: 6.6, imp: 6.0, conf: 0.9, src: 9, age: "11h", evidence: "corroborated", precision: "region" },
  { id: "ev-1433", title: "Border shelling reported along LoC sector", cat: "Armed conflict", sub: "Artillery fire", place: "Uri sector", country: "India", iso: "IND", lon: 74.05, lat: 34.08, sev: 6.3, imp: 5.9, conf: 0.57, src: 4, age: "10h", evidence: "single", precision: "area" },
  { id: "ev-1441", title: "Factory shutdown extends electronics lead times", cat: "Economic", sub: "Supply disruption", place: "Shenzhen", country: "China", iso: "CHN", lon: 114.06, lat: 22.54, sev: 4.7, imp: 4.6, conf: 0.84, src: 7, age: "19h", evidence: "reported", precision: "city" },
  { id: "ev-1449", title: "Volcanic ash advisory closes Bali airport", cat: "Natural hazard", sub: "Ash advisory", place: "Denpasar", country: "Indonesia", iso: "IDN", lon: 115.19, lat: -8.75, sev: 5.4, imp: 4.9, conf: 0.91, src: 8, age: "14h", evidence: "corroborated", precision: "site" },
  { id: "ev-1457", title: "Typhoon warning issued for eastern Luzon", cat: "Natural hazard", sub: "Storm warning", place: "Luzon", country: "Philippines", iso: "PHL", lon: 121.9, lat: 16.4, sev: 7.0, imp: 6.4, conf: 0.94, src: 12, age: "5h", evidence: "corroborated", precision: "region" },
  { id: "ev-1465", title: "Curfew extended in Rakhine state", cat: "Civil unrest", sub: "Curfew", place: "Sittwe", country: "Myanmar", iso: "MMR", lon: 92.9, lat: 20.15, sev: 5.7, imp: 5.1, conf: 0.63, src: 3, age: "20h", evidence: "single", precision: "region" },

  // --- Americas -----------------------------------------------------------
  { id: "ev-1501", title: "Port strike enters third day at Santos", cat: "Economic", sub: "Labour action", place: "Santos", country: "Brazil", iso: "BRA", lon: -46.33, lat: -23.96, sev: 5.3, imp: 5.0, conf: 0.87, src: 9, age: "13h", evidence: "corroborated", precision: "site" },
  { id: "ev-1509", title: "Drought drainage slows Paraná navigation", cat: "Transport", sub: "Route restriction", place: "Paraná river", country: "Argentina", iso: "ARG", lon: -58.9, lat: -31.4, sev: 4.4, imp: 4.0, conf: 0.79, src: 5, age: "16h", evidence: "reported", precision: "route" },
  { id: "ev-1517", title: "Wildfire evacuations near Valparaíso", cat: "Natural hazard", sub: "Wildfire", place: "Valparaíso", country: "Chile", iso: "CHL", lon: -71.62, lat: -33.04, sev: 6.4, imp: 5.8, conf: 0.88, src: 7, age: "9h", evidence: "corroborated", precision: "region" },
  { id: "ev-1525", title: "Armed robbery convoy on Panamericana Norte", cat: "Security", sub: "Cargo theft", place: "Lima", country: "Peru", iso: "PER", lon: -77.03, lat: -12.05, sev: 4.2, imp: 3.9, conf: 0.7, src: 4, age: "18h", evidence: "reported", precision: "route" },
  { id: "ev-1533", title: "Hurricane watch issued for Florida panhandle", cat: "Natural hazard", sub: "Storm warning", place: "Tallahassee", country: "United States", iso: "USA", lon: -84.28, lat: 30.44, sev: 6.9, imp: 6.3, conf: 0.96, src: 21, age: "4h", evidence: "corroborated", precision: "region" },
  { id: "ev-1541", title: "Rail derailment closes Ohio freight corridor", cat: "Transport", sub: "Route closure", place: "Youngstown", country: "United States", iso: "USA", lon: -80.65, lat: 41.1, sev: 5.1, imp: 4.7, conf: 0.85, src: 8, age: "15h", evidence: "corroborated", precision: "route" },
  { id: "ev-1549", title: "Protest blockades continue in La Paz", cat: "Civil unrest", sub: "Road blockade", place: "La Paz", country: "Bolivia", iso: "BOL", lon: -68.15, lat: -16.5, sev: 5.0, imp: 4.5, conf: 0.75, src: 6, age: "17h", evidence: "reported", precision: "city" },
  { id: "ev-1557", title: "Cartel road attacks reported in Sinaloa", cat: "Armed conflict", sub: "Armed clash", place: "Culiacán", country: "Mexico", iso: "MEX", lon: -107.39, lat: 24.8, sev: 6.8, imp: 6.2, conf: 0.72, src: 7, age: "12h", evidence: "reported", precision: "region" },

  // --- Oceania ------------------------------------------------------------
  { id: "ev-1601", title: "Cyclone watch issued for Coral Sea", cat: "Natural hazard", sub: "Storm warning", place: "Coral Sea", country: "Australia", iso: "AUS", lon: 154.0, lat: -18.0, sev: 5.6, imp: 5.0, conf: 0.93, src: 10, age: "6h", evidence: "corroborated", precision: "area" },
  { id: "ev-1609", title: "Undersea cable fault degrades Pacific connectivity", cat: "Infrastructure", sub: "Service outage", place: "Suva", country: "Fiji", iso: "FJI", lon: 178.44, lat: -18.14, sev: 4.5, imp: 4.2, conf: 0.81, src: 4, age: "21h", evidence: "reported", precision: "area" },
];

/** Cluster definitions for the world view — real grouping, not decoration. */
export const CLUSTERS = [
  { lon: 34.8, lat: 31.4, count: 4, sev: 9.1, name: "Gaza" },
  { lon: 32.0, lat: 48.5, count: 3, sev: 8.7, name: "Eastern Europe" },
  { lon: 43.0, lat: 34.5, count: 4, sev: 8.2, name: "Levant–Iraq" },
  { lon: 121.0, lat: 25.0, count: 3, sev: 7.8, name: "Taiwan Strait" },
  { lon: 22.0, lat: 12.0, count: 4, sev: 7.7, name: "Sahel" },
  { lon: -84.0, lat: 32.0, count: 3, sev: 6.9, name: "Southeast US" },
  { lon: 82.0, lat: 25.0, count: 4, sev: 6.6, name: "South Asia" },
];

export const SEVERITY_LABEL = (v) =>
  v === null || v === undefined ? "Unassessed" : v >= 8.5 ? "Critical" : v >= 6.5 ? "High" : v >= 4.5 ? "Moderate" : v >= 2.5 ? "Low" : "Minimal";

export const EVIDENCE = {
  corroborated: { label: "Corroborated", glyph: "check", note: "2+ independent sources, 1 official" },
  reported: { label: "Reported", glyph: "doc", note: "2+ independent, none official" },
  single: { label: "Single source", glyph: "flag", note: "One source only — unconfirmed" },
  assessed: { label: "Model assessment", glyph: "nodes", note: "Interpretation, not a fact" },
};

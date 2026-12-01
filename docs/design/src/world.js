/**
 * World geometry for the mockups.
 *
 * Reads the same Natural Earth GeoJSON the app ships
 * (frontend/public/world.geojson) and reproduces the equirectangular
 * projection from components/globe/flatMapProjection.jsx, so the mockups show
 * the real continents the product renders — not a decorative approximation.
 */
import fs from "node:fs";
import path from "node:path";

const W = 1000;
const H = 500;

function rings(geometry) {
  if (!geometry || !geometry.coordinates) return [];
  if (geometry.type === "Polygon") return geometry.coordinates;
  if (geometry.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

function ringArea(points) {
  let a = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** Equirectangular projection matching flatMapProjection.jsx. */
export function project(lon, lat, box) {
  const x = ((lon + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return [box.x + (x / W) * box.w, box.y + (y / H) * box.h];
}

let cache = null;
function load() {
  if (cache) return cache;
  const candidates = [
    path.resolve(process.cwd(), "../../frontend/public/world.geojson"),
    path.resolve(process.cwd(), "frontend/public/world.geojson"),
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  if (!file) throw new Error(`world.geojson not found (tried ${candidates.join(", ")})`);
  cache = JSON.parse(fs.readFileSync(file, "utf8"));
  return cache;
}

/**
 * One entry per country with its projected path. Rings smaller than `minArea`
 * (projected px²) are dropped so islets don't turn the render into mush.
 */
export function countryPaths(box, { minArea = 12 } = {}) {
  const geojson = load();
  const out = [];
  for (const feature of geojson.features) {
    const parts = [];
    for (const ring of rings(feature.geometry)) {
      const pts = ring
        .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map((p) => project(p[0], p[1], box))
        .map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
      if (pts.length < 3) continue;
      if (ringArea(pts) < minArea) continue;
      parts.push(`M${pts.map(([x, y]) => `${x} ${y}`).join("L")}Z`);
    }
    if (!parts.length) continue;
    out.push({
      name: feature.properties.NAME,
      iso: feature.properties.ADM0_A3 || feature.properties.ISO_A3_EH,
      labelX: project(feature.properties.LABEL_X, feature.properties.LABEL_Y, box),
      d: parts.join(""),
    });
  }
  return out;
}

/** Concatenated path for every landmass (single draw call). */
export function landPath(box, opts) {
  return countryPaths(box, opts)
    .map((c) => c.d)
    .join("");
}

/** Graticule lines every `step` degrees. */
export function graticule(box, { step = 30 } = {}) {
  const lines = [];
  for (let lon = -180; lon <= 180; lon += step) {
    const [x1, y1] = project(lon, 84, box);
    const [x2, y2] = project(lon, -84, box);
    lines.push({ x1, y1, x2, y2 });
  }
  for (let lat = -60; lat <= 60; lat += step) {
    const [x1, y1] = project(-180, lat, box);
    const [x2, y2] = project(180, lat, box);
    lines.push({ x1, y1, x2, y2 });
  }
  return lines;
}

/**
 * Orthographic globe projection — the front hemisphere only, matching the
 * look of the app's globe.gl surface. Returns per-country path data with
 * rings clipped at the horizon, plus a function to place markers.
 */
export function orthographic(centre, { lon0 = -18, lat0 = 16 } = {}) {
  const rad = (d) => (d * Math.PI) / 180;
  const lon0r = rad(lon0);
  const lat0r = rad(lat0);
  const R = centre.r;

  const projectPoint = (lon, lat) => {
    const l = rad(lon);
    const p = rad(lat);
    const x = Math.cos(p) * Math.sin(l - lon0r);
    const y = Math.cos(lat0r) * Math.sin(p) - Math.sin(lat0r) * Math.cos(p) * Math.cos(l - lon0r);
    const z = Math.sin(lat0r) * Math.sin(p) + Math.cos(lat0r) * Math.cos(p) * Math.cos(l - lon0r);
    return { x: centre.cx + R * x, y: centre.cy - R * y, z };
  };

  const geojson = load();
  const out = [];
  for (const feature of geojson.features) {
    const parts = [];
    for (const ring of rings(feature.geometry)) {
      let current = [];
      for (const point of ring) {
        if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) continue;
        const projected = projectPoint(point[0], point[1]);
        if (projected.z > 0.02) {
          current.push(projected);
        } else if (current.length) {
          if (current.length > 2) parts.push(current);
          current = [];
        }
      }
      if (current.length > 2) parts.push(current);
    }
    if (!parts.length) continue;
    const d = parts
      .map((pts) => `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`)
      .join("");
    out.push({ name: feature.properties.NAME, iso: feature.properties.ADM0_A3, d });
  }
  return { countries: out, projectPoint };
}

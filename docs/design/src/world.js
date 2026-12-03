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

/**
 * Equirectangular projection matching flatMapProjection.jsx.
 *
 * `box` is the *viewport*: the full world is mapped into it, then clipped.
 * Pass `{ lon0, lat0, span }` to show a region instead of the whole globe —
 * span is the number of degrees of longitude across the box width.
 */
export function project(lon, lat, box) {
  const x = ((lon + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  if (box.span) {
    const cx = ((((box.lon0 ?? 0) + 180) / 360) * W);
    const cy = (((90 - (box.lat0 ?? 0)) / 180) * H);
    const scale = box.w / ((box.span / 360) * W);
    return [box.x + (x - cx) * scale + box.w / 2, box.y + (y - cy) * scale + box.h / 2];
  }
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
 * Unwrap a ring that crosses the antimeridian.
 *
 * Russia and Fiji have polygons with vertices either side of ±180. Projected
 * literally, the ring closes with a long chord across the whole map and the
 * fill smears into a vertical band. Adding 360 to the negative longitudes
 * keeps the ring contiguous, which is the correct equirectangular rendering.
 */
function unwrapRing(ring) {
  let sumSin = 0;
  let sumCos = 0;
  let n = 0;
  for (const p of ring) {
    if (!Array.isArray(p) || !Number.isFinite(p[0])) continue;
    const a = (p[0] * Math.PI) / 180;
    sumSin += Math.sin(a);
    sumCos += Math.cos(a);
    n += 1;
  }
  if (!n) return ring;
  const mean = (Math.atan2(sumSin, sumCos) * 180) / Math.PI;

  // Unwrap each vertex to whichever 360° copy is nearest the ring's circular
  // mean. Shifting "every negative longitude" instead would drag Russia's
  // western edge to +390° and leave a hole in the map.
  const unwrapped = ring.map((p) => {
    if (!Array.isArray(p) || !Number.isFinite(p[0])) return p;
    let lon = p[0];
    while (lon - mean > 180) lon -= 360;
    while (mean - lon > 180) lon += 360;
    return [lon, p[1]];
  });

  // If the ring still straddles the seam symmetrically, leave it alone.
  const lons = unwrapped.map((p) => p[0]);
  return Math.max(...lons) - Math.min(...lons) > 180 ? ring : unwrapped;
}

/** Bounding box of a point list. */
function bboxOf(pts) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/** Cheap bbox-vs-viewport test over the numbers in a path string. */
function intersectsBox(d, box) {
  const nums = String(d).match(/-?\d*\.?\d+/g);
  if (!nums || nums.length < 4) return false;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = parseFloat(nums[i]);
    const y = parseFloat(nums[i + 1]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // Pad generously: a country that merely touches the edge still contributes.
  const pad = 24;
  return !(maxX < box.x - pad || minX > box.x + box.w + pad || maxY < box.y - pad || minY > box.y + box.h + pad);
}

/**
 * Sutherland–Hodgman clip of a ring against the viewport rectangle.
 *
 * Retained for callers that need a true geometric clip; the country renderer
 * no longer uses it (see countryPaths).
 *
 * Division by a zero-length edge is guarded explicitly: a vertex lying exactly
 * on a clip line makes the intersection denominator 0, which yielded Infinity
 * and then crashed the SVG rasteriser's bounding-box pass.
 */
function clipRing(points, box) {
  const EPS = 1e-9;
  const x0 = box.x;
  const x1 = box.x + box.w;
  const y0 = box.y;
  const y1 = box.y + box.h;

  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  const edges = [
    {
      inside: (p) => p[0] >= x0 - EPS,
      cut: (a, b) => {
        const d = b[0] - a[0];
        return Math.abs(d) < EPS ? [x0, a[1]] : lerp(a, b, (x0 - a[0]) / d);
      },
    },
    {
      inside: (p) => p[0] <= x1 + EPS,
      cut: (a, b) => {
        const d = b[0] - a[0];
        return Math.abs(d) < EPS ? [x1, a[1]] : lerp(a, b, (x1 - a[0]) / d);
      },
    },
    {
      inside: (p) => p[1] >= y0 - EPS,
      cut: (a, b) => {
        const d = b[1] - a[1];
        return Math.abs(d) < EPS ? [a[0], y0] : lerp(a, b, (y0 - a[1]) / d);
      },
    },
    {
      inside: (p) => p[1] <= y1 + EPS,
      cut: (a, b) => {
        const d = b[1] - a[1];
        return Math.abs(d) < EPS ? [a[0], y1] : lerp(a, b, (y1 - a[1]) / d);
      },
    },
  ];

  let out = points;
  for (let e = 0; e < 4; e += 1) {
    const { inside, cut } = edges[e];
    const next = [];
    for (let i = 0; i < out.length; i += 1) {
      const cur = out[i];
      const prev = out[(i + out.length - 1) % out.length];
      const curIn = inside(cur);
      const prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) next.push(cut(prev, cur));
        next.push(cur);
      } else if (prevIn) {
        next.push(cut(prev, cur));
      }
    }
    out = next;
    if (!out.length) return null;
  }

  // Reject anything degenerate: non-finite values, no area, or a ring that
  // intersects itself. Sutherland–Hodgman turns a concave polygon that leaves
  // and re-enters the viewport into a bowtie, which no renderer can fill
  // sensibly — dropping the sliver is better than drawing the bowtie.
  const r = (v) => Math.round(v * 10) / 10;
  const cleaned = out.map(([x, y]) => [r(x), r(y)]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (cleaned.length < 3 || ringArea(cleaned) < 0.5) return null;
  if (selfIntersects(cleaned)) return null;
  return cleaned;
}

/** True when any two non-adjacent edges of the ring cross. */
function selfIntersects(ring) {
  const n = ring.length;
  if (n < 4) return false;
  const seg = (a, b, c, d) => {
    const orient = (p, q, r2) => {
      const v = (q[1] - p[1]) * (r2[0] - q[0]) - (q[0] - p[0]) * (r2[1] - q[1]);
      return v > 1e-9 ? 1 : v < -1e-9 ? -1 : 0;
    };
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    return o1 !== o2 && o3 !== o4;
  };
  for (let i = 0; i < n; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue;
      if (seg(a, b, ring[j], ring[(j + 1) % n])) return true;
    }
  }
  return false;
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
    for (const raw of rings(feature.geometry)) {
      const ring = unwrapRing(raw);
      const pts = ring
        .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
        .map((p) => project(p[0], p[1], box))
        .map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
      if (pts.length < 3) continue;
      if (ringArea(pts) < minArea) continue;
      // A ring wider than 340° is the Antarctica base or an un-unwrapped
      // antimeridian polygon; drawn literally it becomes a full-height band.
      const wide = bboxOf(pts);
      if (wide.maxX - wide.minX > (box.w * 340) / 360) continue;
      // At a regional zoom, drop rings that cannot be drawn correctly instead
      // of emitting geometry that breaks the renderer:
      //  - wholly outside the viewport (bbox far test)
      //  - crossing the viewport edge, unless clipping produced a valid ring
      //  - clipped into a self-intersecting bowtie
      let draw = pts;
      if (box.span) {
        const bbox = bboxOf(pts);
        const pad = 40;
        const inside = bbox.maxX >= box.x - pad && bbox.minX <= box.x + box.w + pad && bbox.maxY >= box.y - pad && bbox.minY <= box.y + box.h + pad;
        if (!inside) continue;
        const wholly = bbox.minX >= box.x && bbox.maxX <= box.x + box.w && bbox.minY >= box.y && bbox.maxY <= box.y + box.h;
        if (!wholly) {
          const clipped = clipRing(pts, box);
          if (!clipped) continue;
          draw = clipped;
        }
      }
      parts.push(`M${draw.map(([x, y]) => `${x} ${y}`).join("L")}Z`);
    }
    if (!parts.length) continue;
    if (box.span && !intersectsBox(parts.join(""), box)) continue;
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

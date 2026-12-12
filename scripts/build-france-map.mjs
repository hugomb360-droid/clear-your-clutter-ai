// Génère src/lib/france-map-data.ts à partir du GeoJSON des départements.
// Usage : node scripts/build-france-map.mjs departements.geojson
// Source : https://github.com/gregoiredavid/france-geojson (departements-version-simplifiee.geojson)
import { readFileSync, writeFileSync } from "node:fs";

const input = process.argv[2];
if (!input) throw new Error("Chemin du GeoJSON requis");
const geo = JSON.parse(readFileSync(input, "utf8"));

// Projection conique conforme de Lambert (parallèles 44° et 49°), centrée sur la France.
const rad = Math.PI / 180;
const phi1 = 44 * rad, phi2 = 49 * rad, phi0 = 46.5 * rad, lam0 = 3 * rad;
const n = Math.log(Math.cos(phi1) / Math.cos(phi2)) /
  Math.log(Math.tan(Math.PI / 4 + phi2 / 2) / Math.tan(Math.PI / 4 + phi1 / 2));
const F = (Math.cos(phi1) * Math.pow(Math.tan(Math.PI / 4 + phi1 / 2), n)) / n;
const rho = (phi) => F / Math.pow(Math.tan(Math.PI / 4 + phi / 2), n);
const rho0 = rho(phi0);
const raw = (lat, lng) => {
  const r = rho(lat * rad);
  const t = n * (lng * rad - lam0);
  return [r * Math.sin(t), rho0 - r * Math.cos(t)];
};

// Bornes de la France métropolitaine -> échelle
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
const eachRing = (g, fn) => {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  polys.forEach((p) => p.forEach(fn));
};
for (const f of geo.features) {
  eachRing(f.geometry, (ring) => ring.forEach(([lng, lat]) => {
    const [x, y] = raw(lat, lng);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }));
}
const W = 640;
const scale = (W - 24) / (maxX - minX);
const H = Math.ceil((maxY - minY) * scale + 24);
const ox = 12 - minX * scale;
const oy = 12 + maxY * scale; // y inversé
const pt = (lat, lng) => {
  const [x, y] = raw(lat, lng);
  return [x * scale + ox, oy - y * scale];
};

function dp(points, eps) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0], [bx, by] = points[points.length - 1];
  let idx = -1, dmax = 0;
  const len = Math.hypot(bx - ax, by - ay) || 1e-9;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const d = Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / len;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= eps) return [points[0], points[points.length - 1]];
  return [...dp(points.slice(0, idx + 1), eps).slice(0, -1), ...dp(points.slice(idx), eps)];
}
const r1 = (v) => Math.round(v * 10) / 10;

const out = [];
for (const f of geo.features) {
  const code = String(f.properties.code);
  if (!/^(\d\d|2A|2B)$/.test(code)) continue; // métropole uniquement
  let d = "";
  let best = { area: -1, cx: 0, cy: 0 };
  eachRing(f.geometry, (ring) => {
    const pts = ring.map(([lng, lat]) => pt(lat, lng));
    // anneau fermé : on le coupe en deux pour que Douglas-Peucker ait un segment de référence
    const mid = Math.floor(pts.length / 2);
    const s = [...dp(pts.slice(0, mid + 1), 0.5).slice(0, -1), ...dp(pts.slice(mid), 0.5)];
    if (s.length < 4) return;
    d += "M" + s.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L") + "Z";
    // centroïde du polygone (formule de l'aire signée)
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const c = x0 * y1 - x1 * y0;
      a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
    }
    a /= 2;
    if (Math.abs(a) > best.area && a !== 0) best = { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
  });
  out.push({ code, name: f.properties.nom, d, cx: r1(best.cx), cy: r1(best.cy) });
}
out.sort((a, b) => a.code.localeCompare(b.code));

const file = `// Fichier généré par scripts/build-france-map.mjs — ne pas modifier à la main.
// Départements de France métropolitaine projetés en conique conforme de Lambert.
export const FRANCE_VIEWBOX = { width: ${W}, height: ${H} } as const;

export interface MapDepartment {
  code: string;
  name: string;
  /** Tracé SVG du département. */
  d: string;
  /** Point d'ancrage (centre du plus grand polygone). */
  cx: number;
  cy: number;
}

export const FRANCE_DEPARTMENTS: MapDepartment[] = ${JSON.stringify(out)};

const RAD = Math.PI / 180;
const N = ${n};
const F = ${F};
const RHO0 = ${rho0};
const SCALE = ${scale};
const OX = ${ox};
const OY = ${oy};

/** Projette une latitude / longitude sur le repère du SVG. */
export function projectFrance(lat: number, lng: number): [number, number] {
  const r = F / Math.pow(Math.tan(Math.PI / 4 + (lat * RAD) / 2), N);
  const t = N * (lng * RAD - ${lam0});
  const x = r * Math.sin(t);
  const y = RHO0 - r * Math.cos(t);
  return [x * SCALE + OX, OY - y * SCALE];
}
`;
writeFileSync("src/lib/france-map-data.ts", file);
console.log("départements :", out.length, "taille :", (file.length / 1024).toFixed(0), "Ko", "viewBox", W, H);

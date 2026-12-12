import { CITIES } from "./cities";
import { CITY_COORDS } from "./city-coords";
import { FRANCE_DEPARTMENTS, projectFrance } from "./france-map-data";
import { averageRating, rankProfessionals, type PublicPro } from "./public-profiles";

/**
 * Données de la carte de France de l'accueil : où se trouvent les pros et ce que l'on
 * affiche quand on clique sur une ville.
 */

/** Distance (en unités du SVG) en dessous de laquelle deux villes partagent un repère. */
const CLUSTER_DISTANCE = 16;

export interface MapPlace {
  id: string;
  kind: "city" | "department";
  label: string;
  x: number;
  y: number;
  /** Pages villes rattachées à ce repère (vide pour un département). */
  citySlugs: string[];
  /** Départements couverts par ce repère. */
  deptCodes: string[];
  pros: PublicPro[];
}

/** Code de département (« 75 », « 2A »…) d'une zone d'intervention : département ou code postal. */
export function zoneDepartment(zone: string): string | null {
  const value = zone.trim().toUpperCase();
  if (/^2[AB]$/.test(value)) return value;
  if (/^\d{2}$/.test(value)) return value;
  if (/^\d{5}$/.test(value)) {
    if (value.startsWith("97") || value.startsWith("98")) return null;
    if (value.startsWith("20")) return Number(value.slice(0, 3)) <= 201 ? "2A" : "2B";
    return value.slice(0, 2);
  }
  return null;
}

export function proDepartments(pro: Pick<PublicPro, "postal_codes">): string[] {
  const codes = new Set<string>();
  for (const zone of pro.postal_codes) {
    const code = zoneDepartment(zone);
    if (code) codes.add(code);
  }
  return [...codes];
}

function cityDepartment(department: string): string | null {
  return /\((\w{2,3})\)\s*$/.exec(department)?.[1]?.toUpperCase() ?? null;
}

/** Repères de villes : les villes très proches (Paris, Versailles, Saint-Denis…) partagent un repère. */
function cityPlaces(): MapPlace[] {
  const places: MapPlace[] = [];
  for (const city of CITIES) {
    const coords = CITY_COORDS[city.slug];
    if (!coords) continue;
    const [x, y] = projectFrance(coords[0], coords[1]);
    const dept = cityDepartment(city.department);
    const near = places.find((p) => Math.hypot(p.x - x, p.y - y) < CLUSTER_DISTANCE);
    if (near) {
      near.citySlugs.push(city.slug);
      if (dept && !near.deptCodes.includes(dept)) near.deptCodes.push(dept);
      continue;
    }
    places.push({
      id: city.slug,
      kind: "city",
      label: city.name,
      x,
      y,
      citySlugs: [city.slug],
      deptCodes: dept ? [dept] : [],
      pros: [],
    });
  }
  return places;
}

export function buildMapPlaces(pros: PublicPro[]): MapPlace[] {
  const cities = cityPlaces();
  const covered = new Set(cities.flatMap((p) => p.deptCodes));
  const proDepts = new Map(pros.map((pro) => [pro.slug, proDepartments(pro)]));

  for (const place of cities) {
    place.pros = rankProfessionals(
      pros.filter((pro) => proDepts.get(pro.slug)?.some((code) => place.deptCodes.includes(code))),
    );
  }

  const departments: MapPlace[] = [];
  for (const dept of FRANCE_DEPARTMENTS) {
    if (covered.has(dept.code)) continue;
    const inDept = pros.filter((pro) => proDepts.get(pro.slug)?.includes(dept.code));
    if (!inDept.length) continue;
    departments.push({
      id: `dept-${dept.code}`,
      kind: "department",
      label: dept.name,
      x: dept.cx,
      y: dept.cy,
      citySlugs: [],
      deptCodes: [dept.code],
      pros: rankProfessionals(inDept),
    });
  }
  return [...cities, ...departments];
}

/** Départements où au moins un pro intervient (pour colorer la carte). */
export function coveredDepartments(pros: PublicPro[]): Set<string> {
  return new Set(pros.flatMap(proDepartments));
}

/** Nom complet d'un repère : « Paris et ses environs » quand plusieurs villes sont regroupées. */
export function placeTitle(place: MapPlace): string {
  return place.kind === "city" && place.citySlugs.length > 1
    ? `${place.label} et ses environs`
    : place.label;
}

export function priceLabel(pro: Pick<PublicPro, "price_per_m3">): string | null {
  const price = pro.price_per_m3;
  if (price === null || price === undefined || !Number.isFinite(price)) return null;
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(price)} €/m³`;
}

export function ratingLabel(pro: PublicPro): string {
  const rating = averageRating(pro.reviews);
  return rating === null
    ? "Pas encore d’avis"
    : `${rating.toFixed(1)} / 5 · ${pro.reviews.length} avis`;
}

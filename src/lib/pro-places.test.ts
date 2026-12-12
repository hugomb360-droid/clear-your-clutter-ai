import { describe, expect, it } from "vitest";
import { buildMapPlaces, proDepartments, zoneDepartment } from "./pro-places";
import type { PublicPro } from "./public-profiles";

const pro = (slug: string, zones: string[]): PublicPro => ({
  slug,
  company_name: slug,
  description: null,
  postal_codes: zones,
  service_types: [],
  logo_path: null,
  portfolio_paths: [],
  siret_verified: true,
  insurance_verified: true,
  completed_count: 0,
  reviews: [],
});

describe("zoneDepartment", () => {
  it("reconnaît départements et codes postaux", () => {
    expect(zoneDepartment("75")).toBe("75");
    expect(zoneDepartment("16000")).toBe("16");
    expect(zoneDepartment("2a")).toBe("2A");
    expect(zoneDepartment("20000")).toBe("2A");
    expect(zoneDepartment("20200")).toBe("2B");
    expect(zoneDepartment("97400")).toBeNull();
    expect(zoneDepartment("abc")).toBeNull();
  });

  it("déduplique les zones d'un pro", () => {
    expect(proDepartments({ postal_codes: ["33000", "33100", "40"] }).sort()).toEqual(["33", "40"]);
  });
});

describe("buildMapPlaces", () => {
  const places = buildMapPlaces([
    pro("a", ["16"]),
    pro("b", ["92"]),
    pro("c", ["24"]),
    pro("d", ["16", "24"]),
  ]);

  it("rattache un pro à la ville de son département", () => {
    expect(places.find((p) => p.id === "angouleme")?.pros.map((p) => p.slug).sort()).toEqual([
      "a",
      "d",
    ]);
  });

  it("regroupe les villes très proches sous Paris", () => {
    const paris = places.find((p) => p.id === "paris");
    expect(paris?.citySlugs).toContain("boulogne-billancourt");
    expect(paris?.pros.map((p) => p.slug)).toEqual(["b"]);
  });

  it("crée un repère de département quand aucune ville n'est couverte", () => {
    const dordogne = places.find((p) => p.id === "dept-24");
    expect(dordogne?.kind).toBe("department");
    expect(dordogne?.pros.map((p) => p.slug).sort()).toEqual(["c", "d"]);
  });
});

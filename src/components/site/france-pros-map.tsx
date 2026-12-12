import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Building2, MapPin, ShieldCheck, Star } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";
import { FRANCE_DEPARTMENTS, FRANCE_VIEWBOX } from "@/lib/france-map-data";
import {
  buildMapPlaces,
  coveredDepartments,
  placeTitle,
  priceLabel,
  ratingLabel,
  type MapPlace,
} from "@/lib/pro-places";
import { CITIES } from "@/lib/cities";
import { publicProfessionalsQuery } from "@/lib/public-profiles.queries";
import { verifiedBadge, type PublicPro } from "@/lib/public-profiles";

const MAJOR_LABELS = 10;
const MAX_LISTED = 5;

const btnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright focus-visible:ring-offset-2";
const btnOutline =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-2 border-brand-ink px-5 text-[15px] font-bold text-brand-ink transition-colors hover:bg-brand-ink hover:text-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright focus-visible:ring-offset-2";

/**
 * Carte de France des professionnels : un repère par ville (avec le nombre de pros),
 * un clic sur une ville liste ses pros, un clic sur un pro ouvre son profil.
 */
export default function FranceProsMap() {
  const { data, isPending, isError } = useQuery(publicProfessionalsQuery);
  const pros = useMemo(() => data ?? [], [data]);
  const places = useMemo(() => buildMapPlaces(pros), [pros]);
  const covered = useMemo(() => coveredDepartments(pros), [pros]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);

  const selected = useMemo<MapPlace | null>(() => {
    if (!selectedId) return null;
    const found = places.find((p) => p.id === selectedId);
    if (found) return found;
    const code = selectedId.replace("dept-", "");
    const dept = FRANCE_DEPARTMENTS.find((d) => d.code === code);
    if (!dept) return null;
    return {
      id: selectedId,
      kind: "department",
      label: dept.name,
      x: dept.cx,
      y: dept.cy,
      citySlugs: [],
      deptCodes: [dept.code],
      pros: [],
    };
  }, [places, selectedId]);

  const withPros = useMemo(
    () => places.filter((p) => p.pros.length > 0).sort((a, b) => b.pros.length - a.pros.length),
    [places],
  );
  const selectedDepts = new Set(selected?.deptCodes ?? []);

  const selectDepartment = (code: string) => {
    const cluster = places.find((p) => p.kind === "city" && p.deptCodes.includes(code));
    setSelectedId(cluster ? cluster.id : `dept-${code}`);
  };

  const selectableOptions = [
    ...places.filter((p) => p.kind === "city"),
    ...places.filter((p) => p.kind === "department"),
  ];

  const onKey = (event: KeyboardEvent, id: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedId(id);
    }
  };

  const { width, height } = FRANCE_VIEWBOX;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-8">
      <div className="rounded-[28px] bg-[#F2FAF4] p-3 sm:p-5">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="group"
          aria-label="Carte de France des professionnels du débarras"
          className="mx-auto block h-auto w-full max-w-[640px] select-none"
        >
          <g>
            {FRANCE_DEPARTMENTS.map((dept) => {
              const active = selectedDepts.has(dept.code);
              const has = covered.has(dept.code);
              return (
                <path
                  key={dept.code}
                  d={dept.d}
                  onClick={() => selectDepartment(dept.code)}
                  className={`cursor-pointer stroke-white stroke-[0.9] transition-colors ${
                    active
                      ? "fill-[#7CCB98]"
                      : has
                        ? "fill-[#BFE5CC] hover:fill-[#A3D9B6]"
                        : "fill-[#E1F1E7] hover:fill-[#CFE8D8]"
                  }`}
                >
                  <title>{dept.name}</title>
                </path>
              );
            })}
          </g>
          <g>
            {[...places]
              .filter((p) => p.kind === "city" || p.pros.length > 0)
              .sort((a, b) => a.pros.length - b.pros.length)
              .map((place, index) => {
                const count = place.pros.length;
                const isSelected = selectedId === place.id;
                const isHover = hoverId === place.id;
                const radius = count ? 9 + Math.min(count, 12) * 0.55 : 6;
                const major =
                  place.kind === "city" &&
                  places.filter((p) => p.kind === "city").indexOf(place) < MAJOR_LABELS;
                const showLabel =
                  (place.kind === "city" && (count > 0 || major)) || isSelected || isHover;
                const onEast = place.x > width * 0.74;
                return (
                  <g
                    key={place.id}
                    transform={`translate(${place.x.toFixed(1)} ${place.y.toFixed(1)})`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${placeTitle(place)} : ${count} professionnel${count > 1 ? "s" : ""}`}
                    className="cursor-pointer outline-none [&:focus-visible>.ring]:stroke-brand-ink"
                    data-index={index}
                    onClick={() => setSelectedId(place.id)}
                    onKeyDown={(event) => onKey(event, place.id)}
                    onMouseEnter={() => setHoverId(place.id)}
                    onMouseLeave={() => setHoverId(null)}
                    onFocus={() => setHoverId(place.id)}
                    onBlur={() => setHoverId(null)}
                  >
                    <circle r={Math.max(radius + 8, 16)} fill="transparent" />
                    {isSelected && <circle r={radius + 7} className="fill-brand-bright/30" />}
                    <circle
                      r={radius + 2.5}
                      fill="none"
                      strokeWidth={2.5}
                      className="ring stroke-transparent"
                    />
                    <circle
                      r={radius}
                      strokeWidth={count ? 2.5 : 2}
                      className={
                        count
                          ? "fill-primary stroke-white"
                          : isSelected
                            ? "fill-brand-ink stroke-white"
                            : "fill-white stroke-primary"
                      }
                    />
                    {count > 0 && (
                      <text
                        textAnchor="middle"
                        dy="0.35em"
                        className="pointer-events-none fill-white text-[11px] font-extrabold"
                      >
                        {count}
                      </text>
                    )}
                    {showLabel && (
                      <text
                        x={onEast ? -(radius + 5) : radius + 5}
                        dy="0.35em"
                        textAnchor={onEast ? "end" : "start"}
                        strokeLinejoin="round"
                        className={`pointer-events-none fill-brand-ink stroke-white stroke-[3px] text-[11.5px] font-bold [paint-order:stroke] ${
                          count > 0 || isSelected || isHover ? "" : "max-sm:hidden"
                        }`}
                      >
                        {place.label}
                      </text>
                    )}
                  </g>
                );
              })}
          </g>
        </svg>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-full bg-primary" aria-hidden="true" />
            Ville avec des pros
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block size-3 rounded-full border-2 border-primary bg-white"
              aria-hidden="true"
            />
            Ville couverte, pros bientôt
          </span>
        </p>
      </div>

      <div className="rounded-[28px] border border-border bg-white p-5 sm:p-7" aria-live="polite">
        <label htmlFor="map-place" className="sr-only">
          Choisir une ville
        </label>
        <select
          id="map-place"
          value={selected?.id ?? ""}
          onChange={(event) => setSelectedId(event.target.value || null)}
          className="h-12 w-full rounded-full border-2 border-brand-ink bg-white px-5 text-[15px] font-semibold text-brand-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright"
        >
          <option value="">Choisir une ville…</option>
          {selectableOptions.map((place) => (
            <option key={place.id} value={place.id}>
              {placeTitle(place)}
              {place.pros.length ? ` (${place.pros.length})` : ""}
            </option>
          ))}
        </select>

        {selected ? (
          <PlacePanel place={selected} onBack={() => setSelectedId(null)} />
        ) : (
          <Overview
            loading={isPending}
            failed={isError}
            total={pros.length}
            top={withPros}
            onPick={setSelectedId}
          />
        )}
      </div>
    </div>
  );
}

function Overview({
  loading,
  failed,
  total,
  top,
  onPick,
}: {
  loading: boolean;
  failed: boolean;
  total: number;
  top: MapPlace[];
  onPick: (id: string) => void;
}) {
  return (
    <div className="mt-6">
      <h3 className="text-[22px] font-extrabold leading-tight tracking-[-0.01em] text-brand-ink">
        Cliquez sur votre ville pour voir les pros
      </h3>
      {loading ? (
        <p className="mt-3 text-[15px] text-muted-foreground">Chargement des professionnels…</p>
      ) : failed ? (
        <p className="mt-3 text-[15px] text-muted-foreground">
          L'annuaire est momentanément indisponible. Vous pouvez quand même lancer votre devis : il
          sera transmis aux pros de votre secteur.
        </p>
      ) : total > 0 ? (
        <>
          <p className="mt-3 text-[15px] text-muted-foreground">
            {total} professionnel{total > 1 ? "s" : ""} référencé{total > 1 ? "s" : ""} sur la
            carte. Choisissez une ville, puis ouvrez le profil d'un pro.
          </p>
          <ul className="mt-5 divide-y divide-border rounded-2xl border border-border">
            {top.slice(0, 6).map((place) => (
              <li key={place.id}>
                <button
                  type="button"
                  onClick={() => onPick(place.id)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[15px] font-semibold text-brand-ink transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-brand-bright"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="size-4 text-primary" aria-hidden="true" />
                    {placeTitle(place)}
                  </span>
                  <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[13px] font-bold">
                    {place.pros.length} pro{place.pros.length > 1 ? "s" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
          Le réseau se construit ville par ville. Lancez votre devis : il est transmis aux
          débarrasseurs vérifiés qui couvrent votre code postal, dès qu'il y en a un.
        </p>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link to="/estimation" search={{ type: "photo" }} className={btnPrimary}>
          Lancer mon devis IA
        </Link>
        <Link to="/pros" className={btnOutline}>
          Je suis débarrasseur
        </Link>
      </div>
    </div>
  );
}

function PlacePanel({ place, onBack }: { place: MapPlace; onBack: () => void }) {
  const count = place.pros.length;
  const cityNames = place.citySlugs
    .map((slug) => CITIES.find((c) => c.slug === slug))
    .filter((c): c is (typeof CITIES)[number] => Boolean(c));
  const mainCity = cityNames[0];
  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-semibold text-primary hover:underline"
      >
        ← Toute la France
      </button>
      <h3 className="mt-2 text-[24px] font-extrabold leading-tight tracking-[-0.015em] text-brand-ink">
        {placeTitle(place)}
      </h3>
      <p className="mt-1 text-[15px] text-muted-foreground">
        {count
          ? `${count} professionnel${count > 1 ? "s" : ""} intervien${count > 1 ? "nent" : "t"} dans ce secteur.`
          : "Aucun professionnel inscrit ici pour le moment."}
      </p>

      {count > 0 ? (
        <ul className="mt-5 space-y-3">
          {place.pros.slice(0, MAX_LISTED).map((pro) => (
            <ProRow key={pro.slug} pro={pro} />
          ))}
        </ul>
      ) : (
        <p className="mt-4 rounded-2xl bg-brand-soft p-4 text-[15px] leading-relaxed text-brand-ink">
          Votre demande est transmise aux débarrasseurs vérifiés qui couvrent votre code postal.
          Vous êtes pro dans ce secteur ? Inscrivez-vous pour recevoir ces demandes.
        </p>
      )}
      {count > MAX_LISTED && (
        <Link
          to="/professionnels"
          className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-bold text-primary hover:underline"
        >
          Voir les {count} professionnels <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link to="/estimation" search={{ type: "photo" }} className={btnPrimary}>
          Demander mon devis
        </Link>
        {mainCity && (
          <Link to="/debarras/$ville" params={{ ville: mainCity.slug }} className={btnOutline}>
            Débarras {mainCity.preposition}
          </Link>
        )}
        {count === 0 && (
          <Link to="/pros" className={btnOutline}>
            Devenir partenaire
          </Link>
        )}
      </div>
      {cityNames.length > 1 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Villes regroupées :{" "}
          {cityNames.map((c, i) => (
            <span key={c.slug}>
              {i > 0 && ", "}
              <Link
                to="/debarras/$ville"
                params={{ ville: c.slug }}
                className="font-semibold text-primary hover:underline"
              >
                {c.name}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}

function ProRow({ pro }: { pro: PublicPro }) {
  const price = priceLabel(pro);
  return (
    <li className="flex items-start gap-3.5 rounded-2xl border border-border p-4 transition-colors hover:border-primary">
      {pro.logo_url ? (
        <img
          src={pro.logo_url}
          alt={`Logo ${pro.company_name}`}
          className="size-12 shrink-0 rounded-xl object-contain"
        />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
          <Building2 className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="break-words text-[17px] font-extrabold leading-snug text-brand-ink">
          {pro.company_name}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Star className="size-4 text-proposal-gold" aria-hidden="true" />
          {ratingLabel(pro)}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] font-bold">
          {price && (
            <span className="rounded-full bg-brand-ink px-2.5 py-1 text-white">
              ≈ {price} en moyenne
            </span>
          )}
          {verifiedBadge(pro) && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-brand-ink">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Vérifié
            </span>
          )}
        </div>
        <Link
          to="/pro/$slug"
          params={{ slug: pro.slug }}
          className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-bold text-primary hover:underline"
        >
          Voir le profil <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </li>
  );
}

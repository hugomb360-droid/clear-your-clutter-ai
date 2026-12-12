import { supabase } from "@/integrations/supabase/client";
import { dataUrlToBlob } from "@/lib/image";
import {
  estimateManualPrice,
  type ClutterKey,
  type ManualAccessKey,
  type SanitationKey,
} from "@/lib/manual-estimate";
import { PROPERTY_LABELS, euro, type EstimationResult, type PropertyType } from "@/lib/pricing";

/**
 * Brouillon de demande de devis : options du formulaire, sauvegarde dans le navigateur
 * (pour ne rien perdre pendant la création du compte) et publication de la demande.
 */

export type Mode = "photo" | "manuel";
export type AccessLevel = "facile" | "moyen" | "difficile";
export type AnnexKey = "garage" | "cave" | "sous-sol" | "dependance";
export type { ClutterKey, ManualAccessKey, SanitationKey };

export const ACCESS_OPTIONS: { key: AccessLevel; label: string; hint: string }[] = [
  { key: "facile", label: "Accès facile", hint: "Plain-pied, ascenseur ou camion à proximité" },
  { key: "moyen", label: "Accès moyen", hint: "Quelques étages, couloirs étroits" },
  {
    key: "difficile",
    label: "Accès difficile",
    hint: "Étages sans ascenseur, cour, stationnement compliqué",
  },
];

export const ACCESS_PRICING: Record<
  AccessLevel,
  { floor: number; hasElevator: boolean; hardAccess: boolean }
> = {
  facile: { floor: 0, hasElevator: true, hardAccess: false },
  moyen: { floor: 2, hasElevator: false, hardAccess: false },
  difficile: { floor: 3, hasElevator: false, hardAccess: true },
};

export const ANNEX_OPTIONS: { key: AnnexKey; label: string }[] = [
  { key: "garage", label: "Un garage" },
  { key: "cave", label: "Une cave" },
  { key: "sous-sol", label: "Un sous-sol" },
  { key: "dependance", label: "Une dépendance" },
];

export const CLUTTER_OPTIONS: { key: ClutterKey; label: string }[] = [
  { key: "normal", label: "Encombrement normal" },
  { key: "encombre", label: "Plutôt encombré" },
  { key: "compulsif", label: "Accumulation compulsive" },
];

export const SANITATION_OPTIONS: { key: SanitationKey; label: string; hint: string }[] = [
  { key: "normal", label: "Normal", hint: "Compris : balayage des sols" },
  { key: "poussiereux", label: "Poussiéreux", hint: "Compris : balayage des sols" },
  { key: "insalubre", label: "Insalubre", hint: "Compris : lessivage des sols, nettoyage" },
  {
    key: "diogene",
    label: "Syndrome de Diogène",
    hint: "Compris : désinfection, lessivage des sols, nettoyage",
  },
];

export const MANUAL_ACCESS_OPTIONS: {
  key: ManualAccessKey;
  label: string;
  hint: string;
  floor: number;
  hasElevator: boolean;
}[] = [
  { key: "facile", label: "Facile", hint: "Rez-de-chaussée", floor: 0, hasElevator: true },
  { key: "moyen", label: "Moyen", hint: "Étage avec ascenseur", floor: 2, hasElevator: true },
  {
    key: "complique",
    label: "Compliqué",
    hint: "Étage sans ascenseur",
    floor: 2,
    hasElevator: false,
  },
  {
    key: "tres_complique",
    label: "Très compliqué",
    hint: "Étage avec accès étroit",
    floor: 3,
    hasElevator: false,
  },
];

export type Draft = {
  mode: Mode;
  step?: number;
  photos: string[];
  propertyType: PropertyType;
  surface: string;
  accessLevel: AccessLevel;
  annexes: AnnexKey[];
  annexSurface: string;
  clutter: ClutterKey;
  sanitation: SanitationKey;
  manualAccess: ManualAccessKey;
  notes: string;
  postalCode: string;
  city: string;
  address: string;
  phone: string;
  fullName: string;
  desiredDate: string;
  result: EstimationResult | null;
};

/* ---------- Sauvegarde dans le navigateur ---------- */

const STORAGE_KEY = "clearo-quote-draft";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Stored = { draft: Draft; savedAt: number; pending: boolean };

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (!stored?.draft || Date.now() - stored.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return stored;
  } catch {
    return null;
  }
}

/**
 * Enregistre le brouillon. « pending » signale une demande prête à partir dès que le compte
 * est confirmé. Si les photos sont trop lourdes pour le navigateur, on garde le reste.
 */
export function saveDraft(draft: Draft, pending: boolean): { photosKept: boolean } {
  const write = (value: Draft) =>
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ draft: value, savedAt: Date.now(), pending } satisfies Stored),
    );
  try {
    write(draft);
    return { photosKept: true };
  } catch {
    try {
      write({ ...draft, photos: [] });
    } catch {
      /* stockage indisponible : le brouillon reste en mémoire */
    }
    return { photosKept: draft.photos.length === 0 };
  }
}

export function loadDraft(): { draft: Draft; pending: boolean } | null {
  const stored = read();
  return stored ? { draft: stored.draft, pending: stored.pending } : null;
}

export function hasPendingDraft(): boolean {
  return Boolean(read()?.pending);
}

export function clearDraft() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem("clearo-draft");
  } catch {
    /* rien à nettoyer */
  }
}

/**
 * Récupère la demande en attente en une seule fois : si deux onglets s'ouvrent après la
 * confirmation de l'e-mail, un seul des deux l'envoie.
 */
export async function takePendingDraft(): Promise<Draft | null> {
  const take = () => {
    const stored = read();
    if (!stored?.pending) return null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored, pending: false }));
    return stored.draft;
  };
  if (typeof navigator !== "undefined" && "locks" in navigator) {
    return navigator.locks.request("clearo-pending-quote", async () => take());
  }
  return take();
}

/* ---------- Publication ---------- */

export function manualEstimateFor(
  draft: Pick<
    Draft,
    "surface" | "annexes" | "annexSurface" | "clutter" | "sanitation" | "manualAccess"
  >,
) {
  const surface = Number.parseInt(draft.surface, 10);
  if (!Number.isFinite(surface) || surface <= 0) return null;
  const annex = Number.parseInt(draft.annexSurface, 10);
  return estimateManualPrice({
    surfaceM2: surface,
    annexSurfaceM2: draft.annexes.length && Number.isFinite(annex) ? annex : 0,
    clutter: draft.clutter,
    sanitation: draft.sanitation,
    access: draft.manualAccess,
  });
}

/**
 * Crée la demande, puis la publie une fois contacts et photos enregistrés (les pros ne sont
 * prévenus qu'à la publication).
 */
export async function publishQuoteDraft(
  draft: Draft,
  user: { id: string; email?: string | null | undefined },
) {
  const isPhoto = draft.mode === "photo";
  const surfaceValue = Number.parseInt(draft.surface, 10);
  const manualAccessOption =
    MANUAL_ACCESS_OPTIONS.find((o) => o.key === draft.manualAccess) ?? MANUAL_ACCESS_OPTIONS[0];
  if (!manualAccessOption) throw new Error("Accès non renseigné");
  const manualEstimate = manualEstimateFor(draft);
  const annexSurfaceValue = Number.parseInt(draft.annexSurface, 10);
  const manualSummary = [
    `Encombrement : ${CLUTTER_OPTIONS.find((o) => o.key === draft.clutter)?.label}`,
    `Salubrité : ${SANITATION_OPTIONS.find((o) => o.key === draft.sanitation)?.label}`,
    `Accès : ${manualAccessOption.label} (${manualAccessOption.hint})`,
    draft.annexes.length
      ? `Annexes : ${draft.annexes
          .map((key) => ANNEX_OPTIONS.find((o) => o.key === key)?.label)
          .join(", ")}${
          Number.isFinite(annexSurfaceValue) && annexSurfaceValue > 0
            ? ` — ${annexSurfaceValue} m²`
            : ""
        }`
      : null,
    manualEstimate
      ? `Estimation Débarras France : ${manualEstimate.volumeM3} m³ · ${euro(
          manualEstimate.priceMin,
        )} – ${euro(manualEstimate.priceMax)}`
      : null,
    draft.notes.trim() ? `Précisions : ${draft.notes.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const { data: quote, error } = await supabase
    .from("quotes")
    .insert({
      client_id: user.id,
      property_type: PROPERTY_LABELS[draft.propertyType],
      surface_m2:
        !isPhoto && Number.isFinite(surfaceValue) && surfaceValue > 0 ? surfaceValue : null,
      floor: isPhoto ? ACCESS_PRICING[draft.accessLevel].floor : manualAccessOption.floor,
      has_elevator: isPhoto
        ? ACCESS_PRICING[draft.accessLevel].hasElevator
        : manualAccessOption.hasElevator,
      postal_code: draft.postalCode.trim(),
      city: draft.city.trim() || null,
      desired_date: draft.desiredDate || null,
      notes: isPhoto
        ? `Accès : ${ACCESS_OPTIONS.find((o) => o.key === draft.accessLevel)?.label ?? draft.accessLevel}`
        : manualSummary,
      volume_m3: isPhoto
        ? (draft.result?.analysis.volumeM3 ?? null)
        : (manualEstimate?.volumeM3 ?? null),
      price_min: isPhoto
        ? (draft.result?.price.priceMin ?? null)
        : (manualEstimate?.priceMin ?? null),
      price_max: isPhoto
        ? (draft.result?.price.priceMax ?? null)
        : (manualEstimate?.priceMax ?? null),
      ai_analysis: draft.result ? JSON.parse(JSON.stringify(draft.result)) : null,
      status: "draft",
    })
    .select("id")
    .single();
  if (error || !quote) throw error ?? new Error("Création impossible");

  const contactResult = await supabase.from("quote_contacts").insert({
    quote_id: quote.id,
    full_name: draft.fullName || null,
    phone: draft.phone || null,
    email: user.email ?? null,
    address: draft.address || null,
  });
  if (contactResult.error) throw contactResult.error;

  for (const [index, dataUrl] of draft.photos.entries()) {
    const path = `${user.id}/${quote.id}/${index}.jpg`;
    const { error: uploadError } = await supabase.storage
      .from("quote-photos")
      .upload(path, dataUrlToBlob(dataUrl), { contentType: "image/jpeg", upsert: true });
    if (uploadError) throw uploadError;
    const photoResult = await supabase
      .from("quote_photos")
      .insert({ quote_id: quote.id, storage_path: path });
    if (photoResult.error) throw photoResult.error;
  }

  const publication = await supabase
    .from("quotes")
    .update({ status: "published" })
    .eq("id", quote.id);
  if (publication.error) throw publication.error;
  return quote.id;
}

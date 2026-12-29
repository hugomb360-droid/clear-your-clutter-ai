import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Lock,
  Mail,
  PencilLine,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { btnOutline, btnPrimary } from "@/components/site/page-kit";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { estimateClearance } from "@/lib/estimate.functions";
import { fileToDataUrl } from "@/lib/image";
import {
  ACCESS_OPTIONS,
  ACCESS_PRICING,
  ANNEX_OPTIONS,
  CLUTTER_OPTIONS,
  MANUAL_ACCESS_OPTIONS,
  SANITATION_OPTIONS,
  clearDraft,
  loadDraft,
  manualEstimateFor,
  publishQuoteDraft,
  saveDraft,
  takePendingDraft,
  type AccessLevel,
  type AnnexKey,
  type ClutterKey,
  type Draft,
  type ManualAccessKey,
  type Mode,
  type SanitationKey,
} from "@/lib/quote-draft";
import { PROPERTY_LABELS, euro, type EstimationResult, type PropertyType } from "@/lib/pricing";

const searchSchema = z.object({
  /** Ouvre directement un parcours : "photo" (devis IA) ou "manuel" (devis classique). */
  type: z.enum(["photo", "manuel"]).optional(),
});

import { trackMetaLead } from "@/lib/meta-pixel";
import { reportMetaLead } from "@/lib/meta-lead.functions";

export const Route = createFileRoute("/estimation")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Estimation de débarras en photo — Débarras France" },
      {
        name: "description",
        content:
          "Déposez vos photos, notre IA estime le volume et le prix de votre débarras en quelques secondes. Devis gratuit et sans engagement.",
      },
      { property: "og:title", content: "Estimez votre débarras en 2 minutes" },
      {
        property: "og:description",
        content: "Photos, volume estimé, prix immédiat et mise en relation avec un pro local.",
      },
      { property: "og:url", content: "https://debarrasfrance.fr/estimation" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://debarrasfrance.fr/estimation" }],
  }),
  component: EstimationRoute,
});

const STEPS = ["Photos", "Logement", "Prix", "Envoi"] as const;
const MAX_PHOTOS = 8;

const inputClass = "h-12 rounded-xl text-base";
const labelClass = "text-[15px] font-bold text-brand-ink";

/* ---------- Briques de présentation ---------- */

function Stepper({ step, onGo }: { step: number; onGo: (index: number) => void }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Étapes de la demande">
      {STEPS.map((label, index) => {
        const done = index < step;
        const current = index === step;
        return (
          <li
            key={label}
            className={`flex items-center gap-2 ${index < STEPS.length - 1 ? "flex-1" : ""}`}
          >
            <button
              type="button"
              disabled={!done}
              onClick={() => onGo(index)}
              aria-current={current ? "step" : undefined}
              className="flex items-center gap-2 disabled:cursor-default"
            >
              <span
                className={`flex size-8 items-center justify-center rounded-full text-sm font-extrabold ${
                  done
                    ? "bg-primary text-primary-foreground"
                    : current
                      ? "bg-brand-ink text-white"
                      : "border border-border bg-white text-muted-foreground"
                }`}
              >
                {done ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : index + 1}
              </span>
              <span
                className={`hidden text-sm font-bold sm:inline ${
                  current ? "text-brand-ink" : "text-muted-foreground"
                }`}
              >
                {label}
              </span>
            </button>
            {index < STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={`h-0.5 flex-1 rounded-full ${done ? "bg-primary" : "bg-border"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Choice({
  selected,
  label,
  hint,
  onSelect,
  multi = false,
}: {
  selected: boolean;
  label: string;
  hint?: string | undefined;
  onSelect: () => void;
  multi?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright ${
        selected ? "border-primary bg-brand-soft" : "border-border bg-white hover:border-primary/50"
      }`}
    >
      <span
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center border-2 ${
          multi ? "rounded-md" : "rounded-full"
        } ${selected ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
      >
        {selected && <Check className="size-3" strokeWidth={4} aria-hidden="true" />}
      </span>
      <span>
        <span className="block text-[15px] font-bold text-brand-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

function Pill({
  selected,
  children,
  onSelect,
}: {
  selected: boolean;
  children: ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`min-h-11 rounded-full border-2 px-5 text-[15px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright ${
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-white text-brand-ink hover:border-primary/50"
      }`}
    >
      {children}
    </button>
  );
}

function Question({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <p className={labelClass}>{title}</p>
      {hint && <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

/* ---------- Page ---------- */

function EstimationPage() {
  const navigate = useNavigate();
  const { type: requestedMode } = Route.useSearch();
  const { user } = useAuth();
  const estimate = useServerFn(estimateClearance);
  const reportLead = useServerFn(reportMetaLead);
  const fileInput = useRef<HTMLInputElement>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<Mode | null>(requestedMode ?? null);
  const [step, setStep] = useState(0);
  const [photos, setPhotos] = useState<string[]>([]);
  const [propertyType, setPropertyType] = useState<PropertyType>("appartement");
  const [surface, setSurface] = useState("");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("facile");
  const [annexes, setAnnexes] = useState<AnnexKey[]>([]);
  const [annexSurface, setAnnexSurface] = useState("");
  const [clutter, setClutter] = useState<ClutterKey>("normal");
  const [sanitation, setSanitation] = useState<SanitationKey>("normal");
  const [manualAccess, setManualAccess] = useState<ManualAccessKey>("facile");
  const [notes, setNotes] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [desiredDate, setDesiredDate] = useState("");
  const [result, setResult] = useState<EstimationResult | null>(null);
  const [resultSignature, setResultSignature] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Compte, créé au moment d'envoyer la demande
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [awaitingEmail, setAwaitingEmail] = useState<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const resumedFor = useRef<string | null>(null);

  const isPhoto = mode === "photo";

  const signature = useMemo(
    () => [propertyType, accessLevel, ...photos.map((p) => p.length)].join("|"),
    [propertyType, accessLevel, photos],
  );

  const currentDraft = (): Draft => ({
    mode: mode ?? "photo",
    step,
    photos,
    propertyType,
    surface,
    accessLevel,
    annexes,
    annexSurface,
    clutter,
    sanitation,
    manualAccess,
    notes,
    postalCode,
    city,
    address,
    phone,
    fullName,
    desiredDate,
    result,
  });

  const applyDraft = (draft: Draft) => {
    setMode(draft.mode);
    setStep(draft.step ?? 0);
    setPhotos(draft.photos ?? []);
    setPropertyType(draft.propertyType ?? "appartement");
    setSurface(draft.surface ?? "");
    setAccessLevel(draft.accessLevel ?? "facile");
    setAnnexes(draft.annexes ?? []);
    setAnnexSurface(draft.annexSurface ?? "");
    setClutter(draft.clutter ?? "normal");
    setSanitation(draft.sanitation ?? "normal");
    setManualAccess(draft.manualAccess ?? "facile");
    setNotes(draft.notes ?? "");
    setPostalCode(draft.postalCode ?? "");
    setCity(draft.city ?? "");
    setAddress(draft.address ?? "");
    setPhone(draft.phone ?? "");
    setFullName(draft.fullName ?? "");
    setDesiredDate(draft.desiredDate ?? "");
    setResult(draft.result ?? null);
    if (draft.result) {
      setResultSignature(
        [draft.propertyType, draft.accessLevel, ...(draft.photos ?? []).map((p) => p.length)].join(
          "|",
        ),
      );
    }
  };

  // Reprise d'un brouillon (retour après confirmation de l'e-mail, rechargement de la page…)
  useEffect(() => {
    const stored = loadDraft();
    if (stored && !stored.pending) {
      applyDraft(stored.draft);
      if (requestedMode && requestedMode !== stored.draft.mode) setMode(requestedMode);
    } else if (stored?.pending) {
      applyDraft(stored.draft);
    }
    // Restauration au premier affichage uniquement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sauvegarde automatique du brouillon (sans toucher à une demande déjà en attente d'envoi).
  useEffect(() => {
    if (!mode || awaitingEmail || resuming) return;
    const timer = window.setTimeout(() => {
      const stored = loadDraft();
      if (stored?.pending) return;
      saveDraft(currentDraft(), false);
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    step,
    photos,
    propertyType,
    surface,
    accessLevel,
    annexes,
    annexSurface,
    clutter,
    sanitation,
    manualAccess,
    notes,
    postalCode,
    city,
    address,
    phone,
    fullName,
    desiredDate,
    result,
    awaitingEmail,
    resuming,
  ]);

  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [step, awaitingEmail]);

  const surfaceNumber = Number.parseInt(surface, 10);
  const manualEstimate = useMemo(
    () => manualEstimateFor({ surface, annexes, annexSurface, clutter, sanitation, manualAccess }),
    [surface, annexes, annexSurface, clutter, sanitation, manualAccess],
  );

  const chooseMode = (next: Mode) => {
    setMode(next);
    setStep(0);
    setResult(null);
    setResultSignature("");
  };

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    const remaining = MAX_PHOTOS - photos.length;
    const selected = Array.from(files)
      .filter((file) => file.type.startsWith("image/"))
      .slice(0, Math.max(0, remaining));
    if (!selected.length) {
      toast.error("Ajoutez des photos (JPG, PNG…)");
      return;
    }
    try {
      const urls = await Promise.all(selected.map((file) => fileToDataUrl(file)));
      setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS));
    } catch {
      toast.error("Une photo n'a pas pu être lue");
    }
  };

  const runEstimate = async (): Promise<boolean> => {
    setAnalyzing(true);
    try {
      const estimation = await estimate({
        data: {
          images: photos,
          propertyType: PROPERTY_LABELS[propertyType],
          floor: ACCESS_PRICING[accessLevel].floor,
          hasElevator: ACCESS_PRICING[accessLevel].hasElevator,
          hardAccess: ACCESS_PRICING[accessLevel].hardAccess,
        },
      });
      setResult(estimation);
      setResultSignature(signature);
      void trackMetaLead().then((lead) => {
        if (lead) void reportLead({ data: lead });
      });
      return true;
    } catch (error) {
      toast.error("Estimation impossible", {
        description: error instanceof Error ? error.message : "Réessayez dans un instant.",
      });
      return false;
    } finally {
      setAnalyzing(false);
    }
  };

  const next = async () => {
    if (step === 0) {
      if (photos.length === 0) {
        toast.error("Ajoutez au moins une photo", {
          description: isPhoto
            ? "L'estimation IA se base sur vos photos."
            : "Les photos permettent aux pros de chiffrer précisément.",
        });
        return;
      }
      setStep(1);
      return;
    }
    if (step === 1) {
      if (!isPhoto && !(Number.isFinite(surfaceNumber) && surfaceNumber > 0)) {
        toast.error("Indiquez la surface du logement en m²");
        return;
      }
      if (isPhoto && (!result || resultSignature !== signature)) {
        const ok = await runEstimate();
        if (!ok) return;
      }
      setStep(2);
      return;
    }
    if (step === 2) setStep(3);
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const finish = (quoteSent: boolean) => {
    clearDraft();
    if (quoteSent) toast.success("Demande envoyée aux pros de votre secteur !");
    void navigate({ to: "/compte" });
  };

  const sendDraft = async (draft: Draft, account: { id: string; email?: string | undefined }) => {
    await publishQuoteDraft(draft, account);
    finish(true);
  };

  // Une demande en attente part toute seule dès que le compte est confirmé (même onglet ou autre onglet).
  useEffect(() => {
    const userId = user?.id;
    if (!userId || resumedFor.current === userId) return;
    const stored = loadDraft();
    if (!stored?.pending) return;
    resumedFor.current = userId;
    void (async () => {
      setResuming(true);
      const draft = await takePendingDraft();
      if (!draft) {
        // un autre onglet s'en occupe déjà
        finish(false);
        return;
      }
      if (draft.photos.length === 0) {
        applyDraft(draft);
        setStep(0);
        setResuming(false);
        toast.info("Votre compte est prêt", {
          description: "Ajoutez de nouveau vos photos pour envoyer la demande.",
        });
        return;
      }
      try {
        await sendDraft(draft, { id: userId, email: user?.email });
      } catch (error) {
        applyDraft(draft);
        setStep(3);
        setResuming(false);
        toast.error("Envoi impossible", {
          description: error instanceof Error ? error.message : "Réessayez dans un instant.",
        });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const submit = async () => {
    if (!postalCode.trim()) {
      toast.error("Indiquez votre code postal");
      return;
    }
    if (!termsAccepted) {
      toast.error("Acceptez les conditions pour envoyer la demande");
      return;
    }
    if (!user) {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
        toast.error("Indiquez une adresse e-mail valide");
        return;
      }
      if (password.length < 6) {
        toast.error("Choisissez un mot de passe", { description: "6 caractères minimum." });
        return;
      }
    }

    setSubmitting(true);
    try {
      let account: { id: string; email?: string | undefined } | null = user
        ? { id: user.id, email: user.email }
        : null;

      if (!account) {
        const cleanEmail = email.trim();
        if (authMode === "signin") {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });
          if (error || !data.user) {
            toast.error("Connexion impossible", {
              description: error?.message ?? "Vérifiez votre e-mail et votre mot de passe.",
            });
            return;
          }
          account = { id: data.user.id, email: data.user.email };
        } else {
          const { data, error } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/estimation`,
              data: { full_name: fullName, role: "client" },
            },
          });
          if (error) {
            toast.error("Création du compte impossible", { description: error.message });
            return;
          }
          if (data.user && data.user.identities?.length === 0) {
            // Un compte existe déjà avec cet e-mail : on tente de s'y connecter avec le mot de passe saisi.
            const signedIn = await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password,
            });
            if (signedIn.error || !signedIn.data.user) {
              setAuthMode("signin");
              toast.error("Un compte existe déjà avec cet e-mail", {
                description:
                  "Saisissez votre mot de passe pour vous connecter et envoyer la demande.",
              });
              return;
            }
            account = { id: signedIn.data.user.id, email: signedIn.data.user.email };
          } else if (data.session && data.user) {
            account = { id: data.user.id, email: data.user.email };
          } else {
            // E-mail à confirmer : la demande est gardée et part dès la confirmation.
            const { photosKept } = saveDraft(currentDraft(), true);
            if (!photosKept) {
              toast.info("Vos photos seront à ajouter de nouveau après la confirmation.");
            }
            setAwaitingEmail(cleanEmail);
            return;
          }
        }
      }

      await sendDraft(currentDraft(), account);
    } catch (error) {
      toast.error("Envoi impossible", {
        description: error instanceof Error ? error.message : "Réessayez dans un instant.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const signInWithGoogle = async () => {
    if (!postalCode.trim() || !termsAccepted) {
      toast.error("Indiquez votre code postal et acceptez les conditions d'abord");
      return;
    }
    saveDraft(currentDraft(), true);
    const outcome = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (outcome.error) {
      toast.error("Connexion Google impossible");
      return;
    }
  };

  const resend = async () => {
    if (!awaitingEmail) return;
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: awaitingEmail,
      options: { emailRedirectTo: `${window.location.origin}/estimation` },
    });
    if (error) toast.error("Renvoi impossible", { description: error.message });
    else toast.success("E-mail renvoyé");
  };

  if (!mode) return <ModeChoice onChoose={chooseMode} />;

  const titles: Record<number, { title: string; text: string }> = {
    0: {
      title: "Vos photos",
      text: isPhoto
        ? "Notre IA calcule le volume à partir de vos photos. Jusqu'à 8 photos."
        : "Elles aident les pros à chiffrer précisément. Jusqu'à 8 photos.",
    },
    1: {
      title: "Votre logement",
      text: isPhoto
        ? "Deux infos qui ajustent le prix."
        : "Quelques questions pour que les pros chiffrent au plus juste.",
    },
    2: {
      title: isPhoto ? "Votre estimation" : "Votre prix indicatif",
      text: isPhoto
        ? "Calculée à partir de vos photos."
        : "Calculé à partir de vos réponses, avant même la réponse des pros.",
    },
    3: {
      title: "Envoyer ma demande",
      text: "Dernière étape : où intervenir, et où recevoir les propositions.",
    },
  };
  const heading = titles[step] ?? titles[0]!;

  return (
    <div className="bg-[#F2FAF4] pb-20 pt-6 sm:pt-10">
      <div className="mx-auto w-full max-w-[760px] px-4 sm:px-6">
        <div ref={topRef} className="scroll-mt-24" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Accueil
          </Link>
          <button
            type="button"
            onClick={() => chooseMode(isPhoto ? "manuel" : "photo")}
            className="text-sm font-semibold text-primary hover:underline"
          >
            {isPhoto ? "Passer au devis classique" : "Passer au devis rapide par IA"}
          </button>
        </div>

        {awaitingEmail ? (
          <AwaitingEmail
            email={awaitingEmail}
            onResend={resend}
            onChange={() => setAwaitingEmail(null)}
          />
        ) : resuming ? (
          <div className="mt-6 rounded-[28px] bg-white p-10 text-center shadow-[0_22px_50px_-30px_rgba(12,61,34,0.4)]">
            <Loader2 className="mx-auto size-8 animate-spin text-primary" aria-hidden="true" />
            <h1 className="mt-4 text-2xl font-black text-brand-ink">Envoi de votre demande…</h1>
            <p className="mt-2 text-muted-foreground">
              Votre compte est confirmé, votre demande part aux pros de votre secteur.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-6">
              <Stepper step={step} onGo={setStep} />
            </div>

            <section className="mt-6 rounded-[28px] bg-white p-5 shadow-[0_22px_50px_-30px_rgba(12,61,34,0.4)] sm:p-9">
              <p className="text-sm font-bold text-primary">
                {isPhoto ? "Devis rapide par IA" : "Devis classique"} · étape {step + 1} sur{" "}
                {STEPS.length}
              </p>
              <h1 className="mt-1.5 text-[28px] font-black leading-[1.08] tracking-[-0.02em] text-brand-ink sm:text-[34px]">
                {heading.title}
              </h1>
              <p className="mt-2 text-[16px] leading-relaxed text-muted-foreground">
                {heading.text}
              </p>

              <div className="mt-7">
                {step === 0 && (
                  <PhotoStep
                    photos={photos}
                    dragging={dragging}
                    setDragging={setDragging}
                    onFiles={handleFiles}
                    onRemove={(index) => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                    inputRef={fileInput}
                  />
                )}

                {step === 1 && (
                  <div className="space-y-8">
                    <Question title="Type de bien">
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(PROPERTY_LABELS) as PropertyType[]).map((key) => (
                          <Pill
                            key={key}
                            selected={propertyType === key}
                            onSelect={() => setPropertyType(key)}
                          >
                            {PROPERTY_LABELS[key]}
                          </Pill>
                        ))}
                      </div>
                    </Question>

                    {isPhoto ? (
                      <Question title="Difficulté d'accès" hint="Étages, ascenseur, stationnement.">
                        <div className="grid gap-3 sm:grid-cols-3">
                          {ACCESS_OPTIONS.map((option) => (
                            <Choice
                              key={option.key}
                              selected={accessLevel === option.key}
                              label={option.label}
                              hint={option.hint}
                              onSelect={() => setAccessLevel(option.key)}
                            />
                          ))}
                        </div>
                      </Question>
                    ) : (
                      <>
                        <Question title="Surface du logement (m²) *">
                          <Input
                            id="surface"
                            inputMode="numeric"
                            placeholder="Ex : 65"
                            className={`${inputClass} max-w-[200px]`}
                            value={surface}
                            onChange={(e) => setSurface(e.target.value.replace(/[^\d]/g, ""))}
                          />
                        </Question>

                        <Question title="Y a-t-il aussi…" hint="Plusieurs choix possibles.">
                          <div className="grid gap-3 sm:grid-cols-2">
                            {ANNEX_OPTIONS.map((option) => {
                              const checked = annexes.includes(option.key);
                              return (
                                <Choice
                                  key={option.key}
                                  multi
                                  selected={checked}
                                  label={option.label}
                                  onSelect={() =>
                                    setAnnexes((prev) =>
                                      checked
                                        ? prev.filter((k) => k !== option.key)
                                        : [...prev, option.key],
                                    )
                                  }
                                />
                              );
                            })}
                          </div>
                          {annexes.length > 0 && (
                            <div className="mt-4">
                              <Label htmlFor="annex-surface" className="text-sm font-semibold">
                                Surface totale de ces espaces (m²)
                              </Label>
                              <Input
                                id="annex-surface"
                                inputMode="numeric"
                                placeholder="0"
                                className={`${inputClass} mt-2 max-w-[200px]`}
                                value={annexSurface}
                                onChange={(e) =>
                                  setAnnexSurface(e.target.value.replace(/[^\d]/g, ""))
                                }
                              />
                            </div>
                          )}
                        </Question>

                        <Question title="Taux d'encombrement">
                          <div className="grid gap-3 sm:grid-cols-3">
                            {CLUTTER_OPTIONS.map((option) => (
                              <Choice
                                key={option.key}
                                selected={clutter === option.key}
                                label={option.label}
                                onSelect={() => setClutter(option.key)}
                              />
                            ))}
                          </div>
                        </Question>

                        <Question title="État de salubrité">
                          <div className="grid gap-3 sm:grid-cols-2">
                            {SANITATION_OPTIONS.map((option) => (
                              <Choice
                                key={option.key}
                                selected={sanitation === option.key}
                                label={option.label}
                                hint={option.hint}
                                onSelect={() => setSanitation(option.key)}
                              />
                            ))}
                          </div>
                        </Question>

                        <Question title="Accessibilité de l'habitation">
                          <div className="grid gap-3 sm:grid-cols-2">
                            {MANUAL_ACCESS_OPTIONS.map((option) => (
                              <Choice
                                key={option.key}
                                selected={manualAccess === option.key}
                                label={option.label}
                                hint={option.hint}
                                onSelect={() => setManualAccess(option.key)}
                              />
                            ))}
                          </div>
                        </Question>

                        <Question title="Précisions (facultatif)">
                          <Textarea
                            id="notes"
                            rows={4}
                            className="rounded-xl text-base"
                            placeholder="Ex : cave pleine de cartons, un canapé et un vieux frigo, accès par une cour."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                          />
                        </Question>
                      </>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <PriceStep
                    isPhoto={isPhoto}
                    result={result}
                    manualEstimate={manualEstimate}
                    photoCount={photos.length}
                  />
                )}

                {step === 3 && (
                  <div className="space-y-9">
                    <fieldset>
                      <legend className="text-[19px] font-extrabold text-brand-ink">
                        Où et quand ?
                      </legend>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor="postal" className={labelClass}>
                            Code postal *
                          </Label>
                          <Input
                            id="postal"
                            inputMode="numeric"
                            autoComplete="postal-code"
                            placeholder="16000"
                            className={inputClass}
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="city" className={labelClass}>
                            Ville
                          </Label>
                          <Input
                            id="city"
                            autoComplete="address-level2"
                            className={inputClass}
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                          />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                          <Label htmlFor="address" className={labelClass}>
                            Adresse{" "}
                            <span className="font-normal text-muted-foreground">
                              (visible seulement du pro que vous retenez)
                            </span>
                          </Label>
                          <Input
                            id="address"
                            autoComplete="street-address"
                            className={inputClass}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                          />
                        </div>
                        <div className="grid gap-2 sm:col-span-2">
                          <Label htmlFor="date" className={labelClass}>
                            Date souhaitée{" "}
                            <span className="font-normal text-muted-foreground">(facultatif)</span>
                          </Label>
                          <Input
                            id="date"
                            type="date"
                            className={`${inputClass} sm:max-w-[240px]`}
                            value={desiredDate}
                            onChange={(e) => setDesiredDate(e.target.value)}
                          />
                        </div>
                      </div>
                    </fieldset>

                    <fieldset>
                      <legend className="text-[19px] font-extrabold text-brand-ink">
                        Vos coordonnées
                      </legend>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Transmises uniquement au pro dont vous acceptez la proposition.
                      </p>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor="fullname" className={labelClass}>
                            Nom
                          </Label>
                          <Input
                            id="fullname"
                            autoComplete="name"
                            className={inputClass}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                          />
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor="phone" className={labelClass}>
                            Téléphone
                          </Label>
                          <Input
                            id="phone"
                            type="tel"
                            autoComplete="tel"
                            className={inputClass}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                        </div>
                      </div>
                    </fieldset>

                    {user ? (
                      <div className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4 text-[15px] text-brand-ink">
                        <Mail className="size-5 shrink-0 text-primary" aria-hidden="true" />
                        <span>
                          Les propositions arriveront dans votre espace client ({user.email}).
                        </span>
                      </div>
                    ) : (
                      <div className="rounded-2xl border-2 border-brand-ink/10 bg-[#F7FCF8] p-5">
                        <h2 className="text-[19px] font-extrabold text-brand-ink">
                          {authMode === "signup"
                            ? "Où recevoir les propositions ?"
                            : "Connectez-vous pour envoyer"}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          {authMode === "signup"
                            ? "Votre compte se crée en même temps que l'envoi : rien d'autre à remplir, vous suivez vos propositions depuis votre espace."
                            : "Utilisez le compte que vous avez déjà : la demande sera rattachée à votre espace."}
                        </p>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <div className="grid gap-2">
                            <Label htmlFor="account-email" className={labelClass}>
                              E-mail *
                            </Label>
                            <Input
                              id="account-email"
                              type="email"
                              autoComplete="email"
                              className={inputClass}
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                            />
                          </div>
                          <div className="grid gap-2">
                            <Label htmlFor="account-password" className={labelClass}>
                              Mot de passe *
                            </Label>
                            <Input
                              id="account-password"
                              type="password"
                              autoComplete={
                                authMode === "signup" ? "new-password" : "current-password"
                              }
                              placeholder="6 caractères minimum"
                              className={inputClass}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                          <button
                            type="button"
                            onClick={() => setAuthMode(authMode === "signup" ? "signin" : "signup")}
                            className="font-bold text-primary hover:underline"
                          >
                            {authMode === "signup"
                              ? "J'ai déjà un compte"
                              : "Créer un compte à la place"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            className="font-bold text-primary hover:underline"
                          >
                            Continuer avec Google
                          </button>
                        </div>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-border p-4 text-[15px] leading-snug">
                      <input
                        id="terms"
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 size-5 shrink-0 accent-primary"
                      />
                      <span>
                        J'accepte les{" "}
                        <Link
                          to="/conditions-generales"
                          className="font-bold text-primary underline"
                        >
                          conditions générales
                        </Link>{" "}
                        et la{" "}
                        <Link to="/confidentialite" className="font-bold text-primary underline">
                          politique de confidentialité
                        </Link>
                        , et je confirme avoir le droit de faire débarrasser ce lieu.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 -mx-5 mt-9 flex items-center justify-between gap-3 border-t border-border bg-white/95 px-5 py-4 backdrop-blur sm:-mx-9 sm:rounded-b-[28px] sm:px-9">
                {step > 0 ? (
                  <button type="button" onClick={back} className={`${btnOutline} px-5`}>
                    <ArrowLeft className="size-4" aria-hidden="true" /> Retour
                  </button>
                ) : (
                  <span />
                )}
                {step < 3 ? (
                  <button
                    type="button"
                    onClick={() => void next()}
                    disabled={analyzing}
                    className={`${btnPrimary} whitespace-nowrap px-6 sm:px-7`}
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Analyse de
                        vos photos…
                      </>
                    ) : step === 1 ? (
                      <>
                        {isPhoto ? "Voir mon prix" : "Calculer mon prix"}{" "}
                        <Sparkles className="size-4" aria-hidden="true" />
                      </>
                    ) : step === 2 ? (
                      <>
                        Continuer <ArrowRight className="size-4" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        Continuer <ArrowRight className="size-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void submit()}
                    disabled={submitting}
                    className={`${btnPrimary} whitespace-nowrap px-6 sm:px-7`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Envoi…
                      </>
                    ) : (
                      <>
                        {user ? "Envoyer aux pros" : "Envoyer ma demande"}{" "}
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </section>

            <p className="mt-5 flex items-center justify-center gap-2 text-center text-[13px] text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" />
              Gratuit et sans engagement. Votre adresse n'est visible que du pro que vous retenez.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function PhotoStep({
  photos,
  dragging,
  setDragging,
  onFiles,
  onRemove,
  inputRef,
}: {
  photos: string[];
  dragging: boolean;
  setDragging: (value: boolean) => void;
  onFiles: (files: FileList | File[] | null) => Promise<void>;
  onRemove: (index: number) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          void onFiles(event.target.files);
          event.target.value = "";
        }}
      />
      {photos.length < MAX_PHOTOS && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void onFiles(event.dataTransfer.files);
          }}
          className={`flex w-full flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright ${
            dragging
              ? "border-primary bg-brand-soft"
              : "border-primary/40 bg-[#F7FCF8] hover:border-primary hover:bg-brand-soft"
          }`}
        >
          <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <ImagePlus className="size-7" aria-hidden="true" />
          </span>
          <span className="text-[19px] font-extrabold text-brand-ink">
            {photos.length ? "Ajouter d'autres photos" : "Ajouter mes photos"}
          </span>
          <span className="text-[15px] text-muted-foreground">
            Touchez pour choisir, ou glissez-les ici · {photos.length}/{MAX_PHOTOS}
          </span>
        </button>
      )}

      {photos.length > 0 && (
        <ul className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {photos.map((photo, index) => (
            <li key={`${photo.slice(-30)}-${index}`} className="relative">
              <img
                src={photo}
                alt={`Photo du débarras ${index + 1}`}
                className="aspect-square w-full rounded-2xl object-cover"
              />
              <button
                type="button"
                aria-label={`Supprimer la photo ${index + 1}`}
                onClick={() => onRemove(index)}
                className="absolute right-1.5 top-1.5 flex size-9 items-center justify-center rounded-full bg-white/95 text-destructive shadow focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-6 grid gap-2.5 text-[15px] text-[#34433A] sm:grid-cols-3">
        {[
          "Cadrez large : toute la pièce",
          "Une photo par pièce à vider",
          "N'oubliez pas cave, garage, grenier",
        ].map((tip) => (
          <li key={tip} className="flex items-start gap-2.5">
            <Check
              className="mt-0.5 size-[18px] shrink-0 text-primary"
              strokeWidth={3}
              aria-hidden="true"
            />
            {tip}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PriceStep({
  isPhoto,
  result,
  manualEstimate,
  photoCount,
}: {
  isPhoto: boolean;
  result: EstimationResult | null;
  manualEstimate: ReturnType<typeof manualEstimateFor>;
  photoCount: number;
}) {
  const data = isPhoto
    ? result
      ? {
          min: result.price.priceMin,
          max: result.price.priceMax,
          volume: result.analysis.volumeM3,
          base: result.price.base,
          surcharges: result.price.surcharges,
          summary: result.analysis.summary,
          categories: result.analysis.categories,
        }
      : null
    : manualEstimate
      ? {
          min: manualEstimate.priceMin,
          max: manualEstimate.priceMax,
          volume: manualEstimate.volumeM3,
          base: manualEstimate.base,
          surcharges: manualEstimate.surcharges,
          summary: "",
          categories: [] as string[],
        }
      : null;

  if (!data) {
    return (
      <p className="rounded-2xl bg-secondary p-5 text-muted-foreground">
        Revenez à l'étape précédente pour renseigner votre logement.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-brand-ink p-6 text-white sm:p-8">
        <p className="text-sm font-semibold text-[#BFD8C8]">
          {isPhoto ? "Fourchette estimée" : "Prix indicatif"}
        </p>
        <p className="mt-1 text-[38px] font-black leading-none tracking-[-0.02em] text-[#6EDC97] sm:text-[48px]">
          {euro(data.min)} – {euro(data.max)}
        </p>
        <p className="mt-3 text-[15px] text-[#BFD8C8]">
          Volume estimé : <strong className="text-white">{data.volume} m³</strong>
          {isPhoto && ` · d'après ${photoCount} photo${photoCount > 1 ? "s" : ""}`}
        </p>
      </div>

      {data.categories.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {data.categories.map((category) => (
            <li
              key={category}
              className="rounded-full bg-brand-soft px-3.5 py-1.5 text-sm font-bold text-brand-ink"
            >
              {category}
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-2xl border border-border p-5 text-[15px]">
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Base selon le volume</span>
          <span className="font-bold text-brand-ink">{euro(data.base)}</span>
        </div>
        {data.surcharges.map((surcharge) => (
          <div key={surcharge.label} className="mt-2.5 flex justify-between gap-4">
            <span className="text-muted-foreground">{surcharge.label}</span>
            <span className="font-bold text-brand-ink">+{euro(surcharge.amount)}</span>
          </div>
        ))}
      </div>

      {data.summary && <p className="text-[15px] leading-relaxed text-[#34433A]">{data.summary}</p>}

      <p className="text-[13px] leading-relaxed text-muted-foreground">
        Estimation indicative, pour un logement vidé de ses occupants. Les pros de votre secteur
        confirment ou ajustent ce prix après avoir vu vos photos ; vous comparez leurs propositions
        avant de choisir.
      </p>
    </div>
  );
}

function AwaitingEmail({
  email,
  onResend,
  onChange,
}: {
  email: string;
  onResend: () => void;
  onChange: () => void;
}) {
  return (
    <section className="mt-6 rounded-[28px] bg-white p-7 text-center shadow-[0_22px_50px_-30px_rgba(12,61,34,0.4)] sm:p-12">
      <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-brand-soft text-primary">
        <Mail className="size-8" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-[28px] font-black leading-tight tracking-[-0.02em] text-brand-ink sm:text-[34px]">
        Votre demande est prête à partir
      </h1>
      <p className="mx-auto mt-3 max-w-[30em] text-[17px] leading-relaxed text-[#34433A]">
        Confirmez votre adresse en cliquant sur le lien envoyé à{" "}
        <strong className="text-brand-ink">{email}</strong>. Votre demande est transmise aux pros de
        votre secteur dès que c'est fait, sans rien ressaisir.
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        Rien reçu ? Regardez dans vos courriers indésirables, ou renvoyez l'e-mail.
      </p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={onResend} className={btnPrimary}>
          Renvoyer l'e-mail
        </button>
        <button type="button" onClick={onChange} className={btnOutline}>
          Changer d'adresse
        </button>
      </div>
    </section>
  );
}

/* ---------- Choix du parcours ---------- */

function ModeChoice({ onChoose }: { onChoose: (mode: Mode) => void }) {
  return (
    <div className="bg-[#F2FAF4]">
      <div className="mx-auto w-full max-w-[960px] px-4 pb-24 pt-8 sm:px-6 lg:px-10">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Accueil
        </Link>

        <h1 className="mt-6 max-w-[16ch] text-[32px] font-black leading-[1.05] tracking-[-0.03em] text-brand-ink sm:text-[46px]">
          Comment voulez-vous votre prix ?
        </h1>
        <p className="mt-4 max-w-[38em] text-[17px] leading-relaxed text-[#34433A]">
          Deux façons, gratuites et sans engagement. Pas besoin de compte pour commencer : vous le
          créez à l'envoi.
        </p>

        <div className="mt-9 grid gap-5 md:grid-cols-2">
          <ChoiceCard
            highlighted
            icon={<Camera className="size-7" aria-hidden="true" />}
            badge="Prix en 2 minutes"
            title="Devis rapide par IA"
            text="Vous prenez des photos, l'IA calcule le volume et vous donne une fourchette de prix."
            cta="Démarrer avec mes photos"
            onClick={() => onChoose("photo")}
          />
          <ChoiceCard
            icon={<PencilLine className="size-7" aria-hidden="true" />}
            badge="Réponses sous 24 à 48 h"
            title="Devis classique"
            text="Vous décrivez le logement, les pros de votre secteur vous envoient leur prix."
            cta="Décrire mon débarras"
            onClick={() => onChoose("manuel")}
          />
        </div>

        <div className="mt-8 rounded-3xl bg-white p-6 sm:p-8">
          <h2 className="text-[19px] font-extrabold text-brand-ink">Ayez ces infos sous la main</h2>
          <ul className="mt-4 grid gap-x-7 gap-y-3 sm:grid-cols-2">
            {[
              "Le code postal du lieu à vider",
              "L'étage et la présence d'un ascenseur",
              "Cave, grenier ou garage en plus ?",
              "Votre date souhaitée (facultatif)",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[16px] leading-snug">
                <Check
                  className="mt-0.5 size-5 shrink-0 text-primary"
                  strokeWidth={3}
                  aria-hidden="true"
                />
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[15px] text-muted-foreground">
            Une succession ou un cas de Diogène ?{" "}
            <Link to="/debarras-succession" className="font-bold text-primary hover:underline">
              Dossier succession
            </Link>{" "}
            ·{" "}
            <Link to="/debarras-diogene" className="font-bold text-primary hover:underline">
              Syndrome de Diogène
            </Link>{" "}
            ·{" "}
            <Link to="/contact" className="font-bold text-primary hover:underline">
              Être recontacté
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function ChoiceCard({
  highlighted = false,
  icon,
  badge,
  title,
  text,
  cta,
  onClick,
}: {
  highlighted?: boolean;
  icon: ReactNode;
  badge: string;
  title: string;
  text: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex flex-col rounded-3xl border-2 bg-white p-6 text-left text-brand-ink transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand-bright sm:p-8 ${
        highlighted
          ? "border-primary shadow-[0_18px_40px_-22px_rgba(0,127,61,0.55)]"
          : "border-border hover:border-primary"
      }`}
    >
      <span className="flex w-full items-start justify-between gap-4">
        <span
          className={`flex size-14 items-center justify-center rounded-2xl ${
            highlighted ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
          }`}
        >
          {icon}
        </span>
        <span
          className={`rounded-full px-3 py-1.5 text-sm font-bold ${
            highlighted ? "bg-brand-soft" : "bg-secondary"
          }`}
        >
          {badge}
        </span>
      </span>
      <span className="mt-5 text-[26px] font-black tracking-[-0.01em]">{title}</span>
      <span className="mt-2 text-[17px] leading-relaxed text-muted-foreground">{text}</span>
      <span
        className={`mt-6 inline-flex min-h-12 w-fit items-center gap-2 rounded-full px-[22px] text-[15px] font-bold ${
          highlighted
            ? "bg-primary text-primary-foreground group-hover:bg-primary/90"
            : "border-2 border-brand-ink group-hover:bg-brand-ink group-hover:text-white"
        }`}
      >
        {cta} <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </button>
  );
}

/** Un compte professionnel ne peut pas déposer de demande de devis client. */
function EstimationRoute() {
  const { user, isPro, isAdmin, rolesLoading } = useAuth();

  if (user && !rolesLoading && isPro && !isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold tracking-tight">Réservé aux clients</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          Vous êtes connecté avec un compte professionnel. Les demandes de devis sont réservées aux
          comptes clients — retrouvez vos opportunités dans votre espace pro.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/pro/dashboard" className={btnPrimary}>
            Mon espace professionnel
          </Link>
          <Link to="/" className={btnOutline}>
            Retour à l'accueil
          </Link>
        </div>
      </div>
    );
  }

  return <EstimationPage />;
}

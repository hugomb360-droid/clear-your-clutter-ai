import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Switch } from "@/components/ui/switch";
import {
  needsAnswer,
  onConsentChange,
  readChoice,
  saveChoices,
  type Purpose,
} from "@/lib/consent";
import { startMetaPixel, trackMetaPageView } from "@/lib/meta-pixel";

const PURPOSES: Purpose[] = ["analytics", "advertising"];
const OPEN_EVENT = "open-cookie-settings";
const POLICY_PATH = "/confidentialite";

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const buttonBase =
  "inline-flex min-h-12 flex-1 items-center justify-center rounded-full border-2 border-brand-ink px-5 text-[15px] font-bold text-brand-ink transition-colors hover:bg-brand-ink hover:text-white";

export function ConsentBanner({ pageRootId }: { pageRootId: string }) {
  const { pathname } = useLocation();
  const [asking, setAsking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [switches, setSwitches] = useState({ analytics: false, advertising: false });
  const [gpc, setGpc] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => startMetaPixel(), []);
  useEffect(() => trackMetaPageView(), [pathname]);

  useEffect(() => {
    let active = true;
    const check = () =>
      void needsAnswer(PURPOSES).then((needed) => {
        if (active) setAsking(needed);
      });
    check();
    const openSettings = () => {
      setSwitches({
        analytics: readChoice("analytics") === "granted",
        advertising: readChoice("advertising") === "granted",
      });
      setGpc("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true);
      setSettings(true);
    };
    window.addEventListener(OPEN_EVENT, openSettings);
    const stop = onConsentChange(check);
    return () => {
      active = false;
      window.removeEventListener(OPEN_EVENT, openSettings);
      stop();
    };
  }, []);

  const open = asking || settings;
  const onPolicy = pathname === POLICY_PATH;
  const modal = open && !onPolicy;

  useEffect(() => {
    const root = document.getElementById(pageRootId);
    if (!root) return;
    if (modal) {
      root.setAttribute("inert", "");
      document.body.style.overflow = "hidden";
      panel.current?.querySelector<HTMLElement>("button")?.focus();
    }
    root.style.paddingBottom = open && onPolicy ? `${panel.current?.offsetHeight ?? 0}px` : "";
    return () => {
      root.removeAttribute("inert");
      document.body.style.overflow = "";
      root.style.paddingBottom = "";
    };
  }, [modal, open, onPolicy, settings, pageRootId]);

  if (!open) return null;

  const finish = (choices: Record<Purpose, "granted" | "denied">) => {
    saveChoices(choices);
    setSettings(false);
    setAsking(false);
  };

  const content = settings ? (
    <>
      <h2 id="consent-title" className="text-xl font-black text-brand-ink">
        Paramètres des cookies
      </h2>
      {gpc && (
        <p className="mt-2 text-sm text-muted-foreground">
          Le signal de confidentialité de votre navigateur s'applique : ces mesures restent
          désactivées.
        </p>
      )}
      <ul className="mt-4 divide-y divide-border">
        <li className="py-3">
          <p className="font-bold text-brand-ink">Nécessaires · toujours actifs</p>
          <p className="text-sm text-muted-foreground">
            Connexion, brouillon de votre demande et sécurité du site. Nous comptons les visites
            sans vous identifier.
          </p>
        </li>
        <SettingRow
          id="consent-analytics"
          title="Mesure d'audience, fournie par Lovable"
          text="Mesure des clics pour améliorer le site."
          checked={!gpc && switches.analytics}
          disabled={gpc}
          onChange={(analytics) => setSwitches((prev) => ({ ...prev, analytics }))}
        />
        <SettingRow
          id="consent-advertising"
          title="Publicité, fournie par Meta"
          text="Cookies servant à mesurer l'efficacité de nos publicités sur Facebook et Instagram."
          checked={!gpc && switches.advertising}
          disabled={gpc}
          onChange={(advertising) => setSwitches((prev) => ({ ...prev, advertising }))}
        />
      </ul>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          className={buttonBase}
          onClick={() =>
            finish({
              analytics: switches.analytics ? "granted" : "denied",
              advertising: switches.advertising ? "granted" : "denied",
            })
          }
        >
          Enregistrer mes choix
        </button>
        {!asking && (
          <button type="button" className={buttonBase} onClick={() => setSettings(false)}>
            Fermer
          </button>
        )}
      </div>
    </>
  ) : (
    <>
      <h2 id="consent-title" className="text-xl font-black text-brand-ink">
        Vos choix de confidentialité
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
        Nous comptons les visites sans vous identifier. Si vous acceptez, nous mesurons aussi les
        clics et utilisons des cookies pour mesurer l'efficacité de nos publicités. Cela nous aide
        à améliorer le site et à mesurer nos publicités.{" "}
        <Link to="/confidentialite" className="font-semibold text-primary underline">
          Politique de confidentialité
        </Link>
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          className={buttonBase}
          onClick={() => finish({ analytics: "denied", advertising: "denied" })}
        >
          Tout refuser
        </button>
        <button
          type="button"
          className={buttonBase}
          onClick={() => finish({ analytics: "granted", advertising: "granted" })}
        >
          Tout accepter
        </button>
      </div>
      <button
        type="button"
        className="mt-3 w-full text-center text-sm font-semibold text-muted-foreground underline hover:text-brand-ink"
        onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      >
        Paramètres des cookies
      </button>
    </>
  );

  if (onPolicy) {
    return (
      <div
        ref={panel}
        role="region"
        aria-labelledby="consent-title"
        className="fixed inset-x-0 bottom-0 z-[100] max-h-[70vh] overflow-y-auto border-t border-border bg-white p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.12)]"
      >
        <div className="mx-auto max-w-xl">{content}</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-4 sm:items-center">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
      >
        {content}
      </div>
    </div>
  );
}

function SettingRow(props: {
  id: string;
  title: string;
  text: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3">
      <label htmlFor={props.id} className="min-w-0">
        <span className="block font-bold text-brand-ink">{props.title}</span>
        <span className="block text-sm text-muted-foreground">{props.text}</span>
      </label>
      <Switch
        id={props.id}
        checked={props.checked}
        disabled={props.disabled}
        onCheckedChange={props.onChange}
      />
    </li>
  );
}

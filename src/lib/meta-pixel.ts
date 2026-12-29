import { canTrack, onConsentChange, readChoice } from "./consent";
import { META_PIXEL_ID } from "./meta-config";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

let initialized = false;
let allowed = false;

function ensureFbq(): Fbq {
  if (window.fbq) return window.fbq;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return fbq;
}

async function sync() {
  const granted = await canTrack("advertising");
  if (granted) {
    const fbq = ensureFbq();
    if (!initialized) {
      fbq("init", META_PIXEL_ID, {}, { agent: "lovable" });
      initialized = true;
    }
    fbq("consent", "grant");
    if (!allowed) {
      allowed = true;
      fbq("track", "PageView");
    }
  } else {
    allowed = false;
    window.fbq?.("consent", "revoke");
  }
}

/** Charge le suivi Meta seulement après accord publicitaire, et suit chaque changement de choix. */
export function startMetaPixel(): () => void {
  void sync();
  return onConsentChange(() => void sync());
}

export function trackMetaPageView() {
  if (allowed) window.fbq?.("track", "PageView");
}

function cookie(name: string): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return match?.[1];
}

/**
 * Signale une estimation aboutie. Retourne les données à relayer au serveur,
 * ou null si le visiteur n'a pas accepté la publicité.
 */
export async function trackMetaLead() {
  if (!(await canTrack("advertising")) || !allowed) return null;
  const eventId = crypto.randomUUID();
  window.fbq?.("track", "Lead", {}, { eventID: eventId });
  // Le serveur exige un accord explicite : hors zone de consentement sans choix enregistré, navigateur seul.
  if (readChoice("advertising") !== "granted") return null;
  const fbp = cookie("_fbp");
  const fbc = cookie("_fbc");
  return {
    eventId,
    sourceUrl: `${location.origin}${location.pathname}`,
    advertisingChoice: "granted" as const,
    ...(fbp ? { fbp } : {}),
    ...(fbc ? { fbc } : {}),
  };
}

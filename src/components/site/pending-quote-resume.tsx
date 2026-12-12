import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { hasPendingDraft } from "@/lib/quote-draft";

/**
 * Quand une demande de devis attend la fin de la création du compte (retour de Google, lien
 * de confirmation ouvert sur une autre page…), on ramène le visiteur sur la page qui l'envoie.
 */
export function PendingQuoteResume() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (pathname === "/estimation") return;
    let cancelled = false;
    const check = async () => {
      if (!hasPendingDraft()) return;
      const { data } = await supabase.auth.getSession();
      if (!cancelled && data.session) void navigate({ to: "/estimation" });
    };
    // Petit délai : on laisse la page finir de s'afficher avant de rediriger.
    const timer = window.setTimeout(() => void check(), 400);
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") window.setTimeout(() => void check(), 400);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      sub.subscription.unsubscribe();
    };
  }, [navigate, pathname]);

  return null;
}

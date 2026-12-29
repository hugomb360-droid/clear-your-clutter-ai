import { z } from "zod";

/** Demande d'estimation aboutie, transmise au serveur uniquement après accord publicitaire. */
export const metaLeadSchema = z.object({
  eventId: z.string().uuid(),
  sourceUrl: z.string().url().max(500),
  fbp: z
    .string()
    .max(200)
    .regex(/^fb\.\d+\.\d+\.[\w.-]+$/)
    .optional(),
  fbc: z
    .string()
    .max(500)
    .regex(/^fb\.\d+\.\d+\.[\w.-]+$/)
    .optional(),
  /** Choix publicitaire au moment de l'événement : seul « granted » autorise l'envoi. */
  advertisingChoice: z.literal("granted"),
});

export type MetaLeadInput = z.infer<typeof metaLeadSchema>;

export type MetaLeadVisitor = { userAgent: string; ip?: string | undefined };

/** Corps envoyé à Meta : aucun identifiant personnel, seulement les traceurs publicitaires acceptés. */
export function buildLeadPayload(input: MetaLeadInput, visitor: MetaLeadVisitor, nowMs: number) {
  const userData: Record<string, string> = { client_user_agent: visitor.userAgent };
  if (visitor.ip) userData["client_ip_address"] = visitor.ip;
  if (input.fbp) userData["fbp"] = input.fbp;
  if (input.fbc) userData["fbc"] = input.fbc;
  return {
    data: [
      {
        event_name: "Lead",
        event_time: Math.floor(nowMs / 1000),
        action_source: "website",
        event_source_url: input.sourceUrl,
        event_id: input.eventId,
        user_data: userData,
      },
    ],
    partner_agent: "lovable",
  };
}

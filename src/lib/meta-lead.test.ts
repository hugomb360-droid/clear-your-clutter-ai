import { describe, expect, it } from "vitest";
import { buildLeadPayload, metaLeadSchema } from "./meta-lead";

const input = {
  eventId: "00000000-0000-4000-8000-000000000001",
  sourceUrl: "https://debarrasfrance.fr/estimation",
  advertisingChoice: "granted" as const,
};

describe("Suivi Meta des demandes d'estimation", () => {
  it("refuse tout envoi sans accord publicitaire", () => {
    expect(metaLeadSchema.safeParse(input).success).toBe(true);
    expect(metaLeadSchema.safeParse({ ...input, advertisingChoice: "denied" }).success).toBe(false);
    expect(metaLeadSchema.safeParse({ ...input, advertisingChoice: undefined }).success).toBe(false);
  });

  it("envoie un événement Lead sans donnée personnelle du visiteur", () => {
    const payload = buildLeadPayload(
      { ...input, fbp: "fb.1.1700000000000.123456" },
      { userAgent: "Mozilla/5.0", ip: "203.0.113.4" },
      1_800_000_000_500,
    );
    expect(payload.data[0]).toEqual({
      event_name: "Lead",
      event_time: 1_800_000_000,
      action_source: "website",
      event_source_url: "https://debarrasfrance.fr/estimation",
      event_id: input.eventId,
      user_data: {
        client_user_agent: "Mozilla/5.0",
        client_ip_address: "203.0.113.4",
        fbp: "fb.1.1700000000000.123456",
      },
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { contactSchema } from "./contact";
import { deliverContact } from "./contact.server";
import { sendTemplateEmail } from "./email-templates/send-email";

vi.mock("./email-templates/send-email", () => ({ sendTemplateEmail: vi.fn() }));
const input = { name: "Camille Test", email: "camille@example.com", message: "Question concernant mon débarras.", website: "", submissionId: "00000000-0000-4000-8000-000000000001" };

describe("Formulaire Contact", () => {
  beforeEach(() => vi.clearAllMocks());
  it("refuse les champs vides, adresses invalides et contenus trop longs", () => {
    for (const change of [{ name: " " }, { email: "invalide" }, { email: "camille@example.com\r\nBcc:autre@example.com" }, { message: " " }, { name: "a".repeat(101) }, { message: "a".repeat(3001) }, { website: "spam" }]) {
      expect(contactSchema.safeParse({ ...input, ...change }).success).toBe(false);
    }
  });
  it("transmet le message à l'équipe avec l'adresse de réponse et une clé stable", async () => {
    vi.mocked(sendTemplateEmail).mockResolvedValue({ sent: true });
    expect(await deliverContact(input)).toEqual({ sent: true });
    expect(sendTemplateEmail).toHaveBeenCalledWith("contact-message", "clientclearo@gmail.com", {
      templateData: { name: input.name, email: input.email, message: input.message },
      replyTo: input.email, idempotencyKey: `contact-message-${input.submissionId}`,
    });
  });
  it("ne confirme pas un message bloqué par la suppression", async () => {
    vi.mocked(sendTemplateEmail).mockResolvedValue({ sent: false, reason: "recipient_suppressed" });
    expect(await deliverContact(input)).toMatchObject({ sent: false });
  });
  it("ne confirme pas un envoi refusé par le service", async () => {
    vi.mocked(sendTemplateEmail).mockRejectedValue(new Error("indisponible"));
    expect(await deliverContact(input)).toMatchObject({ sent: false });
  });
});
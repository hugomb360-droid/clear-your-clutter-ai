import { EmailAPIError } from "@lovable.dev/email-js";
import { sendTemplateEmail } from "./email-templates/send-email";
import type { ContactInput } from "./contact";

export async function deliverContact(data: ContactInput) {
  try {
    const result = await sendTemplateEmail("contact-message", "clientclearo@gmail.com", {
      templateData: { name: data.name, email: data.email, message: data.message },
      replyTo: data.email,
      idempotencyKey: `contact-message-${data.submissionId}`,
    });
    if (!result.sent) {
      return { sent: false as const, error: "Votre message n'a pas pu être transmis. Écrivez directement à clientclearo@gmail.com." };
    }
    return { sent: true as const };
  } catch (error) {
    // Managed sending applies rate limits and suppression; do not bypass either.
    const rateLimited = error instanceof EmailAPIError && error.status === 429;
    console.error("Contact email failed", error instanceof EmailAPIError ? error.code : "send_failed");
    return {
      sent: false as const,
      error: rateLimited
        ? "Trop de messages sont envoyés actuellement. Réessayez plus tard ou écrivez à clientclearo@gmail.com."
        : "Votre message n'a pas pu être transmis. Réessayez ou écrivez directement à clientclearo@gmail.com.",
    };
  }
}
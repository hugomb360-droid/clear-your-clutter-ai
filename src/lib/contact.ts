import { z } from "zod";

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Indiquez votre nom.").max(100, "Le nom est limité à 100 caractères."),
  email: z.string().trim().email("Indiquez une adresse e-mail valide.").max(255).refine(value => !/[\r\n]/.test(value), "Adresse e-mail invalide."),
  message: z.string().trim().min(1, "Écrivez votre message.").max(3000, "Le message est limité à 3 000 caractères."),
  website: z.string().max(0, "L'envoi a été refusé."),
  submissionId: z.string().uuid(),
});

export type ContactInput = z.infer<typeof contactSchema>;
import { Body, Container, Head, Heading, Html, Preview, Text } from "@react-email/components";
import type { TemplateEntry } from "./registry";

interface Props { name?: string; email?: string; message?: string }

const ContactMessage = ({ name, email, message }: Props) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>Nouveau message reçu depuis le formulaire Contact</Preview>
    <Body style={{ backgroundColor: "#ffffff", fontFamily: "Arial, sans-serif" }}>
      <Container style={{ padding: "24px 28px", maxWidth: "560px" }}>
        <Text style={{ color: "#047857", fontWeight: 700 }}>Débarras France</Text>
        <Heading style={{ color: "#111827", fontSize: "22px" }}>Nouveau message de contact</Heading>
        <Text>Nom : {name || "Non renseigné"}</Text>
        <Text>E-mail : {email || "Non renseigné"}</Text>
        <Text style={{ whiteSpace: "pre-wrap", lineHeight: "24px" }}>{message || "Aucun message."}</Text>
        <Text style={{ color: "#6b7280", fontSize: "13px" }}>Répondez à cet e-mail pour contacter directement l'expéditeur.</Text>
      </Container>
    </Body>
  </Html>
);

export const template = {
  component: ContactMessage,
  subject: "Nouveau message de contact — Débarras France",
  displayName: "Contact — message à l'équipe",
  to: "clientclearo@gmail.com",
  previewData: { name: "Camille Exemple", email: "camille@example.com", message: "Bonjour, j'ai une question sur mon débarras." },
} satisfies TemplateEntry;
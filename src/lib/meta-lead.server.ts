import { getRequestHeader } from "@tanstack/react-start/server";
import { META_GRAPH_VERSION, META_PIXEL_ID } from "./meta-config";
import { buildLeadPayload, type MetaLeadInput } from "./meta-lead";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/meta_ads";

export async function sendMetaLead(input: MetaLeadInput): Promise<{ sent: boolean }> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["META_ADS_API_KEY"];
  if (!lovableKey || !connectionKey) {
    console.error("Meta lead not sent: connection keys missing");
    return { sent: false };
  }
  const userAgent = getRequestHeader("user-agent");
  if (!userAgent) return { sent: false };
  const ip =
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim();

  try {
    const response = await fetch(`${GATEWAY_URL}/${META_GRAPH_VERSION}/${META_PIXEL_ID}/events`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": connectionKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildLeadPayload(input, { userAgent, ip }, Date.now())),
    });
    if (!response.ok) {
      console.error(`Meta lead failed [${response.status}]: ${await response.text()}`);
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    console.error("Meta lead failed", error);
    return { sent: false };
  }
}

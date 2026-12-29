import { createServerFn } from "@tanstack/react-start";
import { metaLeadSchema } from "./meta-lead";

export const reportMetaLead = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => metaLeadSchema.parse(input))
  .handler(async ({ data }) => {
    const { sendMetaLead } = await import("./meta-lead.server");
    return sendMetaLead(data);
  });

import { z } from "zod";

export const ownerSearchSchema = z.object({
  section: z.enum(["overview", "subscriptions", "transactions", "accounts", "notices", "settings", "audit", "usage"]).catch("overview").default("overview"),
});
export type OwnerSection = z.infer<typeof ownerSearchSchema>["section"];
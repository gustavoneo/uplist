import { z } from "zod";

export const INVITE_STATUSES = ["pending", "accepted", "rejected", "cancelled", "expired"] as const;
export const sendInviteInput = z.object({ email: z.string().trim().email().max(254) }).strict();
export const respondInviteInput = z.object({ inviteId: z.string().uuid(), accept: z.boolean() }).strict();
export const cancelInviteInput = z.object({ inviteId: z.string().uuid() }).strict();

const base = { id: z.string().uuid(), status: z.enum(INVITE_STATUSES), created_at: z.string(), expires_at: z.string(), responded_at: z.string().nullable() };
export const inviteListSchema = z.object({
  sent: z.array(z.object({ ...base, invitee_email: z.string().nullable() })),
  received: z.array(z.object({ ...base, master_email: z.string().nullable() })),
  all: z.array(z.object({ ...base, master_email: z.string().nullable(), invitee_email: z.string().nullable() })),
});
export type InviteList = z.infer<typeof inviteListSchema>;

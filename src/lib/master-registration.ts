import { z } from "zod";
import { phoneInput } from "./phone-verification";

export const masterInviteToken = z.string().regex(/^[a-f0-9]{64}$/, "Convite inválido.");
export const masterInviteEmail = z.object({ email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()) });
export const masterInviteInput = z.object({ token: masterInviteToken });
export const cancelMasterInviteInput = z.object({ inviteId: z.string().uuid() });
export const masterInviteDetails = z.object({ email: z.string().email(), expiresAt: z.string() }).nullable();
export const masterRegistrationInput = z.object({ name: z.string().trim().min(1).max(100), phone: phoneInput.shape.phone, password: z.string().min(6) });
export async function hashMasterInvite(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
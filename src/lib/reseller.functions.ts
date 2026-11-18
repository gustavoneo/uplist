import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { cancelInviteInput, inviteListSchema, respondInviteInput, sendInviteInput } from "./reseller-invites";

// Identity always comes from the session; the database functions re-validate who may act on each invite.
const fail = (error: { message?: string } | null, fallback: string) => { throw new Error(error?.message || fallback); };

export const listResellerInvites = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("reseller_list_invites");
  if (error) fail(error, "Não foi possível carregar os convites.");
  return inviteListSchema.parse(data);
});

export const sendResellerInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => sendInviteInput.parse(input)).handler(async ({ data, context }) => {
  const { data: id, error } = await context.supabase.rpc("reseller_send_invite", { _email: data.email });
  if (error) fail(error, "Não foi possível enviar o convite.");
  return { id: id as string };
});

export const respondResellerInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => respondInviteInput.parse(input)).handler(async ({ data, context }) => {
  const { data: result, error } = await context.supabase.rpc("reseller_respond_invite", { _invite_id: data.inviteId, _accept: data.accept });
  if (error) fail(error, "Não foi possível responder ao convite.");
  return { status: result as "accepted" | "rejected" | "expired" };
});

export const cancelResellerInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => cancelInviteInput.parse(input)).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("reseller_cancel_invite", { _invite_id: data.inviteId });
  if (error) fail(error, "Não foi possível cancelar o convite.");
  return { ok: true };
});

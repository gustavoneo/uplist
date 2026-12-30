import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { activateInput, adjustCreditsInput, editTransactionInput, createMasterInput, masterStatusInput, deleteMasterInput, requestCreditsInput, confirmOrderInput, displayAccount, masterCreditPriceInput, creditPricingInput, creditPriceTiersSchema } from "./reseller";
import { cancelInviteInput, inviteListSchema, respondInviteInput, sendInviteInput } from "./reseller-invites";
import { cancelMasterInviteInput, hashMasterInvite, masterInviteDetails, masterInviteEmail, masterInviteInput } from "./master-registration";
import { resellerLinkInput, resellerLinkDetails } from "./reseller-registration";
import { z } from "zod";
import { resellerContactInput } from "./reseller-contact";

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


type Ctx = { supabase: SupabaseClient; userId: string };
const isOwner = async (ctx: Ctx) => {
  const { data, error } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId).maybeSingle();
  if (error) throw new Error("Não foi possível verificar as permissões.");
  return data?.role === "owner";
};
const requireOwner = async (ctx: Ctx) => { if (!(await isOwner(ctx))) throw new Error("Acesso exclusivo do Owner."); };

export const createMasterRegistrationInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => masterInviteEmail.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const result = await context.supabase.rpc("reseller_create_master_invite", { _email: data.email, _token_hash: await hashMasterInvite(token) });
  if (result.error) fail(result.error, "Não foi possível gerar o convite.");
  return { path: `/cadastro-master?token=${token}` };
});

export const listMasterRegistrationInvites = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await requireOwner(context);
  const result = await context.supabase.from("reseller_master_invites").select("id,email,status,created_at,expires_at").is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) fail(result.error, "Não foi possível carregar os convites de Master.");
  return result.data ?? [];
});

export const cancelMasterRegistrationInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => cancelMasterInviteInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const result = await context.supabase.rpc("reseller_cancel_master_invite", { _invite_id: data.inviteId });
  if (result.error) fail(result.error, "Não foi possível cancelar o convite.");
  return { ok: true };
});

export const readMasterRegistrationInvite = createServerFn({ method: "POST" }).inputValidator((input) => masterInviteInput.parse(input)).handler(async ({ data }) => {
  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error("Não foi possível verificar o convite.");
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  } } });
  const result = await client.rpc("reseller_read_master_invite", { _token: data.token });
  if (result.error) throw new Error("Não foi possível verificar o convite.");
  return masterInviteDetails.parse(result.data);
});

export const acceptMasterRegistrationInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => masterInviteInput.parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_accept_master_invite", { _token: data.token });
  if (result.error) fail(result.error, "Não foi possível aceitar o convite.");
  return { ok: true };
});

export const createResellerRegistrationLink = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ kind: z.enum(["client", "sub_master"]).default("client") }).parse(input ?? {})).handler(async ({ data, context }) => {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const result = await context.supabase.rpc("reseller_create_registration_link", { _token_hash: await hashMasterInvite(token), _kind: data.kind });
  if (result.error) fail(result.error, "Não foi possível gerar o link.");
  return { path: `/cadastro-revendedor?token=${token}` };
});
export const listResellerRegistrationLinks = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const master = await context.supabase.from("reseller_masters").select("id").eq("user_id", context.userId).maybeSingle();
  if (master.error || !master.data) throw new Error("Acesso exclusivo de Masters.");
  const result = await context.supabase.from("reseller_registration_links").select("id,status,created_at,expires_at,invited_email,kind").eq("master_id", master.data.id).is("hidden_at", null).order("created_at", { ascending: false }).limit(100);
  if (result.error) fail(result.error, "Não foi possível carregar os links.");
  return result.data ?? [];
});
export const cancelResellerRegistrationLink = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => cancelMasterInviteInput.parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_cancel_registration_link", { _invite_id: data.inviteId });
  if (result.error) fail(result.error, "Não foi possível cancelar o link.");
  return { ok: true };
});
export const removeRegistrationInvite = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ inviteId: z.string().uuid(), kind: z.enum(["master", "client"]) }).parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_remove_registration_invite", { _invite_id: data.inviteId, _kind: data.kind });
  if (result.error) fail(result.error, "Não foi possível apagar o convite.");
  return { ok: true };
});
export const readResellerRegistrationLink = createServerFn({ method: "POST" }).inputValidator((input) => resellerLinkInput.parse(input)).handler(async ({ data }) => {
  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error("Não foi possível verificar o convite.");
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  } } });
  const result = await client.rpc("reseller_read_registration_link", { _token: data.token });
  if (result.error) throw new Error("Não foi possível verificar o convite.");
  return resellerLinkDetails.parse(result.data);
});
export const acceptResellerRegistrationLink = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => resellerLinkInput.parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_accept_registration_link", { _token: data.token });
  if (result.error) fail(result.error, "Não foi possível concluir o vínculo.");
  return { ok: true };
});
/** E-mails only for user IDs the caller could already read through RLS. */
const emailsFor = async (ids: string[]) => {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {} as Record<string, string | null>;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("profiles").select("id,email").in("id", unique);
  if (error) throw new Error("Não foi possível carregar os e-mails.");
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.email])) as Record<string, string | null>;
};

export const getResellerProfile = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const [owner, master, account, removed, invites] = await Promise.all([
    isOwner(context),
    context.supabase.from("reseller_masters").select("id,status").eq("user_id", context.userId).maybeSingle(),
    context.supabase.from("reseller_accounts").select("id,status").eq("reseller_id", context.userId).maybeSingle(),
    context.supabase.from("reseller_removed_accounts").select("id").eq("reseller_id", context.userId).maybeSingle(),
    context.supabase.from("reseller_invites").select("id").eq("invitee_id", context.userId).eq("status", "pending").gt("expires_at", new Date().toISOString()),
  ]);
  if (master.error || account.error || removed.error || invites.error) throw new Error("Não foi possível carregar o perfil comercial.");
  const { readRenewalsEnabled } = await import("./renewals.server");
  return { owner, renewals_enabled: await readRenewalsEnabled(context.supabase), master: master.data ? { id: master.data.id, status: master.data.status } : null, reseller: !!account.data || !!removed.data, pendingInvites: invites.data?.length ?? 0 };
});

export const getMasterPanel = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const master = await context.supabase.from("reseller_masters").select("id,status").eq("user_id", context.userId).maybeSingle();
  if (master.error) throw new Error("Não foi possível carregar a revenda.");
  if (!master.data) throw new Error("Acesso exclusivo de Masters.");
  const id = master.data.id;
  const [wallet, accounts, tx, orders, subClients, pricing] = await Promise.all([
    context.supabase.from("reseller_credit_wallets").select("balance").eq("master_id", id).maybeSingle(),
    context.supabase.from("reseller_accounts").select("id,reseller_id,plan,status,valid_until,trial_until,created_at,display_name,contact_phone").eq("master_id", id).is("archived_at", null).order("created_at", { ascending: false }),
    context.supabase.from("reseller_credit_transactions").select("id,amount,balance_after,operation,description,created_at").eq("master_id", id).order("created_at", { ascending: false }).limit(200),
    context.supabase.from("reseller_credit_orders").select("id,credits_count,amount_cents,status,created_at,paid_at,payment_provider").eq("master_id", id).order("created_at", { ascending: false }).limit(200),
    context.supabase.rpc("reseller_sub_client_directory"),
    context.supabase.from("reseller_master_credit_prices").select("unit_price_cents,price_tiers").eq("master_id", id).maybeSingle(),
  ]);
  if (wallet.error || accounts.error || tx.error || orders.error || subClients.error || pricing.error) throw new Error("Não foi possível carregar a revenda.");
  const config = await context.supabase.rpc("reseller_credit_pricing");
  if (config.error) throw new Error("Não foi possível carregar a tabela de créditos.");
  const creditPricing = creditPricingInput.parse(config.data);
  const inherited = z.array(z.object({
    id: z.string().uuid(), email: z.string().nullable(), name: z.string().nullable(), phone: z.string().nullable(),
    plan: z.string(), status: z.string(), valid_until: z.string().nullable(), trial_until: z.string().nullable(),
    created_at: z.string(), responsibleName: z.string(),
  })).parse(subClients.data);
  const emails = await emailsFor((accounts.data ?? []).map((a) => a.reseller_id));
  return {
    status: master.data.status as "active" | "suspended",
    balance: wallet.data?.balance ?? 0,
    creditUnitPriceCents: pricing.data?.unit_price_cents ?? creditPricing.unitPriceCents,
    creditPriceTiers: creditPriceTiersSchema.catch([]).parse(pricing.data?.price_tiers ?? []),
    discountTiers: creditPricing.discountTiers,
    accounts: [
      ...(accounts.data ?? []).map((a) => ({ id: a.id, email: emails[a.reseller_id] ?? null, name: a.display_name, phone: a.contact_phone, plan: a.plan, ...displayAccount(a), createdAt: a.created_at, readOnly: false, responsibleName: null as string | null })),
      ...inherited.map((a) => ({ id: a.id, email: a.email, name: a.name, phone: a.phone, plan: a.plan, ...displayAccount(a), createdAt: a.created_at, readOnly: true, responsibleName: a.responsibleName })),
    ],
    transactions: tx.data ?? [],
    orders: orders.data ?? [],
  };
});

export const activateReseller = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => activateInput.parse(input)).handler(async ({ data, context }) => {
  const { data: result, error } = await context.supabase.rpc("reseller_activate", { _account_id: data.accountId, _plan: data.plan, _request_id: data.requestId });
  if (error) fail(error, "Não foi possível ativar o revendedor.");
  const r = result as { duplicate: boolean; balance: number; valid_until: string; operation?: string; cost?: number };
  if (!r.duplicate) {
    const n = await import("./owner-notify.server");
    const m = await context.supabase.from("reseller_masters").select("id").eq("user_id", context.userId).maybeSingle();
    const a = await context.supabase.from("reseller_accounts").select("display_name").eq("id", data.accountId).maybeSingle();
    const op = r.operation === "upgrade" ? "Upgrade" : r.operation === "renewal" ? "Renovacao" : "Ativacao";
    await n.notifyOwnerCredits(`${op} de cliente`, [m.data ? await n.masterLabel(m.data.id) : "Master", `Cliente: ${a.data?.display_name ?? "-"}`, `Plano: ${data.plan}`, `Gastou ${r.cost ?? "?"} credito(s) · saldo ${r.balance}`]);
  }
  return r;
});

export const getMyResellerAccount = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("reseller_accounts").select("plan,status,valid_until,trial_until,created_at,master_id").eq("reseller_id", context.userId).maybeSingle();
  if (error) throw new Error("Não foi possível carregar seu vínculo.");
  if (!data) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const m = await supabaseAdmin.from("reseller_masters").select("user_id").eq("id", data.master_id).maybeSingle();
  const emails = await emailsFor(m.data ? [m.data.user_id] : []);
  return { plan: data.plan, ...displayAccount(data), linkedAt: data.created_at, masterEmail: m.data ? emails[m.data.user_id] ?? null : null };
});

export const getOwnerResellers = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await requireOwner(context);
  const [masters, wallets, accounts, tx, orders, invites, pricing] = await Promise.all([
    context.supabase.from("reseller_masters").select("id,user_id,status,created_at,display_name,contact_phone,parent_master_id").order("created_at", { ascending: false }),
    context.supabase.from("reseller_credit_wallets").select("master_id,balance"),
    context.supabase.from("reseller_accounts").select("id,reseller_id,master_id,plan,status,valid_until,trial_until,created_at,display_name,contact_phone").is("archived_at", null).order("created_at", { ascending: false }),
    context.supabase.from("reseller_credit_transactions").select("id,master_id,amount,balance_after,operation,description,created_at").order("created_at", { ascending: false }).limit(300),
    context.supabase.from("reseller_credit_orders").select("id,master_id,credits_count,amount_cents,status,created_at,paid_at,payment_provider").order("created_at", { ascending: false }).limit(200),
    context.supabase.rpc("reseller_list_invites"),
    context.supabase.from("reseller_master_credit_prices").select("master_id,unit_price_cents,price_tiers"),
  ]);
  if ([masters, wallets, accounts, tx, orders, invites, pricing].some((r) => r.error)) throw new Error("Não foi possível carregar a revenda.");
  const config = await context.supabase.rpc("reseller_credit_pricing");
  if (config.error) throw new Error("Não foi possível carregar a tabela de créditos.");
  const creditPricing = creditPricingInput.parse(config.data);
  const emails = await emailsFor([...(masters.data ?? []).map((m) => m.user_id), ...(accounts.data ?? []).map((a) => a.reseller_id)]);
  const balance = Object.fromEntries((wallets.data ?? []).map((w) => [w.master_id, w.balance]));
  const masterEmail = Object.fromEntries((masters.data ?? []).map((m) => [m.id, emails[m.user_id] ?? null]));
  return {
    creditPricing,
    masters: (masters.data ?? []).map((m) => ({ customCreditUnitPriceCents: pricing.data?.find((p) => p.master_id === m.id)?.unit_price_cents ?? null, customCreditTiers: creditPriceTiersSchema.catch([]).parse(pricing.data?.find((p) => p.master_id === m.id)?.price_tiers ?? []), parentMasterId: m.parent_master_id ?? null, parentName: (masters.data ?? []).find((p) => p.id === m.parent_master_id)?.display_name ?? null, parentEmail: m.parent_master_id ? masterEmail[m.parent_master_id] ?? null : null, subCount: (masters.data ?? []).filter((x) => x.parent_master_id === m.id).length, id: m.id, email: emails[m.user_id] ?? null, name: m.display_name, phone: m.contact_phone, status: m.status, balance: balance[m.id] ?? 0, createdAt: m.created_at, resellers: (accounts.data ?? []).filter((a) => a.master_id === m.id).length })),
    accounts: (accounts.data ?? []).map((a) => ({ id: a.id, email: emails[a.reseller_id] ?? null, masterEmail: masterEmail[a.master_id] ?? null, name: a.display_name, phone: a.contact_phone, plan: a.plan, ...displayAccount(a) })),
    transactions: (tx.data ?? []).map((t) => ({ ...t, masterEmail: masterEmail[t.master_id] ?? null })),
    orders: (orders.data ?? []).map((o) => ({ ...o, masterEmail: masterEmail[o.master_id] ?? null })),
    invites: inviteListSchema.parse(invites.data).all,
  };
});

export const createResellerMaster = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => createMasterInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const found = await supabaseAdmin.from("profiles").select("id").ilike("email", data.email.replace(/[\\%_]/g, (c) => `\\${c}`)).limit(2);
  if (found.error) throw new Error("Não foi possível procurar a conta.");
  if (found.data?.length !== 1) throw new Error("Nenhuma conta encontrada com este e-mail.");
  const account = found.data[0];
  if (!account) throw new Error("Conta não encontrada.");
  const userId = account.id;
  if (userId === context.userId) throw new Error("O Owner não pode ser cadastrado como Master.");
  const { error } = await context.supabase.from("reseller_masters").insert({ user_id: userId });
  if (error) throw new Error(error.code === "23505" ? "Esta conta já é Master." : error.message || "Não foi possível cadastrar o Master.");
  return { ok: true };
});

export const setResellerMasterStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => masterStatusInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const { error } = await context.supabase.from("reseller_masters").update({ status: data.status }).eq("id", data.masterId);
  if (error) fail(error, "Não foi possível alterar o Master.");
  return { ok: true };
});

export const setMasterCreditPrice = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => masterCreditPriceInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const result = data.priceTiers?.length
    ? await context.supabase.rpc("reseller_set_master_credit_tiers", { _master_id: data.masterId, _tiers: data.priceTiers })
    : data.unitPriceCents === null
    ? await context.supabase.rpc("reseller_reset_master_credit_price", { _master_id: data.masterId })
    : await context.supabase.rpc("reseller_set_master_credit_price", { _master_id: data.masterId, _unit_price_cents: data.unitPriceCents });
  if (!result.error && !data.priceTiers?.length && data.unitPriceCents !== null) {
    const cleared = await context.supabase.rpc("reseller_set_master_credit_tiers", { _master_id: data.masterId, _tiers: [] });
    if (cleared.error) fail(cleared.error, "Não foi possível salvar o preço do crédito.");
  }
  if (result.error) fail(result.error, "Não foi possível salvar o preço do crédito.");
  return { ok: true };
});

export const editResellerMasterContact = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => resellerContactInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const result = await context.supabase.from("reseller_masters").update({ display_name: data.name, contact_phone: data.phone }).eq("id", data.id).select("id,display_name,contact_phone").single();
  if (result.error || !result.data) throw new Error("Não foi possível salvar os dados do Master.");
  return { id: result.data.id, name: result.data.display_name, phone: result.data.contact_phone };
});

export const editResellerClientContact = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => resellerContactInput.parse(input)).handler(async ({ data, context }) => {
  const master = await context.supabase.from("reseller_masters").select("id,status").eq("user_id", context.userId).maybeSingle();
  if (master.error || !master.data || master.data.status !== "active") throw new Error("Acesso exclusivo de Master ativo.");
  const result = await context.supabase.from("reseller_accounts").update({ display_name: data.name, contact_phone: data.phone }).eq("id", data.id).eq("master_id", master.data.id).is("archived_at", null).select("id,display_name,contact_phone").single();
  if (result.error || !result.data) throw new Error("Não foi possível salvar: cliente não encontrado ou sem permissão.");
  return { id: result.data.id, name: result.data.display_name, phone: result.data.contact_phone };
});

export const removeResellerClient = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ accountId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("reseller_remove_client", { _account_id: data.accountId });
  if (error) fail(error, "Não foi possível excluir o cliente.");
  return { ok: true };
});

export const editCreditTransaction = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => editTransactionInput.parse(input)).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc("reseller_edit_transaction_description", { _id: data.id, _description: data.description });
  if (error) fail(error, "Não foi possível editar a movimentação.");
  return { ok: true };
});

export const adjustMasterCredits = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => adjustCreditsInput.parse(input)).handler(async ({ data, context }) => {
  const { data: balance, error } = await context.supabase.rpc("reseller_adjust_credits", { _master_id: data.masterId, _amount: data.amount, _description: data.description ?? "", _request_id: data.requestId });
  if (error) fail(error, "Não foi possível ajustar os créditos.");
  const n = await import("./owner-notify.server");
  await n.notifyOwnerCredits("Ajuste de creditos (Owner)", [await n.masterLabel(data.masterId), `${data.amount > 0 ? "+" : ""}${data.amount} creditos · saldo ${balance}`]);
  return { balance: balance as number };
});

export const requestMasterCredits = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => requestCreditsInput.parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_request_credits", { _credits: data.credits, _request_id: data.requestId });
  if (result.error) fail(result.error, "Não foi possível solicitar créditos.");
  return { id: result.data };
});
export const deleteResellerMaster = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => deleteMasterInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const { error } = await context.supabase.rpc("reseller_delete_master", { _master_id: data.masterId });
  if (error) fail(error, "Não foi possível excluir o Master.");
  return { ok: true };
});
export const confirmMasterCreditOrder = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => confirmOrderInput.parse(input)).handler(async ({ data, context }) => {
  await requireOwner(context);
  const result = await context.supabase.rpc("reseller_confirm_order", { _order_id: data.orderId });
  if (result.error) fail(result.error, "Não foi possível confirmar o pagamento.");
  const n = await import("./owner-notify.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const o = await supabaseAdmin.from("reseller_credit_orders").select("master_id,credits_count,amount_cents").eq("id", data.orderId).maybeSingle();
  if (o.data) await n.notifyOwnerCredits("Compra de creditos confirmada", [await n.masterLabel(o.data.master_id), `${o.data.credits_count} creditos`, `Valor: ${n.creditBrl(o.data.amount_cents)}`], "moneybag");
  return { balance: result.data };
});

/** Fixed Master referral link: code plus the clients who signed up through it (linked to the Master wallet). */
export const getMasterReferrals = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const master = await context.supabase.from("reseller_masters").select("id,referral_code").eq("user_id", context.userId).maybeSingle();
  if (master.error || !master.data) throw new Error("Acesso exclusivo de Masters.");
  const rows = await context.supabase.from("reseller_referrals").select("client_id,created_at").eq("master_id", master.data.id).order("created_at", { ascending: false }).limit(500);
  if (rows.error) throw new Error("Não foi possível carregar os indicados.");
  const accounts = await context.supabase.from("reseller_accounts").select("reseller_id").eq("master_id", master.data.id).is("archived_at", null);
  if (accounts.error) throw new Error("Não foi possível carregar os indicados.");
  const visible = new Set((accounts.data ?? []).map((a) => a.reseller_id));
  const referrals = (rows.data ?? []).filter((r) => visible.has(r.client_id));
  const emails = await emailsFor(referrals.map((r) => r.client_id));
  return { code: master.data.referral_code ?? "", clients: referrals.map((r) => ({ id: r.client_id, email: emails[r.client_id] ?? null, createdAt: r.created_at })) };
});

export const claimReferral = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ code: z.string().trim().min(4).max(40) }).parse(input)).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("reseller_claim_referral", { _code: data.code });
  if (result.error) throw new Error("Não foi possível vincular sua indicação. Tente novamente.");
  return { linked: result.data === true };
});

export const transferSubMasterCredits = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ subId: z.string().uuid(), amount: z.number().int().positive().max(100000), requestId: z.string().uuid() }).parse(input)).handler(async ({ data, context }) => {
  const r = await context.supabase.rpc("reseller_transfer_credits", { _sub_id: data.subId, _amount: data.amount, _request_id: data.requestId });
  if (r.error) fail(r.error, "Não foi possível transferir.");
  const n = await import("./owner-notify.server");
  const m = await context.supabase.from("reseller_masters").select("id").eq("user_id", context.userId).maybeSingle();
  await n.notifyOwnerCredits("Transferencia para Sub-revenda", [`De: ${m.data ? await n.masterLabel(m.data.id) : "Master"}`, `Para: ${await n.masterLabel(data.subId)}`, `${data.amount} creditos`]);
  return { balance: r.data as number };
});

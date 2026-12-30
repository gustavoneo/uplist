import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertMaster } from "./admin";
import { creditPricingInput } from "./reseller";
import {
  ACTIVATION_PAYMENT_PROVIDER_KEY,
  parseStorePaymentProviderPreference,
  storePaymentProviderPreferenceSchema,
} from "./activation-sale";

type Ctx = { supabase: SupabaseClient; userId: string };
async function ownerOnly(ctx: Ctx) {
  const role = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId).maybeSingle();
  assertMaster(role.data, role.error);
}

/** Owner-only: reports whether secrets exist (and a 4-char hint for the pasted supplier token), never values. */
export const readOwnerSettingsStatus = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await ownerOnly(context);
  const pricing = await context.supabase.rpc("reseller_credit_pricing");
  if (pricing.error) throw new Error("Não foi possível carregar a tabela de créditos.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [row, storeProviderRow] = await Promise.all([
    supabaseAdmin.from("owner_integration_secrets").select("token_hint,updated_at").eq("provider", "gerencia-clientes").maybeSingle(),
    supabaseAdmin.from("user_store").select("value").eq("user_id", context.userId).eq("key", ACTIVATION_PAYMENT_PROVIDER_KEY).maybeSingle(),
  ]);
  const { readNtfyPublicState } = await import("./ntfy.server");
  const ntfyState = await readNtfyPublicState();
  return {
    creditPricing: creditPricingInput.parse(pricing.data),
    mercadoPagoToken: !!process.env["MERCADO_PAGO_ACCESS_TOKEN"],
    mercadoPagoWebhook: !!process.env["MERCADO_PAGO_WEBHOOK_SECRET"],
    fastdepixKey: !!process.env["FASTDEPIX_API_KEY"],
    fastdepixWebhookSecret: !!process.env["FASTDEPIX_WEBHOOK_SECRET"],
    storePaymentProvider: parseStorePaymentProviderPreference(storeProviderRow.data?.value),
    evolutionKey: !!(process.env["EVOLUTION_GLOBAL_KEY"] || process.env["EVOLUTION_API_KEY"]),
    evolutionInstance: process.env["EVOLUTION_INSTANCE"] || "Forgent",
    ntfy: ntfyState.enabled,
    ntfyState,
    gerencia: { hint: row.data?.token_hint ?? null, updatedAt: row.data?.updated_at ?? null, fallback: !!process.env["GERENCIA_CLIENTES_TOKEN"] },
  };
});

export const saveStorePaymentProvider = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ provider: storePaymentProviderPreferenceSchema }).strict().parse(input))
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("user_store").upsert(
      {
        user_id: context.userId,
        key: ACTIVATION_PAYMENT_PROVIDER_KEY,
        value: { provider: data.provider } as never,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,key" },
    );
    if (saved.error) throw new Error("Não foi possível salvar o gateway da loja de apps.");
    return { ok: true, provider: data.provider };
  });

export const saveCreditPricing = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => creditPricingInput.parse(input)).handler(async ({ context, data }) => {
  await ownerOnly(context);
  const result = await context.supabase.rpc("reseller_save_credit_pricing", { _unit_price_cents: data.unitPriceCents, _discount_tiers: data.discountTiers });
  if (result.error) throw new Error("Não foi possível salvar a tabela de créditos.");
  return { ok: true };
});

export const gerenciaTokenInput = z.object({ token: z.string().trim().min(10, "Cole o token completo.").max(500).regex(/^\S+$/, "O token não pode ter espaços.") }).strict();

/** Tests the pasted token against the fixed supplier host once, then stores it encrypted. */
export const saveGerenciaToken = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((i) => gerenciaTokenInput.parse(i)).handler(async ({ context, data }) => {
  await ownerOnly(context);
  const token = data.token.replace(/^Bearer\s+/i, "");
  const { gerenciaRequest } = await import("./gerencia-clientes.server");
  const { supplierAppsSchema } = await import("./gerencia-clientes");
  let apps: number; let paused: boolean;
  try {
    const parsed = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
    apps = parsed.data.length; paused = parsed.paused === true;
  } catch (e) {
    throw new Error(e instanceof Error ? `Token não salvo: ${e.message}` : "Token não salvo: o fornecedor não respondeu.");
  }
  const { sealGerenciaToken, GERENCIA_PROVIDER } = await import("./gerencia-token.server");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const saved = await supabaseAdmin.from("owner_integration_secrets").upsert({ provider: GERENCIA_PROVIDER, token_ciphertext: await sealGerenciaToken(token), token_hint: `…${token.slice(-4)}`, updated_by: context.userId, updated_at: new Date().toISOString() }, { onConflict: "provider" });
  if (saved.error) throw new Error("Conexão confirmada, mas não foi possível salvar o token.");
  return { apps, paused };
});

export const testGerenciaToken = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await ownerOnly(context);
  const { readGerenciaToken } = await import("./gerencia-token.server");
  const { token, source } = await readGerenciaToken();
  if (!token) return { ok: false, source, apps: 0, paused: false, error: "Nenhum token cadastrado." };
  const { gerenciaRequest } = await import("./gerencia-clientes.server");
  const { supplierAppsSchema } = await import("./gerencia-clientes");
  try {
    const parsed = supplierAppsSchema.parse(await gerenciaRequest(token, "apps"));
    return { ok: true, source, apps: parsed.data.length, paused: parsed.paused === true, error: null as string | null };
  } catch (e) {
    return { ok: false, source, apps: 0, paused: false, error: e instanceof Error ? e.message : "O fornecedor não respondeu." };
  }
});

export const removeGerenciaToken = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await ownerOnly(context);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const removed = await supabaseAdmin.from("owner_integration_secrets").delete().eq("provider", "gerencia-clientes");
  if (removed.error) throw new Error("Não foi possível remover o token.");
  return { ok: true };
});

export const readNtfySettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const { readNtfyPublicState } = await import("./ntfy.server");
    return readNtfyPublicState();
  });

export const saveNtfySettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => input)
  .handler(async ({ context, data }) => {
    await ownerOnly(context);
    const { saveNtfySettingsServer } = await import("./ntfy.server");
    return saveNtfySettingsServer(data, context.userId);
  });

export const testNtfy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await ownerOnly(context);
    const { sendNtfyNotification, readNtfyPublicState } = await import("./ntfy.server");
    const result = await sendNtfyNotification({
      title: "Teste UpLIST",
      message: "Conexão ntfy ativa! As notificações de vendas e eventos do UpList estão chegando normalmente.",
      priority: "default",
      tags: "white_check_mark",
      clickUrl: "https://uplist.site/owner/configuracoes",
      bypassEnabledCheck: true,
    });
    const state = await readNtfyPublicState();
    return { ok: result.ok, error: result.error, serverUrl: result.serverUrl, topic: result.topic, state };
  });

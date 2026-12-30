import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { capTrial, daysLeft, RENEWALS_DISABLED, TRIAL_MS, type LicenseResult, type LicenseState } from "./license";
import { isPaidPlanId, planById, planFor, PLANS, type PaidPlanId, type PlanId } from "./license-plans";
import { readRenewalsEnabled } from "./renewals.server";

export type LocalSubscriptionStatus = "trial" | "active" | "expired" | "blocked" | "pending";

export interface LocalSubscriptionRow {
  user_id: string;
  plan_id: PlanId;
  plan_name: string;
  status: LocalSubscriptionStatus;
  amount_cents: number;
  expires_at: string | null;
  paid_until: string | null;
  last_payment_at: string | null;
  renewals_enabled: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocalPaymentRow {
  id: string;
  user_id: string;
  request_id: string | null;
  provider: string;
  provider_tx_id: string | null;
  plan_id: PaidPlanId;
  plan_name: string;
  amount_cents: number;
  status: "pending" | "paid" | "expired" | "cancelled" | "refunded";
  qr_code: string | null;
  qr_code_text: string | null;
  expires_at: string | null;
  paid_at: string | null;
  settled_at: string | null;
  end_to_end_id: string | null;
  created_at: string;
  updated_at: string;
}

const FALLBACK_SUB_KEY = "uplist_local_subscription_v1";
const FALLBACK_PAYMENTS_KEY = "uplist_local_payments_v1";
const DAY_MS = 86_400_000;

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

function dbAny() {
  return supabaseAdmin as unknown as {
    from(table: string): ReturnType<typeof supabaseAdmin.from>;
  };
}

function parseIsoOrNull(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/** Derives a non-destructive initial LocalSubscriptionRow from legacy profile columns when migrating off Central. */
function deriveFromLegacyProfile(profile: {
  id: string;
  trial_ends_at?: string | null;
  paid_until?: string | null;
  plan_status?: string | null;
  license_token?: string | null;
  license_cache?: unknown;
  created_at?: string | null;
}, now = new Date()): LocalSubscriptionRow | null {
  const cache = (profile.license_cache && typeof profile.license_cache === "object"
    ? profile.license_cache
    : null) as Record<string, unknown> | null;

  const hasLegacyLicense = Boolean(
    profile.license_token || profile.paid_until || profile.trial_ends_at || cache,
  );
  if (!hasLegacyLicense) return null;

  const cachePaidUntil = parseIsoOrNull(cache?.["paid_until"]);
  const cacheExpiresAt = parseIsoOrNull(cache?.["expires_at"]);
  const paidUntil = cachePaidUntil ?? parseIsoOrNull(profile.paid_until);
  const trialEnds = parseIsoOrNull(profile.trial_ends_at);
  const expiresAt = paidUntil ?? cacheExpiresAt ?? trialEnds;

  const rawPlanName = typeof cache?.["plan_name"] === "string" ? cache["plan_name"] : null;
  const isTrial = !paidUntil && Boolean(trialEnds && (!expiresAt || Math.abs(Date.parse(expiresAt) - Date.parse(trialEnds)) < DAY_MS));
  const resolvedPlan = planFor(rawPlanName, isTrial);
  const rawStatus = String(cache?.["status"] ?? profile.plan_status ?? "").toLowerCase();

  let status: LocalSubscriptionStatus;
  if (rawStatus === "blocked" || rawStatus === "suspended") {
    status = "blocked";
  } else if (expiresAt && Date.parse(expiresAt) <= +now) {
    status = "expired";
  } else if (isTrial) {
    status = "trial";
  } else {
    status = "active";
  }

  const ts = now.toISOString();
  return {
    user_id: profile.id,
    plan_id: resolvedPlan.id,
    plan_name: rawPlanName || resolvedPlan.fullName,
    status,
    amount_cents: resolvedPlan.priceCents,
    expires_at: expiresAt,
    paid_until: paidUntil,
    last_payment_at: null,
    renewals_enabled: cache?.["client_renewals_enabled"] !== false,
    notes: null,
    created_at: profile.created_at ?? ts,
    updated_at: ts,
  };
}

/** Reads a user's subscription from app_subscriptions (with resilient fallback to user_store). */
export async function readSubscriptionRow(userId: string): Promise<{ row: LocalSubscriptionRow | null; usingFallback: boolean }> {
  const res = await dbAny().from("app_subscriptions").select("*").eq("user_id", userId).maybeSingle();
  if (!res.error) {
    return { row: (res.data as LocalSubscriptionRow | null) ?? null, usingFallback: false };
  }
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível consultar sua assinatura local.");
  }
  const fallback = await supabaseAdmin
    .from("user_store")
    .select("value")
    .eq("user_id", userId)
    .eq("key", FALLBACK_SUB_KEY)
    .maybeSingle();
  if (fallback.error) throw new Error("Não foi possível consultar sua assinatura local.");
  const value = fallback.data?.value as LocalSubscriptionRow | null | undefined;
  return { row: value ?? null, usingFallback: true };
}

/** Persists a user's subscription to app_subscriptions (or user_store fallback) and mirrors key fields to profiles. */
export async function saveSubscriptionRow(row: LocalSubscriptionRow): Promise<LocalSubscriptionRow> {
  const now = new Date().toISOString();
  const payload: LocalSubscriptionRow = { ...row, updated_at: now };

  const res = await dbAny()
    .from("app_subscriptions")
    .upsert(payload as never, { onConflict: "user_id" })
    .select("*")
    .single();

  if (res.error) {
    if (!isMissingTableError(res.error)) {
      throw new Error("Não foi possível salvar os dados da assinatura.");
    }
    const storeRes = await supabaseAdmin.from("user_store").upsert(
      { user_id: payload.user_id, key: FALLBACK_SUB_KEY, value: payload as never, updated_at: now },
      { onConflict: "user_id,key" },
    );
    if (storeRes.error) throw new Error("Não foi possível salvar os dados da assinatura.");
  }

  // Mirror summary onto profiles for backwards compatibility with any existing queries/reports.
  const licenseCache: LicenseResult = {
    valid: payload.status !== "blocked" && payload.status !== "expired" && (!payload.expires_at || Date.parse(payload.expires_at) > Date.now()),
    allowed: payload.status !== "blocked",
    status: payload.status,
    plan_id: payload.plan_id,
    plan_name: payload.plan_name,
    amount_cents: payload.amount_cents,
    expires_at: payload.expires_at,
    paid_until: payload.paid_until,
    last_payment_at: payload.last_payment_at,
    client_renewals_enabled: payload.renewals_enabled,
    message: "",
  };

  await supabaseAdmin
    .from("profiles")
    .update({
      plan_status: payload.status,
      paid_until: payload.paid_until,
      ...(payload.plan_id === "trial" && payload.expires_at ? { trial_ends_at: payload.expires_at } : {}),
      license_cache: licenseCache as never,
      license_checked_at: now,
    })
    .eq("id", payload.user_id);

  return (res.data as LocalSubscriptionRow | null) ?? payload;
}

/** Builds a clean LicenseState purely from the local database. */
export function evaluateSubscriptionAccess(
  sub: LocalSubscriptionRow,
  globalRenewalsEnabled: boolean,
  createdAt?: string | null,
  now = new Date(),
): LicenseState {
  const effectiveRenewals = globalRenewalsEnabled && sub.renewals_enabled !== false;
  const trial = sub.plan_id === "trial" || sub.status === "trial";
  const plan = planById(sub.plan_id) ?? planFor(sub.plan_name, trial);
  const planName = sub.plan_name || plan.fullName;

  const isLifetime = !trial && sub.status === "active" && (
    /\bvitalicio\b/i.test(planName.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
    || (sub.expires_at ? new Date(sub.expires_at).getUTCFullYear() === 2099 : false)
  );

  let status: string = sub.status;
  let valid = true;
  let allowed = true;
  let message = "";

  if (sub.status === "blocked") {
    valid = false;
    allowed = false;
    status = "blocked";
    message = "Seu acesso foi suspenso pelo administrador. Entre em contato para reativar.";
  } else if (sub.status === "pending") {
    valid = false;
    allowed = false;
    status = "pending";
    message = "Sua assinatura aguarda confirmação de pagamento.";
  } else if (!isLifetime && sub.expires_at && Date.parse(sub.expires_at) <= +now) {
    valid = false;
    allowed = false;
    status = "expired";
    message = trial
      ? "Seu teste grátis de 3 dias terminou. Escolha um plano e ative pelo Pix para continuar."
      : "Sua assinatura venceu. Renove pelo Pix para liberar o acesso imediatamente.";
  } else if (sub.status === "expired") {
    valid = false;
    allowed = false;
    status = "expired";
    message = trial
      ? "Seu teste grátis terminou. Escolha um plano e ative pelo Pix para continuar."
      : "Sua assinatura venceu. Renove pelo Pix para liberar o acesso imediatamente.";
  }

  let base: LicenseResult = {
    valid,
    allowed,
    status,
    plan_id: plan.id,
    plan_name: planName,
    amount_cents: sub.amount_cents || plan.priceCents,
    expires_at: sub.expires_at,
    paid_until: sub.paid_until,
    last_payment_at: sub.last_payment_at,
    renewals_enabled: effectiveRenewals,
    client_renewals_enabled: sub.renewals_enabled !== false,
    global_renewals_enabled: globalRenewalsEnabled,
    message,
    renew_url: null,
    reminder: "",
    days_until_due: isLifetime ? null : daysLeft(sub.expires_at, now),
  };

  if (trial && valid && createdAt) {
    base = capTrial(base, createdAt, now);
    base.days_until_due = daysLeft(base.expires_at, now);
  }

  if (base.valid && base.allowed !== false && !isLifetime && effectiveRenewals && base.days_until_due !== null && base.days_until_due <= 3) {
    const d = base.days_until_due;
    base.reminder = trial
      ? (d === 0 ? "Seu teste grátis termina hoje! Ative um plano pelo Pix para continuar." : `Seu teste grátis termina em ${d} ${d === 1 ? "dia" : "dias"}. Ative seu plano pelo Pix.`)
      : (d === 0 ? "Sua assinatura vence hoje! Renove pelo Pix para evitar interrupção." : d === 1 ? "Sua assinatura vence amanhã! Renove agora pelo Pix." : `Sua assinatura vence em ${d} dias. Renove antecipadamente pelo Pix.`);
  }

  return {
    ...base,
    token: null,
    offline: false,
    trial,
    model: "direct",
    scope: "app",
  };
}

/** Main local license resolver called by checkLicense (zero external Central requests). */
export async function resolveLocalLicense(
  userId: string,
  claims: unknown,
  supabase: SupabaseClient,
): Promise<LicenseState> {
  const globalRenewals = await readRenewalsEnabled(supabase);
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, email, trial_ends_at, paid_until, plan_status, license_token, license_cache, phone, phone_verified_at, created_at")
    .eq("id", userId)
    .maybeSingle();

  if (profileError) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
  if (!profile) {
    const email = (claims as { email?: string } | null)?.email ?? null;
    const { error } = await supabaseAdmin.from("profiles").upsert({ id: userId, email }, { onConflict: "id" });
    if (error) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
  }

  const existing = await readSubscriptionRow(userId);
  let sub = existing.row;

  // Claim pre-registered subscription by email (for migrated clients signing in for the first time).
  const userEmail = (profile?.email ?? (claims as { email?: string } | null)?.email ?? "").trim().toLowerCase();
  if (!sub && userEmail) {
    const pendingRes = await dbAny()
      .from("app_pending_subscriptions")
      .select("*")
      .eq("email", userEmail)
      .is("claimed_user_id", null)
      .maybeSingle();

    if (!pendingRes.error && pendingRes.data) {
      const pending = pendingRes.data as {
        email: string;
        phone: string | null;
        plan_id: PlanId;
        plan_name: string;
        status: LocalSubscriptionStatus;
        amount_cents: number;
        expires_at: string;
        renewals_enabled: boolean;
        notes: string | null;
      };
      const nowIso = new Date().toISOString();
      sub = await saveSubscriptionRow({
        user_id: userId,
        plan_id: pending.plan_id,
        plan_name: pending.plan_name,
        status: pending.status,
        amount_cents: pending.amount_cents,
        expires_at: pending.expires_at,
        paid_until: pending.expires_at,
        last_payment_at: nowIso,
        renewals_enabled: pending.renewals_enabled !== false,
        notes: pending.notes,
        created_at: profile?.created_at ?? nowIso,
        updated_at: nowIso,
      });
      await supabaseAdmin
        .from("profiles")
        .update({
          ...(pending.phone ? { phone: pending.phone } : {}),
          phone_verified_at: profile?.phone_verified_at ?? nowIso,
        })
        .eq("id", userId);
      await dbAny()
        .from("app_pending_subscriptions")
        .update({ claimed_user_id: userId, claimed_at: nowIso, updated_at: nowIso } as never)
        .eq("email", userEmail);
    }
  }

  if (!sub && profile) {
    const migrated = deriveFromLegacyProfile(profile);
    if (migrated) {
      sub = await saveSubscriptionRow(migrated);
    }
  }

  if (!sub) {
    if (!profile?.phone_verified_at) {
      return {
        valid: false,
        allowed: false,
        status: "phone_required",
        expires_at: null,
        message: "",
        token: null,
        offline: false,
        trial: false,
        needsPhone: true,
        phoneVerified: false,
        renewals_enabled: globalRenewals,
        global_renewals_enabled: globalRenewals,
        client_renewals_enabled: true,
        model: "direct",
        scope: "app",
      };
    }

    // Provision local 3-day free trial automatically once WhatsApp is confirmed.
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
    const createdAt = authUser.user?.created_at ?? profile.created_at ?? new Date().toISOString();
    const trialEnds = new Date(Date.now() + TRIAL_MS).toISOString();
    sub = await saveSubscriptionRow({
      user_id: userId,
      plan_id: "trial",
      plan_name: PLANS.trial.fullName,
      status: "trial",
      amount_cents: 0,
      expires_at: trialEnds,
      paid_until: null,
      last_payment_at: null,
      renewals_enabled: true,
      notes: null,
      created_at: createdAt,
      updated_at: new Date().toISOString(),
    });
  }

  const createdAt = profile?.created_at ?? sub.created_at;
  return evaluateSubscriptionAccess(sub, globalRenewals, createdAt);
}

/** Checks both global and per-client renewal toggles before allowing Pix generation. */
export async function assertClientRenewalsAllowed(userId: string): Promise<LocalSubscriptionRow | null> {
  const globalEnabled = await readRenewalsEnabled();
  if (!globalEnabled) throw new Error(RENEWALS_DISABLED);
  const { row } = await readSubscriptionRow(userId);
  if (row && row.renewals_enabled === false) {
    throw new Error("As renovações estão desativadas para sua conta. Fale com o administrador.");
  }
  return row;
}

/** Lists all subscribers for the Owner admin panel (non-destructive merge of profiles + app_subscriptions). */
export async function listAllLocalSubscriptions() {
  const globalRenewalsEnabled = await readRenewalsEnabled();
  const [profilesRes, subsRes, rolesRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, email, phone, phone_verified_at, trial_ends_at, paid_until, plan_status, license_token, license_cache, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    dbAny().from("app_subscriptions").select("*").limit(2000),
    supabaseAdmin.from("user_roles").select("user_id, role"),
  ]);

  if (profilesRes.error) throw new Error("Não foi possível carregar os clientes.");

  const subMap = new Map<string, LocalSubscriptionRow>();
  if (!subsRes.error && Array.isArray(subsRes.data)) {
    for (const s of subsRes.data as LocalSubscriptionRow[]) {
      subMap.set(s.user_id, s);
    }
  } else if (isMissingTableError(subsRes.error)) {
    const storeSubs = await supabaseAdmin
      .from("user_store")
      .select("user_id, value")
      .eq("key", FALLBACK_SUB_KEY)
      .limit(2000);
    if (!storeSubs.error && Array.isArray(storeSubs.data)) {
      for (const item of storeSubs.data) {
        if (item.value && typeof item.value === "object") {
          subMap.set(item.user_id, item.value as unknown as LocalSubscriptionRow);
        }
      }
    }
  }

  const ownerIds = new Set(
    (rolesRes.data ?? []).filter((r) => r.role === "owner" || r.role === "master").map((r) => r.user_id),
  );

  const now = new Date();
  const rows = (profilesRes.data ?? []).map((p) => {
    const stored = subMap.get(p.id) ?? deriveFromLegacyProfile(p, now);
    const planId: PlanId = stored?.plan_id ?? "trial";
    const plan = planById(planId) ?? PLANS.trial;
    const expiresAt = stored?.expires_at ?? p.paid_until ?? p.trial_ends_at ?? null;
    const rawStatus: LocalSubscriptionStatus = stored?.status ?? (expiresAt && Date.parse(expiresAt) <= +now ? "expired" : "pending");
    const effectiveStatus: LocalSubscriptionStatus =
      rawStatus === "blocked"
        ? "blocked"
        : expiresAt && Date.parse(expiresAt) <= +now && rawStatus !== "pending"
          ? "expired"
          : rawStatus;

    return {
      userId: p.id,
      email: p.email ?? "Sem e-mail",
      phone: p.phone ?? null,
      phoneVerified: Boolean(p.phone_verified_at),
      isOwner: ownerIds.has(p.id),
      planId,
      planName: stored?.plan_name ?? plan.fullName,
      status: effectiveStatus,
      amountCents: stored?.amount_cents ?? plan.priceCents,
      expiresAt,
      paidUntil: stored?.paid_until ?? p.paid_until ?? null,
      lastPaymentAt: stored?.last_payment_at ?? null,
      renewalsEnabled: stored?.renewals_enabled !== false,
      notes: stored?.notes ?? null,
      createdAt: p.created_at,
    };
  });

  return { globalRenewalsEnabled, rows };
}

/** Owner action: update a client's plan, status, expiration, amount, or renewal switch. */
export async function adminUpdateClientSubscription(input: {
  userId: string;
  planId: PlanId;
  status: LocalSubscriptionStatus;
  expiresAt: string | null;
  amountCents?: number;
  renewalsEnabled: boolean;
  notes?: string | null;
}): Promise<LocalSubscriptionRow> {
  const existing = (await readSubscriptionRow(input.userId)).row;
  const plan = planById(input.planId) ?? PLANS.start;
  const now = new Date().toISOString();
  const isPaid = input.planId !== "trial" && input.status === "active";
  return saveSubscriptionRow({
    user_id: input.userId,
    plan_id: plan.id,
    plan_name: plan.fullName,
    status: input.status,
    amount_cents: typeof input.amountCents === "number" ? Math.max(0, Math.round(input.amountCents)) : plan.priceCents,
    expires_at: input.expiresAt,
    paid_until: isPaid ? input.expiresAt : existing?.paid_until ?? null,
    last_payment_at: existing?.last_payment_at ?? null,
    renewals_enabled: input.renewalsEnabled,
    notes: input.notes ?? existing?.notes ?? null,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  });
}

/** Owner action: renew (+30d) or extend (+N days) a client's subscription. */
export async function adminExtendClientSubscription(input: {
  userId: string;
  days: number;
  planId?: PlanId;
  markPaid?: boolean;
}): Promise<LocalSubscriptionRow> {
  const existing = (await readSubscriptionRow(input.userId)).row;
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("id, trial_ends_at, paid_until, plan_status, license_token, license_cache, created_at")
    .eq("id", input.userId)
    .maybeSingle();
  const current = existing ?? (profile ? deriveFromLegacyProfile(profile) : null);

  const now = Date.now();
  const currentExpiry = current?.expires_at ? Date.parse(current.expires_at) : NaN;
  const baseMs = Number.isFinite(currentExpiry) && currentExpiry > now ? currentExpiry : now;
  const nextExpiresAt = new Date(baseMs + input.days * DAY_MS).toISOString();

  const chosenPlanId: PlanId = input.planId ?? (current?.plan_id && current.plan_id !== "trial" ? current.plan_id : "start");
  const plan = planById(chosenPlanId) ?? PLANS.start;
  const nowIso = new Date(now).toISOString();

  return saveSubscriptionRow({
    user_id: input.userId,
    plan_id: plan.id,
    plan_name: plan.fullName,
    status: plan.id === "trial" ? "trial" : "active",
    amount_cents: current && current.plan_id === plan.id && current.amount_cents > 0 ? current.amount_cents : plan.priceCents,
    expires_at: nextExpiresAt,
    paid_until: plan.id === "trial" ? current?.paid_until ?? null : nextExpiresAt,
    last_payment_at: input.markPaid ? nowIso : current?.last_payment_at ?? null,
    renewals_enabled: current?.renewals_enabled !== false,
    notes: current?.notes ?? null,
    created_at: current?.created_at ?? nowIso,
    updated_at: nowIso,
  });
}

// ============================================================================
// Payment persistence & idempotent settlement (FastDePix)
// ============================================================================

async function readFallbackPayments(userId: string): Promise<LocalPaymentRow[]> {
  const res = await supabaseAdmin
    .from("user_store")
    .select("value")
    .eq("user_id", userId)
    .eq("key", FALLBACK_PAYMENTS_KEY)
    .maybeSingle();
  if (res.error || !Array.isArray(res.data?.value)) return [];
  return res.data.value as unknown as LocalPaymentRow[];
}

async function writeFallbackPayments(userId: string, rows: LocalPaymentRow[]) {
  const trimmed = rows.slice(0, 25);
  const res = await supabaseAdmin.from("user_store").upsert(
    { user_id: userId, key: FALLBACK_PAYMENTS_KEY, value: trimmed as never, updated_at: new Date().toISOString() },
    { onConflict: "user_id,key" },
  );
  if (res.error) throw new Error("Não foi possível registrar o pedido Pix.");
}

export async function createLocalPaymentOrder(order: Omit<LocalPaymentRow, "created_at" | "updated_at">): Promise<LocalPaymentRow> {
  const now = new Date().toISOString();
  const full: LocalPaymentRow = { ...order, created_at: now, updated_at: now };

  const res = await dbAny()
    .from("app_subscription_payments")
    .insert(full as never)
    .select("*")
    .single();

  if (!res.error && res.data) return res.data as LocalPaymentRow;
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível salvar a cobrança Pix.");
  }

  const list = await readFallbackPayments(full.user_id);
  const filtered = list.filter((x) => x.id !== full.id && (!full.request_id || x.request_id !== full.request_id));
  await writeFallbackPayments(full.user_id, [full, ...filtered]);
  return full;
}

export async function findLocalPaymentById(orderId: string, userId?: string): Promise<LocalPaymentRow | null> {
  let q = dbAny().from("app_subscription_payments").select("*").eq("id", orderId);
  if (userId) q = q.eq("user_id", userId);
  const res = await q.maybeSingle();
  if (!res.error) return (res.data as LocalPaymentRow | null) ?? null;
  if (!isMissingTableError(res.error)) throw new Error("Não foi possível consultar a cobrança Pix.");

  if (userId) {
    const list = await readFallbackPayments(userId);
    return list.find((x) => x.id === orderId) ?? null;
  }
  const all = await supabaseAdmin.from("user_store").select("user_id, value").eq("key", FALLBACK_PAYMENTS_KEY).limit(500);
  if (all.error || !all.data) return null;
  for (const row of all.data) {
    if (!Array.isArray(row.value)) continue;
    const hit = (row.value as unknown as LocalPaymentRow[]).find((x) => x.id === orderId);
    if (hit) return hit;
  }
  return null;
}

export async function findLocalPaymentByProviderTxId(providerTxId: string): Promise<LocalPaymentRow | null> {
  const res = await dbAny()
    .from("app_subscription_payments")
    .select("*")
    .eq("provider_tx_id", providerTxId)
    .maybeSingle();
  if (!res.error) return (res.data as LocalPaymentRow | null) ?? null;
  if (!isMissingTableError(res.error)) throw new Error("Não foi possível consultar a transação Pix.");

  const all = await supabaseAdmin.from("user_store").select("user_id, value").eq("key", FALLBACK_PAYMENTS_KEY).limit(500);
  if (all.error || !all.data) return null;
  for (const row of all.data) {
    if (!Array.isArray(row.value)) continue;
    const hit = (row.value as unknown as LocalPaymentRow[]).find((x) => String(x.provider_tx_id) === String(providerTxId));
    if (hit) return hit;
  }
  return null;
}

export async function findLatestPendingPaymentForUser(userId: string): Promise<LocalPaymentRow | null> {
  const res = await dbAny()
    .from("app_subscription_payments")
    .select("*")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!res.error) {
    const row = (res.data as LocalPaymentRow | null) ?? null;
    if (!row) return null;
    if (row.expires_at && Date.parse(row.expires_at) <= Date.now()) return null;
    return row;
  }
  if (!isMissingTableError(res.error)) return null;

  const list = await readFallbackPayments(userId);
  return list.find((x) => x.status === "pending" && (!x.expires_at || Date.parse(x.expires_at) > Date.now())) ?? null;
}

export async function updateLocalPaymentOrder(
  order: LocalPaymentRow,
  patch: Partial<Pick<LocalPaymentRow, "status" | "paid_at" | "settled_at" | "end_to_end_id">>,
): Promise<LocalPaymentRow> {
  const now = new Date().toISOString();
  const next: LocalPaymentRow = { ...order, ...patch, updated_at: now };

  const res = await dbAny()
    .from("app_subscription_payments")
    .update({ ...patch, updated_at: now } as never)
    .eq("id", order.id)
    .select("*")
    .single();

  if (!res.error && res.data) return res.data as LocalPaymentRow;
  if (!isMissingTableError(res.error)) {
    throw new Error("Não foi possível atualizar o pedido Pix.");
  }

  const list = await readFallbackPayments(order.user_id);
  const updated = list.map((x) => (x.id === order.id ? next : x));
  await writeFallbackPayments(order.user_id, updated);
  return next;
}

/**
 * Idempotently settles a verified paid Pix order:
 * - Never credits twice (checks `settled_at` atomically on the DB table when available).
 * - Extends the subscriber's expiration by 30 days from max(now, current expires_at).
 */
export async function settleVerifiedSubscriptionPayment(
  order: LocalPaymentRow,
  endToEndId?: string | null,
): Promise<{ order: LocalPaymentRow; settledNow: boolean }> {
  if (order.settled_at || order.status === "paid") {
    return { order, settledNow: false };
  }

  const nowIso = new Date().toISOString();

  // Optimistic atomic claim when app_subscription_payments exists: only settles if settled_at IS NULL.
  const claim = await dbAny()
    .from("app_subscription_payments")
    .update({
      status: "paid",
      paid_at: order.paid_at ?? nowIso,
      settled_at: nowIso,
      ...(endToEndId ? { end_to_end_id: endToEndId } : {}),
      updated_at: nowIso,
    } as never)
    .eq("id", order.id)
    .is("settled_at", null)
    .select("*")
    .maybeSingle();

  let updatedOrder: LocalPaymentRow;
  if (!claim.error) {
    if (!claim.data) {
      // Another concurrent webhook/poll already settled this order.
      const fresh = await findLocalPaymentById(order.id, order.user_id);
      return { order: fresh ?? order, settledNow: false };
    }
    updatedOrder = claim.data as LocalPaymentRow;
  } else if (isMissingTableError(claim.error)) {
    // Re-read inside fallback store to avoid duplicate settlement.
    const fresh = await findLocalPaymentById(order.id, order.user_id);
    if (!fresh || fresh.settled_at || fresh.status === "paid") {
      return { order: fresh ?? order, settledNow: false };
    }
    updatedOrder = await updateLocalPaymentOrder(fresh, {
      status: "paid",
      paid_at: fresh.paid_at ?? nowIso,
      settled_at: nowIso,
      ...(endToEndId ? { end_to_end_id: endToEndId } : {}),
    });
  } else {
    throw new Error("Não foi possível concluir a confirmação do pagamento.");
  }

  const planId: PaidPlanId = isPaidPlanId(updatedOrder.plan_id) ? updatedOrder.plan_id : "start";
  await adminExtendClientSubscription({
    userId: updatedOrder.user_id,
    days: 30,
    planId,
    markPaid: true,
  });

  // Best-effort confirmation message on WhatsApp (never fails payment settlement).
  try {
    const { triggerPaymentConfirmationWhatsApp } = await import("./whatsapp-billing.server");
    await triggerPaymentConfirmationWhatsApp(updatedOrder.user_id);
  } catch (err) {
    console.warn("Best-effort WhatsApp payment confirmation error:", err instanceof Error ? err.message : err);
  }

  return { order: updatedOrder, settledNow: true };
}

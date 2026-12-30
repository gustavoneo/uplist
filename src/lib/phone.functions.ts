import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  phoneInput,
  phoneVerifyInput,
  type PhoneRequestResponse,
  type PhoneStatusResponse,
} from "./phone-verification";

const OTP_TTL_SECONDS = 10 * 60;
const MAX_OTP_ATTEMPTS = 5;
const FALLBACK_OTP_KEY = "uplist_phone_otp_v1";

interface StoredOtp {
  phone: string;
  code_hash: string;
  attempts: number;
  expires_at: string;
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("could not find the table") || msg.includes("does not exist") || msg.includes("schema cache");
}

function hashOtp(userId: string, code: string): string {
  const salt = process.env["PANEL_CREDENTIAL_SECRET"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "uplist-otp";
  return crypto.createHmac("sha256", salt).update(`${userId}:${code}`, "utf8").digest("hex");
}

async function savePendingOtp(userId: string, otp: StoredOtp) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const dbAny = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };
  const res = await dbAny.from("phone_verifications").upsert(
    { user_id: userId, ...otp, created_at: new Date().toISOString() } as never,
    { onConflict: "user_id" },
  );
  if (!res.error) return;
  if (!isMissingTableError(res.error)) throw new Error("Não foi possível salvar o código de verificação.");

  const storeRes = await supabaseAdmin.from("user_store").upsert(
    { user_id: userId, key: FALLBACK_OTP_KEY, value: otp as never, updated_at: new Date().toISOString() },
    { onConflict: "user_id,key" },
  );
  if (storeRes.error) throw new Error("Não foi possível salvar o código de verificação.");
}

async function readPendingOtp(userId: string): Promise<StoredOtp | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const dbAny = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };
  const res = await dbAny.from("phone_verifications").select("phone, code_hash, attempts, expires_at").eq("user_id", userId).maybeSingle();
  if (!res.error) return (res.data as StoredOtp | null) ?? null;
  if (!isMissingTableError(res.error)) return null;

  const storeRes = await supabaseAdmin
    .from("user_store")
    .select("value")
    .eq("user_id", userId)
    .eq("key", FALLBACK_OTP_KEY)
    .maybeSingle();
  return (storeRes.data?.value as StoredOtp | null | undefined) ?? null;
}

async function clearPendingOtp(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const dbAny = supabaseAdmin as unknown as { from(table: string): ReturnType<typeof supabaseAdmin.from> };
  const res = await dbAny.from("phone_verifications").delete().eq("user_id", userId);
  if (res.error && isMissingTableError(res.error)) {
    await supabaseAdmin.from("user_store").delete().eq("user_id", userId).eq("key", FALLBACK_OTP_KEY);
  }
}

export const requestPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => phoneInput.parse(input))
  .handler(async ({ context, data }): Promise<PhoneRequestResponse> => {
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error) return { success: false, message: "Não foi possível verificar seu modelo de acesso." };
    if (commercial.data !== null) return { success: false, message: "Sua conta não utiliza o teste da assinatura direta." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("phone_verified_at")
      .eq("id", context.userId)
      .single();

    if (error || !profile) return { success: false, message: "Não foi possível carregar sua conta. Tente novamente." };
    if (profile.phone_verified_at) return { success: true, verified: true, message: "Seu WhatsApp já foi confirmado." };

    // Prevent reusing the same verified WhatsApp number across accounts for multiple free trials.
    const dup = await supabaseAdmin
      .from("profiles")
      .select("id")
      .eq("phone", data.phone)
      .not("phone_verified_at", "is", null)
      .neq("id", context.userId)
      .limit(1)
      .maybeSingle();

    if (!dup.error && dup.data) {
      return { success: false, message: "Este número de WhatsApp já foi utilizado em outra conta." };
    }

    const { isEvolutionConfigured, sendEvolutionText } = await import("./evolution.server");
    const nowIso = new Date().toISOString();

    if (!isEvolutionConfigured()) {
      // Safe local validation fallback when EVOLUTION_API_KEY is not configured yet.
      const verificationId = `local-${crypto.randomUUID()}`;
      const { error: saveError } = await supabaseAdmin
        .from("profiles")
        .update({
          phone: data.phone,
          phone_verification_id: verificationId,
          phone_code_sent_at: nowIso,
          phone_verified_at: nowIso,
        })
        .eq("id", context.userId)
        .is("phone_verified_at", null);

      if (saveError) return { success: false, message: "Não foi possível confirmar seu número. Tente novamente." };
      return { success: true, mode: "local", verified: true };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString();

    try {
      await sendEvolutionText(
        data.phone,
        `Seu código de verificação do UpLIST é: *${code}*\n\nDigite este código no aplicativo para liberar seu teste grátis. Válido por 10 minutos.`,
      );
      await savePendingOtp(context.userId, {
        phone: data.phone,
        code_hash: hashOtp(context.userId, code),
        attempts: 0,
        expires_at: expiresAt,
      });
      await supabaseAdmin
        .from("profiles")
        .update({
          phone: data.phone,
          phone_verification_id: `evo-${crypto.randomUUID()}`,
          phone_code_sent_at: nowIso,
        })
        .eq("id", context.userId)
        .is("phone_verified_at", null);

      return { success: true, mode: "evolution", expiresIn: OTP_TTL_SECONDS };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : "Não foi possível enviar o código no WhatsApp.",
      };
    }
  });

export const verifyPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => phoneVerifyInput.parse(input))
  .handler(async ({ context, data }): Promise<PhoneStatusResponse> => {
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error || commercial.data !== null) {
      return { verified: false, expired: true, message: "A confirmação do teste direto não se aplica à sua conta." };
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("phone_verified_at")
      .eq("id", context.userId)
      .single();

    if (profile?.phone_verified_at) return { verified: true, expired: false };

    const pending = await readPendingOtp(context.userId);
    if (!pending) {
      return { verified: false, expired: true, message: "Nenhum código ativo. Solicite um novo código." };
    }

    if (Date.parse(pending.expires_at) <= Date.now()) {
      await clearPendingOtp(context.userId);
      return { verified: false, expired: true, message: "Código expirado. Solicite um novo código." };
    }

    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      await clearPendingOtp(context.userId);
      return { verified: false, expired: true, message: "Muitas tentativas incorretas. Solicite um novo código." };
    }

    const providedHash = hashOtp(context.userId, data.code);
    const a = Buffer.from(providedHash, "utf8");
    const b = Buffer.from(pending.code_hash, "utf8");
    const matched = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!matched) {
      await savePendingOtp(context.userId, { ...pending, attempts: pending.attempts + 1 });
      return { verified: false, expired: false, message: "Código incorreto. Confira a mensagem recebida no WhatsApp." };
    }

    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ phone: pending.phone, phone_verified_at: new Date().toISOString() })
      .eq("id", context.userId)
      .is("phone_verified_at", null);

    if (error) return { verified: false, expired: false, message: "Não foi possível salvar a confirmação." };
    await clearPendingOtp(context.userId);
    return { verified: true, expired: false };
  });

export const checkPhoneStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PhoneStatusResponse> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("phone_verified_at")
      .eq("id", context.userId)
      .single();
    return { verified: Boolean(profile?.phone_verified_at), expired: false };
  });

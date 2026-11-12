import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { codeInput, phoneInput, PHONE_RESEND_MS, type PhoneResponse } from "./phone-verification";
import { centralRequest, centralMessage } from "./central.server";

export const sendPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => phoneInput.parse(input))
  .handler(async ({ context, data }): Promise<PhoneResponse> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin.from("profiles").select("email, license_token, phone_verified_at, phone_code_sent_at").eq("id", context.userId).single();
    if (error || !profile) return { success: false, message: "Não foi possível carregar sua conta. Tente novamente." };
    if (profile.license_token || profile.phone_verified_at) return { success: false, message: "Seu WhatsApp já foi confirmado." };
    const sentAt = new Date().toISOString();
    const retryAt = new Date(Date.parse(sentAt) + PHONE_RESEND_MS).toISOString();
    // Atomic cooldown reservation prevents simultaneous requests from sending twice.
    const { data: reserved, error: reserveError } = await supabaseAdmin.from("profiles")
      .update({ phone_code_sent_at: sentAt })
      .eq("id", context.userId)
      .is("phone_verified_at", null).is("license_token", null)
      .or(`phone_code_sent_at.is.null,phone_code_sent_at.lte.${new Date(Date.parse(sentAt) - PHONE_RESEND_MS).toISOString()}`)
      .select("id").maybeSingle();
    if (reserveError) return { success: false, message: "Não foi possível enviar o código. Tente novamente." };
    if (!reserved) return { success: false, message: "Aguarde 1 minuto para reenviar o código.", retryAt: profile.phone_code_sent_at ? new Date(Date.parse(profile.phone_code_sent_at) + PHONE_RESEND_MS).toISOString() : retryAt };
    try {
      const email = (context.claims as { email?: string }).email;
      if (!email) return { success: false, message: "Sua conta não possui um e-mail confirmado.", retryAt };
      const result = await centralRequest("phone/send-code", { phone: data.phone, email });
      if (!result.ok || result.data["success"] !== true || typeof result.data["verification_id"] !== "string") {
        return { success: false, message: centralMessage(result.data, result.status === 409 ? "Este número já está cadastrado em outra conta" : "Não foi possível enviar o código."), retryAt };
      }
      const { data: saved, error: saveError } = await supabaseAdmin.from("profiles").update({ phone: data.phone, phone_verification_id: result.data["verification_id"] }).eq("id", context.userId).eq("phone_code_sent_at", sentAt).is("phone_verified_at", null).select("id").maybeSingle();
      if (saveError || !saved) return { success: false, message: "Não foi possível salvar a confirmação. Tente novamente.", retryAt };
      return { success: true, retryAt };
    } catch {
      return { success: false, message: "Não foi possível enviar o código. Tente novamente.", retryAt };
    }
  });

export const verifyPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => codeInput.parse(input))
  .handler(async ({ context, data }): Promise<PhoneResponse> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin.from("profiles").select("phone_verification_id, phone_verified_at, phone, phone_code_sent_at").eq("id", context.userId).single();
    if (error || !profile) return { success: false, message: "Não foi possível carregar sua conta." };
    if (profile.phone_verified_at && profile.phone) return { success: true, phone: profile.phone };
    if (!profile.phone_verification_id) return { success: false, message: "Envie um código para confirmar seu WhatsApp." };
    try {
      const result = await centralRequest("phone/verify-code", { verification_id: profile.phone_verification_id, code: data.code });
      if (!result.ok || result.data["success"] !== true || typeof result.data["phone"] !== "string") {
        return { success: false, message: centralMessage(result.data, "Não foi possível confirmar o código.") };
      }
      const { data: saved, error: saveError } = await supabaseAdmin.from("profiles").update({ phone: result.data["phone"], phone_verified_at: new Date().toISOString() })
        .eq("id", context.userId).eq("phone_verification_id", profile.phone_verification_id).eq("phone_code_sent_at", profile.phone_code_sent_at ?? "").select("id").maybeSingle();
      if (saveError || !saved) return { success: false, message: "Não foi possível salvar a confirmação. Tente novamente." };
      return { success: true, phone: result.data["phone"] };
    } catch {
      return { success: false, message: "Não foi possível confirmar o código. Tente novamente." };
    }
  });
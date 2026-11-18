import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { phoneCodeLink, phoneInput, type PhoneRequestResponse, type PhoneStatusResponse } from "./phone-verification";
import { centralRequest, centralMessage } from "./central.server";

// Reverse confirmation: Central issues a code that the customer sends from their own WhatsApp.
export const requestPhoneCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => phoneInput.parse(input))
  .handler(async ({ context, data }): Promise<PhoneRequestResponse> => {
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error) return { success: false, message: "Não foi possível verificar seu modelo de acesso." };
    if (commercial.data !== null) return { success: false, message: "Sua conta não utiliza o teste da assinatura direta." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin.from("profiles").select("license_token, phone_verified_at").eq("id", context.userId).single();
    if (error || !profile) return { success: false, message: "Não foi possível carregar sua conta. Tente novamente." };
    if (profile.license_token || profile.phone_verified_at) return { success: false, message: "Seu WhatsApp já foi confirmado." };
    const email = (context.claims as { email?: string }).email;
    if (!email) return { success: false, message: "Sua conta não possui um e-mail confirmado." };
    try {
      const result = await centralRequest("phone/request-code", { phone: data.phone, email });
      if (result.data["code"] === "phone_incomplete") return { success: false, message: centralMessage(result.data, "Número incompleto, confira os dígitos") };
      if (result.status === 409) return { success: false, message: "Este número já está cadastrado em outra conta." };
      const d = result.data;
      if (!result.ok || typeof d["verification_id"] !== "string" || typeof d["code"] !== "string" || typeof d["wa_link"] !== "string") {
        return { success: false, message: centralMessage(d, "Não foi possível gerar o código.") };
      }
      const waLink = phoneCodeLink(d["wa_link"], d["code"]);
      const { error: saveError } = await supabaseAdmin.from("profiles")
        .update({ phone: data.phone, phone_verification_id: d["verification_id"], phone_code_sent_at: new Date().toISOString() })
        .eq("id", context.userId).is("phone_verified_at", null);
      if (saveError) return { success: false, message: "Não foi possível salvar a confirmação. Tente novamente." };
      return { success: true, code: d["code"], waLink, ...(typeof d["expires_in"] === "number" ? { expiresIn: d["expires_in"] } : {}) };
    } catch {
      return { success: false, message: "Não foi possível gerar o código. Tente novamente." };
    }
  });

export const checkPhoneStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PhoneStatusResponse> => {
    const commercial = await context.supabase.rpc("uplist_commercial_license");
    if (commercial.error || commercial.data !== null) return { verified: false, expired: true, message: "A confirmação do teste direto não se aplica à sua conta." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin.from("profiles").select("phone_verification_id, phone_verified_at").eq("id", context.userId).single();
    if (profile?.phone_verified_at) return { verified: true, expired: false };
    if (!profile?.phone_verification_id) return { verified: false, expired: true };
    const id = profile.phone_verification_id;
    try {
      const result = await centralRequest(`phone/status?verification_id=${encodeURIComponent(id)}`, undefined, "GET");
      if (result.data["verified"] === true) {
        const phone = typeof result.data["phone"] === "string" ? { phone: result.data["phone"] } : {};
        const { error } = await supabaseAdmin.from("profiles").update({ ...phone, phone_verified_at: new Date().toISOString() })
          .eq("id", context.userId).eq("phone_verification_id", id);
        if (error) return { verified: false, expired: false, message: "Não foi possível salvar a confirmação." };
        return { verified: true, expired: false };
      }
      return { verified: false, expired: result.data["expired"] === true };
    } catch {
      return { verified: false, expired: false };
    }
  });

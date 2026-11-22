import { notifyNewSignup } from "@/lib/ntfy.functions";
import { useState } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { maskVerificationPhone, phoneInput, PHONE_INCOMPLETE_MESSAGE } from "@/lib/phone-verification";

export function ContactPhoneGate({ onDone }: { onDone: () => Promise<unknown> }) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const valid = phoneInput.safeParse({ phone }).success;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!valid) { setMessage(PHONE_INCOMPLETE_MESSAGE); return; }
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("reseller_set_own_contact_phone", { _phone: phone });
    if (!error) {
      const { data: u } = await supabase.auth.getUser();
      if (u.user) void notifyNewSignup({ data: { userId: u.user.id } }).catch(() => undefined);
    }
    if (error) { setMessage(error.message || "Não foi possível salvar. Tente novamente."); setBusy(false); return; }
    await onDone();
    setBusy(false);
  }
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={save} className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-lg">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary"><Smartphone className="h-6 w-6" /></div>
        <h1 className="text-center text-2xl font-bold">Informe seu WhatsApp</h1>
        <p className="text-center text-sm text-muted-foreground">Para continuar, informe seu WhatsApp com DDD. Seu Master usará esse número para contato.</p>
        <Input inputMode="tel" autoFocus placeholder="(11) 91234-5678" value={phone} onChange={(e) => setPhone(maskVerificationPhone(e.target.value))} aria-label="WhatsApp com DDD" />
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <Button type="submit" className="w-full" disabled={busy || !valid}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Continuar</Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
      </form>
    </div>
  );
}

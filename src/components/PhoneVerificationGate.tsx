import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { sendPhoneCode, verifyPhoneCode } from "@/lib/phone.functions";
import { codeInput, phoneInput, resendSeconds } from "@/lib/phone-verification";
import { formatPhone } from "@/lib/iptv";

export function PhoneVerificationGate({ onDone, verified = false, provisionMessage = "" }: { onDone: () => Promise<unknown>; verified?: boolean; provisionMessage?: string }) {
  const send = useServerFn(sendPhoneCode);
  const verify = useServerFn(verifyPhoneCode);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [confirmed, setConfirmed] = useState(verified);
  const [retryAt, setRetryAt] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { if (verified) setConfirmed(true); }, [verified]);
  const remaining = resendSeconds(retryAt, now);

  async function sendCode() {
    const parsed = phoneInput.safeParse({ phone });
    if (!parsed.success) { setMessage("Informe o WhatsApp com DDD."); return; }
    setBusy(true); setMessage("");
    try {
      const result = await send({ data: parsed.data });
      if (result.retryAt) { setRetryAt(result.retryAt); setNow(Date.now()); }
      if (result.success) { setSent(true); setCode(""); }
      else setMessage(result.message ?? "Não foi possível enviar o código.");
    } catch { setMessage("Não foi possível enviar o código. Tente novamente."); }
    finally { setBusy(false); }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!sent && !confirmed) { await sendCode(); return; }
    if (!confirmed && !codeInput.safeParse({ code }).success) { setMessage("Informe o código de 6 dígitos."); return; }
    setBusy(true); setMessage("");
    try {
      if (!confirmed) {
        const result = await verify({ data: { code } });
        if (!result.success) { setMessage(result.message ?? "Não foi possível confirmar o código."); return; }
        setConfirmed(true);
      }
      await onDone();
    } catch { setMessage("Não foi possível continuar. Tente novamente."); }
    finally { setBusy(false); }
  }

  return <div className="grid min-h-screen place-items-center bg-background p-4">
    <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 text-center shadow-lg">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-primary/10 text-primary"><Phone className="h-6 w-6" /></div>
      <h1 className="text-2xl font-extrabold">{confirmed ? "WhatsApp confirmado" : "Confirme seu WhatsApp"}</h1>
      {!confirmed && <>
        <label className="block space-y-2 text-left text-sm font-medium">WhatsApp com DDD
          <Input type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={16} placeholder="(11)98765-4321" value={phone} disabled={busy || sent} onChange={(e) => setPhone(formatPhone(e.target.value))} />
        </label>
        {sent && <label className="block space-y-2 text-left text-sm font-medium">Código de 6 dígitos
          <Input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} disabled={busy} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>}
      </>}
      {(message || provisionMessage) && <p role="alert" className="text-sm text-destructive">{message || provisionMessage}</p>}
      <Button type="submit" className="w-full" disabled={busy || (!sent && !confirmed && remaining > 0)}>{busy ? "Aguarde…" : confirmed ? "Tentar ativar teste" : sent ? "Confirmar" : "Enviar código no WhatsApp"}</Button>
      {!confirmed && remaining > 0 && <p role="status" className="text-sm text-muted-foreground">Reenviar em {remaining}s</p>}
      {sent && !confirmed && <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="link" disabled={busy || remaining > 0} onClick={sendCode}>Reenviar código</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSent(false); setCode(""); setMessage(""); }}>Alterar número</Button>
      </div>}
      <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => supabase.auth.signOut()}>Sair</Button>
    </form>
  </div>;
}
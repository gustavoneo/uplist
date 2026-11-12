import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { checkPhoneStatus, requestPhoneCode } from "@/lib/phone.functions";
import { phoneInput, PHONE_POLL_MS } from "@/lib/phone-verification";
import { formatPhone } from "@/lib/iptv";

type Pending = { code: string; waLink: string };

export function PhoneVerificationGate({ onDone, verified = false, provisionMessage = "" }: { onDone: () => Promise<unknown>; verified?: boolean; provisionMessage?: string }) {
  const request = useServerFn(requestPhoneCode);
  const status = useServerFn(checkPhoneStatus);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [expired, setExpired] = useState(false);
  const [confirmed, setConfirmed] = useState(verified);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => { if (verified) setConfirmed(true); }, [verified]);

  useEffect(() => {
    if (!pending || expired || confirmed) return;
    let stop = false; let running = false;
    const tick = async () => {
      if (running || stop) return; running = true;
      try {
        const r = await status();
        if (stop) return;
        if (r.verified) { setConfirmed(true); await done.current(); }
        else if (r.expired) setExpired(true);
        else if (r.message) setMessage(r.message);
      } catch { /* keep polling */ } finally { running = false; }
    };
    const timer = setInterval(tick, PHONE_POLL_MS);
    return () => { stop = true; clearInterval(timer); };
  }, [pending, expired, confirmed, status]);

  async function generate(event?: React.FormEvent) {
    event?.preventDefault();
    const parsed = phoneInput.safeParse({ phone });
    if (!parsed.success) { setMessage("Informe o WhatsApp com DDD."); return; }
    setBusy(true); setMessage("");
    try {
      const r = await request({ data: parsed.data });
      if (r.success && r.code && r.waLink) { setPending({ code: r.code, waLink: r.waLink }); setExpired(false); }
      else setMessage(r.message ?? "Não foi possível gerar o código.");
    } catch { setMessage("Não foi possível gerar o código. Tente novamente."); }
    finally { setBusy(false); }
  }

  async function retry() {
    setBusy(true); setMessage("");
    try { await onDone(); } catch { setMessage("Não foi possível continuar. Tente novamente."); } finally { setBusy(false); }
  }

  return <div className="grid min-h-screen place-items-center bg-background p-4">
    <form onSubmit={generate} className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 text-center shadow-lg">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-primary/10 text-primary"><Phone className="h-6 w-6" /></div>
      <h1 className="text-2xl font-extrabold">{confirmed ? "WhatsApp confirmado" : "Confirme seu WhatsApp"}</h1>
      {!confirmed && !pending && <>
        <label className="block space-y-2 text-left text-sm font-medium">WhatsApp com DDD
          <Input type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={16} placeholder="(11)98765-4321" value={phone} disabled={busy} onChange={(e) => setPhone(formatPhone(e.target.value))} />
        </label>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Gerando código..." : "Continuar"}</Button>
      </>}
      {!confirmed && pending && <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Seu código de confirmação:</p>
        <div className="rounded-lg border-2 border-dashed border-primary bg-primary/5 px-4 py-3 font-mono text-3xl font-extrabold tracking-widest" aria-label="Código de confirmação">{pending.code}</div>
        {!expired ? <>
          <Button type="button" variant="success" size="lg" className="w-full" asChild>
            <a href={pending.waLink} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-5 w-5" /> Enviar código pelo WhatsApp</a>
          </Button>
          <p className="text-sm text-muted-foreground">Envie a mensagem pelo mesmo número que você informou.</p>
          <p className="flex items-center justify-center gap-2 text-sm font-medium" role="status"><Loader2 className="h-4 w-4 animate-spin" /> Aguardando sua mensagem...</p>
        </> : <>
          <p className="text-sm text-destructive">Este código expirou.</p>
          <Button type="button" className="w-full" disabled={busy} onClick={() => generate()}>Gerar novo código</Button>
        </>}
        <Button type="button" variant="ghost" size="sm" onClick={() => { setPending(null); setExpired(false); }}>Alterar número</Button>
      </div>}
      {confirmed && <Button type="button" className="w-full" disabled={busy} onClick={retry}>{busy ? "Ativando..." : "Tentar ativar teste"}</Button>}
      {(message || (confirmed && provisionMessage)) && <p className="text-sm text-destructive" role="alert">{message || provisionMessage}</p>}
      <Button type="button" variant="link" size="sm" onClick={() => supabase.auth.signOut()}>Sair</Button>
    </form>
  </div>;
}

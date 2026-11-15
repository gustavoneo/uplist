import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2, LogOut, MessageCircle, QrCode, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { checkPhoneStatus, requestPhoneCode } from "@/lib/phone.functions";
import { maskVerificationPhone, phoneInput, PHONE_INCOMPLETE_MESSAGE, PHONE_POLL_MS } from "@/lib/phone-verification";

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
  const phoneField = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);
  const phoneValid = phoneInput.safeParse({ phone }).success;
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
    if (submitting.current || confirmed || (pending && !expired)) return;
    const parsed = phoneInput.safeParse({ phone });
    if (!parsed.success) { setMessage(PHONE_INCOMPLETE_MESSAGE); return; }
    submitting.current = true;
    setBusy(true); setMessage("");
    try {
      const r = await request({ data: parsed.data });
      if (r.success && r.code && r.waLink) { setPending({ code: r.code, waLink: r.waLink }); setExpired(false); }
      else setMessage(r.message ?? "Não foi possível gerar o código.");
    } catch { setMessage("Não foi possível gerar o código. Tente novamente."); }
    finally { submitting.current = false; setBusy(false); }
  }

  async function retry() {
    setBusy(true); setMessage("");
    try { await onDone(); } catch { setMessage("Não foi possível continuar. Tente novamente."); } finally { setBusy(false); }
  }

  const step = confirmed ? 3 : pending ? 2 : 1;
  const steps = ["Seu número", "Enviar código", "Teste liberado"];

  return <div className="relative grid min-h-screen place-items-center overflow-hidden bg-background p-4">
    <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
    <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-success/15 blur-3xl" />
    <form onSubmit={generate} className={`relative w-full ${pending && !confirmed ? "max-w-3xl" : "max-w-md"} overflow-hidden rounded-2xl border bg-card/90 shadow-2xl backdrop-blur`}>
      <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-success" />
      <div className="space-y-6 p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"><Sparkles className="h-3.5 w-3.5" /> Teste grátis</span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><ShieldCheck className="h-3.5 w-3.5 text-success" /> Verificação segura</span>
        </div>
        <ol className="flex items-center gap-2" aria-label="Etapas do cadastro">
          {steps.map((label, idx) => { const n = idx + 1; const active = n <= step; return <li key={label} className="flex flex-1 items-center gap-2">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{n < step ? <CheckCircle2 className="h-4 w-4" /> : n}</span>
            <span className={`hidden text-xs font-medium sm:block ${active ? "text-foreground" : "text-muted-foreground"}`}>{label}</span>
            {n < steps.length && <span className={`h-px flex-1 ${n < step ? "bg-primary" : "bg-border"}`} />}
          </li>; })}
        </ol>

        {!confirmed && !pending && <div className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Confirme seu WhatsApp</h1>
            <p className="text-sm text-muted-foreground">Usamos seu número para proteger sua conta e liberar seu período de teste.</p>
          </div>
          <label className="block space-y-2 text-left text-sm font-medium">WhatsApp com DDD
            <div className="relative">
              <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input ref={phoneField} type="tel" inputMode="numeric" autoComplete="tel-national" required maxLength={15} placeholder="(XX) XXXXX-XXXX" aria-invalid={!phoneValid} aria-describedby={!phoneValid ? "phone-incomplete" : "phone-confirmation"} className="h-12 pl-10 text-lg" value={phone} disabled={busy} onChange={(e) => { setPhone(maskVerificationPhone(e.target.value)); setMessage(""); }} />
            </div>
          </label>
          {!phoneValid ? <p id="phone-incomplete" className="text-sm text-destructive">{PHONE_INCOMPLETE_MESSAGE}</p> : <p id="phone-confirmation" className="text-center text-lg font-bold text-primary">Confira seu WhatsApp: {phone}</p>}
          <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy || !phoneValid}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Gerando código...</> : "Gerar código"}</Button>
        </div>}

        {!confirmed && pending && <div className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Envie o código pelo WhatsApp</h1>
            <p className="text-sm text-muted-foreground">Envie a mensagem pelo mesmo número que você informou.</p>
          </div>
          {!expired ? <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col items-center gap-3 rounded-xl border bg-muted/40 p-5 text-center">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold"><QrCode className="h-4 w-4 text-primary" /> No computador? Use o celular</p>
              <div className="rounded-xl bg-card p-3 shadow-md ring-1 ring-border">
                <QRCodeSVG value={pending.waLink} size={184} level="M" marginSize={1} bgColor="#ffffff" fgColor="#111111" aria-label="QR code para enviar o código pelo WhatsApp" />
              </div>
              <p className="text-xs text-muted-foreground">Aponte a câmera do celular para o QR code. A mensagem já abre pronta, é só tocar em enviar.</p>
            </div>
            <div className="flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Seu código de confirmação</p>
                <div className="rounded-xl border-2 border-dashed border-primary/60 bg-primary/5 px-4 py-4 text-center font-mono text-3xl font-extrabold tracking-[0.3em]" aria-label="Código de confirmação">{pending.code}</div>
              </div>
              <Button type="button" variant="success" size="lg" className="h-12 w-full text-base" asChild>
                <a href={pending.waLink} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-5 w-5" /> Enviar código pelo WhatsApp</a>
              </Button>
              <div className="flex items-center gap-3 rounded-xl border bg-background/60 p-3" role="status">
                <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-success" /></span>
                <div className="text-left"><p className="text-sm font-semibold">Aguardando sua mensagem...</p><p className="text-xs text-muted-foreground">Esta tela avança sozinha assim que recebermos.</p></div>
              </div>
            </div>
          </div> : <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5 text-center">
            <p className="text-sm font-medium text-destructive">Este código expirou.</p>
            <Button type="button" size="lg" className="w-full" disabled={busy} onClick={() => generate()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Gerar novo código</Button>
          </div>}
          <div className="text-center"><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setPending(null); setExpired(false); setMessage(""); requestAnimationFrame(() => phoneField.current?.focus()); }}>Errei o número, corrigir</Button></div>
        </div>}

        {confirmed && <div className="space-y-5 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success/15 text-success"><CheckCircle2 className="h-9 w-9" /></div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">WhatsApp confirmado</h1>
            <p className="text-sm text-muted-foreground">Tudo certo! Estamos liberando seu acesso.</p>
          </div>
          <Button type="button" size="lg" className="h-12 w-full text-base" disabled={busy} onClick={retry}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Ativando...</> : "Tentar ativar teste"}</Button>
        </div>}

        {(message || (confirmed && provisionMessage)) && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-center text-sm text-destructive" role="alert">{message || provisionMessage}</p>}
        <div className="border-t pt-4 text-center">
          <Button type="button" variant="link" size="sm" className="text-muted-foreground" onClick={() => supabase.auth.signOut()}><LogOut className="h-3.5 w-3.5" /> Sair</Button>
        </div>
      </div>
    </form>
  </div>;
}

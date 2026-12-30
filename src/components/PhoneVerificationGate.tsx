import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, KeyRound, Loader2, LogOut, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { requestPhoneCode, verifyPhoneCode } from "@/lib/phone.functions";
import {
  maskVerificationPhone,
  phoneInput,
  phoneVerifyInput,
  PHONE_INCOMPLETE_MESSAGE,
} from "@/lib/phone-verification";

export function PhoneVerificationGate({
  onDone,
  verified = false,
  provisionMessage = "",
}: {
  onDone: () => Promise<unknown>;
  verified?: boolean;
  provisionMessage?: string;
}) {
  const request = useServerFn(requestPhoneCode);
  const verify = useServerFn(verifyPhoneCode);
  const [phone, setPhone] = useState("");
  const [awaitingCode, setAwaitingCode] = useState(false);
  const [code, setCode] = useState("");
  const [expired, setExpired] = useState(false);
  const [confirmed, setConfirmed] = useState(verified);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const phoneField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);

  const phoneValid = phoneInput.safeParse({ phone }).success;
  const codeValid = phoneVerifyInput.safeParse({ code }).success;

  useEffect(() => {
    if (verified) setConfirmed(true);
  }, [verified]);

  async function sendCode(event?: React.FormEvent) {
    event?.preventDefault();
    if (submitting.current || confirmed) return;
    const parsed = phoneInput.safeParse({ phone });
    if (!parsed.success) {
      setMessage(PHONE_INCOMPLETE_MESSAGE);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const r = await request({ data: parsed.data });
      if (!r.success) {
        setMessage(r.message ?? "Não foi possível validar o número.");
        return;
      }
      if (r.verified) {
        setConfirmed(true);
        await onDone();
        return;
      }
      setAwaitingCode(true);
      setExpired(false);
      setCode("");
      requestAnimationFrame(() => codeField.current?.focus());
    } catch {
      setMessage("Não foi possível enviar o código. Tente novamente.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current || confirmed) return;
    const parsed = phoneVerifyInput.safeParse({ code });
    if (!parsed.success) {
      setMessage("Digite o código de 6 dígitos enviado no WhatsApp.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      const r = await verify({ data: parsed.data });
      if (r.verified) {
        setConfirmed(true);
        await onDone();
      } else if (r.expired) {
        setExpired(true);
        setMessage(r.message ?? "Código expirado. Solicite um novo código.");
      } else {
        setMessage(r.message ?? "Código incorreto.");
      }
    } catch {
      setMessage("Não foi possível verificar o código. Tente novamente.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function retry() {
    setBusy(true);
    setMessage("");
    try {
      await onDone();
    } catch {
      setMessage("Não foi possível continuar. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  const step = confirmed ? 3 : awaitingCode ? 2 : 1;
  const steps = ["Seu número", "Código no WhatsApp", "Teste liberado"];

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-background p-4">
      <div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-success/15 blur-3xl" />
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border bg-card/90 shadow-2xl backdrop-blur">
        <div className="h-1.5 bg-gradient-to-r from-primary via-primary/70 to-success" />
        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" /> Teste grátis (3 dias)
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-success" /> Verificação segura
            </span>
          </div>

          <ol className="flex items-center gap-2" aria-label="Etapas do cadastro">
            {steps.map((label, idx) => {
              const n = idx + 1;
              const active = n <= step;
              return (
                <li key={label} className="flex flex-1 items-center gap-2">
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors ${
                      active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {n < step ? <CheckCircle2 className="h-4 w-4" /> : n}
                  </span>
                  <span className={`hidden text-xs font-medium sm:block ${active ? "text-foreground" : "text-muted-foreground"}`}>
                    {label}
                  </span>
                  {n < steps.length && <span className={`h-px flex-1 ${n < step ? "bg-primary" : "bg-border"}`} />}
                </li>
              );
            })}
          </ol>

          {!confirmed && !awaitingCode && (
            <form onSubmit={sendCode} className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Confirme seu WhatsApp</h1>
                <p className="text-sm text-muted-foreground">
                  Informe seu WhatsApp para proteger sua conta e liberar seu teste grátis de 3 dias.
                </p>
              </div>
              <label className="block space-y-2 text-left text-sm font-medium">
                WhatsApp com DDD
                <div className="relative">
                  <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={phoneField}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    maxLength={15}
                    placeholder="(XX) XXXXX-XXXX"
                    aria-invalid={!phoneValid}
                    aria-describedby={!phoneValid ? "phone-incomplete" : "phone-confirmation"}
                    className="h-12 pl-10 text-lg"
                    value={phone}
                    disabled={busy}
                    onChange={(e) => {
                      setPhone(maskVerificationPhone(e.target.value));
                      setMessage("");
                    }}
                  />
                </div>
              </label>
              {!phoneValid ? (
                <p id="phone-incomplete" className="text-sm text-destructive">{PHONE_INCOMPLETE_MESSAGE}</p>
              ) : (
                <p id="phone-confirmation" className="text-center text-base font-bold text-primary">
                  Confira seu WhatsApp: {phone}
                </p>
              )}
              <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy || !phoneValid}>
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando...</> : "Continuar"}
              </Button>
            </form>
          )}

          {!confirmed && awaitingCode && (
            <form onSubmit={submitCode} className="space-y-5">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Digite o código recebido</h1>
                <p className="text-sm text-muted-foreground">
                  Enviamos um código de 6 dígitos para o WhatsApp <strong>{phone}</strong>.
                </p>
              </div>
              {!expired ? (
                <>
                  <label className="block space-y-2 text-left text-sm font-medium">
                    Código de 6 dígitos
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        ref={codeField}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        className="h-12 pl-10 text-center font-mono text-2xl tracking-[0.35em]"
                        value={code}
                        disabled={busy}
                        onChange={(e) => {
                          setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                          setMessage("");
                        }}
                      />
                    </div>
                  </label>
                  <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={busy || !codeValid}>
                    {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Verificando...</> : "Confirmar código"}
                  </Button>
                </>
              ) : (
                <div className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-center">
                  <p className="text-sm font-medium text-destructive">Este código expirou.</p>
                  <Button type="button" size="lg" className="w-full" disabled={busy} onClick={() => void sendCode()}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Enviar novo código
                  </Button>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    setAwaitingCode(false);
                    setExpired(false);
                    setCode("");
                    setMessage("");
                    requestAnimationFrame(() => phoneField.current?.focus());
                  }}
                >
                  Corrigir número
                </Button>
                {!expired && (
                  <Button type="button" variant="link" size="sm" disabled={busy} onClick={() => void sendCode()}>
                    Reenviar código
                  </Button>
                )}
              </div>
            </form>
          )}

          {confirmed && (
            <div className="space-y-5 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-success/15 text-success">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">WhatsApp confirmado</h1>
                <p className="text-sm text-muted-foreground">Tudo certo! Estamos liberando seu acesso.</p>
              </div>
              <Button type="button" size="lg" className="h-12 w-full text-base" disabled={busy} onClick={() => void retry()}>
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Ativando...</> : "Entrar no UpLIST"}
              </Button>
            </div>
          )}

          {(message || (confirmed && provisionMessage)) && (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-center text-sm text-destructive" role="alert">
              {message || provisionMessage}
            </p>
          )}

          <div className="border-t pt-4 text-center">
            <Button type="button" variant="link" size="sm" className="text-muted-foreground" onClick={() => supabase.auth.signOut()}>
              <LogOut className="h-3.5 w-3.5" /> Sair
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

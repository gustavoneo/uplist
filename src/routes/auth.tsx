import { maskVerificationPhone, phoneInput } from "@/lib/phone-verification";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Moon, Sun } from "lucide-react";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { useServerFn } from "@tanstack/react-start";
import { getResellerProfile } from "@/lib/reseller.functions";
import { accountEntryPath } from "@/lib/account-entry";
import { claimReferral } from "@/lib/reseller.functions";
import { notifyNewSignup } from "@/lib/ntfy.functions";
import { captureReferral, claimStoredReferral, normalizeReferral, readReferral, referralReturnUrl } from "@/lib/referral";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { ref?: string } => {
    const ref = normalizeReferral(search['ref']);
    return ref ? { ref } : {};
  },
  head: () => ({
    meta: [
      { title: "Entrar — UpLIST" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Acesse sua conta UpLIST e ganhe 3 dias grátis para gerenciar playlists e clientes." },
      { property: "og:title", content: "Entrar — UpLIST" },
      { property: "og:description", content: "Acesse sua conta UpLIST e ganhe 3 dias grátis." },
    ],
  }),
  component: AuthPage,
});

const GoogleG = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
);

function AuthPage() {
  const navigate = useNavigate();
  const search = useLocation({ select: (location) => location.searchStr });
  const referral = normalizeReferral(new URLSearchParams(search).get("ref"));
  const readProfile = useServerFn(getResellerProfile);
  const claim = useServerFn(claimReferral);
  const enterAccount = async () => {
    await claimStoredReferral(claim, referral);
    const profile = await readProfile();
    await navigate({ to: accountEntryPath(profile), replace: true });
  };
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const phoneValid = phoneInput.safeParse({ phone }).success;
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggleTheme = () => {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
    try { localStorage.setItem("uplist-theme", next ? "dark" : "light"); } catch { /* Theme still works when storage is unavailable. */ }
  };

  useEffect(() => {
    if (captureReferral(search)) setMode("up");
  }, [search]);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      try { await claimStoredReferral(claim, referral); const profile = await readProfile(); if (active) await navigate({ to: accountEntryPath(profile), replace: true }); }
      catch { if (active) toast.error("Não foi possível verificar seu acesso. Tente entrar novamente."); }
    });
    return () => { active = false; };
  }, [navigate, readProfile, claim, referral]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    if (mode === "up" && fullName.trim().length < 2) { toast.error("Informe seu nome."); return; }
    if (mode === "up" && !phoneValid) { toast.error("Informe o DDD e o número de telefone."); return; }
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === "up") {
        const digits = phone.replace(/\D/g, "");
        if (digits.length < 10 || digits.length > 11) { toast.error("Informe o DDD e o número de telefone."); return; }
        const code = referral || readReferral();
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: referralReturnUrl(window.location.origin, code), data: { full_name: fullName.trim().slice(0, 100), phone: digits, ...(code ? { referral_code: code } : {}) } } });
        if (error) throw error;
        if (data.user?.id) void notifyNewSignup({ data: { userId: data.user.id } }).catch(() => {});
        if (!data.session) toast.success("Conta criada! Confirme pelo link enviado ao seu e-mail.");
        else await enterAccount();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await enterAccount();
      }
    } catch (err) {
      const m = err instanceof Error ? err.message : "";
      const weakPassword = (typeof err === "object" && err !== null && "code" in err && err.code === "weak_password")
        || /weak password|password.*(?:weak|at least|should contain|too short|pwned|breach)/i.test(m);
      toast.error(weakPassword ? "Senha fraca. Escolha uma senha mais forte e evite senhas comuns ou fáceis de adivinhar." : m.includes("Invalid login") ? "E-mail ou senha incorretos." : m.includes("not confirmed") ? "Confirme seu e-mail antes de entrar." : m || "Não foi possível continuar.");
    } finally { submitting.current = false; setBusy(false); }
  };

  const targetOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const googleOAuthUrl = `https://qrqplbeqorpnjpvgatcn.supabase.co/auth/v1/authorize?provider=google${
    targetOrigin ? `&redirect_to=${encodeURIComponent(referralReturnUrl(targetOrigin, referral || readReferral()))}` : ""
  }`;

  const google = async (e?: React.MouseEvent<HTMLAnchorElement>) => {
    const isIframe = typeof window !== "undefined" && window.self !== window.top;
    if (isIframe) return;
    e?.preventDefault();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: referralReturnUrl(window.location.origin, referral || readReferral()) },
    });
    if (error) toast.error("Não foi possível entrar com Google.");
  };

  return (
    <div className="relative grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden items-center justify-center overflow-hidden bg-sidebar-grad lg:flex">
        <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--primary)_35%,transparent),transparent_60%)]" />
        <img src={iconAsset.url || "https://iili.io/1tFJqEkV.png"} alt="UpLIST" className="relative w-3/5 max-w-md object-contain drop-shadow-2xl" />
      </aside>
      <main className="relative grid place-items-center bg-background px-4 pb-4 pt-16 sm:pt-20">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={dark ? "Modo claro" : "Modo escuro"}
        title={dark ? "Modo claro" : "Modo escuro"}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground sm:right-6 sm:top-6"
      >
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </Button>
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-2xl">
        <img src={iconAsset.url || "https://iili.io/1tFJqEkV.png"} alt="UpLIST" className="mx-auto h-16 w-auto object-contain lg:hidden" />
        <h1 className="mt-4 text-center text-2xl font-extrabold">{mode === "in" ? "Entrar no UpLIST" : "Criar conta"}</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">{mode === "up" ? "Ganhe 3 dias grátis para testar." : "Bem-vindo de volta."}</p>
        <a
          href={googleOAuthUrl}
          role="button"
          onClick={google}
          target={typeof window !== "undefined" && window.self !== window.top ? "_top" : undefined}
          rel="noreferrer"
          className="mt-6 flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1F1F1F] hover:bg-[#F8F9FA] transition-colors"
        >
          <GoogleG /> Continuar com Google
        </a>
        <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
        <form onSubmit={submit} className="space-y-3">
          {mode === "up" && <Input required minLength={2} maxLength={100} autoComplete="name" aria-label="Nome completo" placeholder="Nome completo" disabled={busy} value={fullName} onChange={(e) => setFullName(e.target.value)} />}
          <Input type="email" required placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode === "up" && <>
            <Input type="tel" inputMode="numeric" autoComplete="tel-national" aria-label="WhatsApp com DDD" required maxLength={15} disabled={busy} placeholder="(XX) XXXXX-XXXX" value={phone} onChange={(e) => setPhone(maskVerificationPhone(e.target.value))} />
            {phoneValid && <p className="text-sm font-medium text-primary">Confira seu WhatsApp: {phone}</p>}
          </>}
          <Input type="password" required minLength={6} placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit" className="w-full" disabled={busy || (mode === "up" && (!phoneValid || fullName.trim().length < 2))} aria-busy={busy}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Aguarde…</> : mode === "in" ? "Entrar" : "Criar conta grátis"}</Button>
        </form>
        <Button type="button" variant="link" disabled={busy} className="mt-4 w-full text-center text-sm text-primary" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "Não tem conta? Teste grátis por 3 dias" : "Já tem conta? Entrar"}
        </Button>
      </div>
      </main>
    </div>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Moon, Sun, Handshake } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { acceptResellerRegistrationLink, readResellerRegistrationLink, getResellerProfile } from "@/lib/reseller.functions";
import { masterInviteToken } from "@/lib/master-registration";
import { resellerRegistrationInput } from "@/lib/reseller-registration";
import { maskVerificationPhone } from "@/lib/phone-verification";
import iconAsset from "@/assets/uplist_mark.png.asset.json";

export const Route = createFileRoute("/cadastro-revendedor")({
  validateSearch: (s: Record<string, unknown>) => ({ token: typeof s['token'] === "string" ? s['token'] : "" }),
  head: () => ({ meta: [
    { title: "Cadastro de Cliente — UpLIST Revenda" }, { name: "description", content: "Cadastre sua conta pelo convite do seu Master UpLIST." },
    { property: "og:title", content: "Cadastro de Cliente — UpLIST Revenda" }, { property: "og:description", content: "Cadastro seguro de clientes convidados por Masters UpLIST." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" }, { name: "referrer", content: "no-referrer" },
  ] }),
  component: ResellerRegistrationPage,
});

function ResellerRegistrationPage() {
  const { token } = Route.useSearch();
  const read = useServerFn(readResellerRegistrationLink);
  const accept = useServerFn(acceptResellerRegistrationLink);
  const profile = useServerFn(getResellerProfile);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const valid = masterInviteToken.safeParse(token).success;
  const q = useQuery({ queryKey: ["reseller-registration", token], queryFn: () => read({ data: { token } }), enabled: valid, retry: false });
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [waiting, setWaiting] = useState(false); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [dark, setDark] = useState(true);
  const lock = useRef(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  useEffect(() => {
    let active = true; let timer: ReturnType<typeof setTimeout> | undefined; let attempts = 0;
    const check = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (data.user) {
        try { const p = await profile(); if (active && (p.reseller || p.master) && data.user.user_metadata?.['reseller_registration_token'] === token) { await navigate({ to: p.master ? "/revenda" : "/", replace: true }); return; } }
        catch { /* Read-only confirmation polling never replays a write. */ }
      }
      if (active && attempts++ < 15) timer = setTimeout(() => { void check(); }, 500);
    };
    void check(); return () => { active = false; if (timer) clearTimeout(timer); };
  }, [profile, navigate, token, waiting]);
  const finish = async () => {
    await accept({ data: { token } });
    await cache.invalidateQueries({ predicate: (query) => ["reseller-profile", "reseller-account", "license", "master-panel"].includes(String(query.queryKey[0])) });
    await navigate({ to: q.data?.kind === "sub_master" ? "/revenda" : "/", replace: true });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (lock.current || !q.data) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const current = await supabase.auth.getUser();
      if (current.data.user) {
        if (mode !== "signin" || current.data.user.email?.toLowerCase() !== email.trim().toLowerCase()) throw new Error("Saia da conta atual antes de cadastrar ou entrar como revendedor.");
        await finish(); return;
      }
      if (mode === "signin") {
        const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (result.error) throw result.error;
        await finish();
      } else {
        const values = resellerRegistrationInput.parse({ name, phone, email, password });
        const result = await supabase.auth.signUp({ email: values.email, password: values.password, options: {
          emailRedirectTo: `${window.location.origin}/cadastro-revendedor?token=${encodeURIComponent(token)}`,
          data: { display_name: values.name, phone: values.phone, reseller_registration_token: token },
        } });
        if (result.error) throw result.error;
        setPassword("");
        if (result.data.session) await finish(); else setWaiting(true);
      }
    } catch (e) {
      const message = e instanceof z.ZodError ? e.issues[0]?.message ?? "Confira seus dados." : e instanceof Error ? e.message : "Não foi possível concluir o cadastro.";
      setError(/weak|password.*(?:at least|contain|short|breach|pwned)/i.test(message) ? "Senha fraca. Escolha uma senha mais forte." : /already registered/i.test(message) ? "Esta conta já existe. Entre com sua senha para aceitar o convite." : /invalid login/i.test(message) ? "E-mail ou senha incorretos." : /not confirmed/i.test(message) ? "Confirme seu e-mail antes de entrar." : message);
    } finally { lock.current = false; setBusy(false); }
  };
  return <main className="relative grid min-h-dvh place-items-center bg-background px-4 pb-10 pt-20">
    <Button variant="ghost" size="icon" className="absolute right-4 top-4" aria-label={dark ? "Modo claro" : "Modo escuro"} title={dark ? "Modo claro" : "Modo escuro"} onClick={() => { const next = !dark; document.documentElement.classList.toggle("dark", next); setDark(next); try { localStorage.setItem("uplist-theme", next ? "dark" : "light"); } catch { /* Keep switch available. */ } }}>{dark ? <Sun /> : <Moon />}</Button>
    <section className="w-full max-w-md space-y-6 rounded-lg border bg-card p-6 text-card-foreground shadow-lg sm:p-8">
      <div className="flex items-center gap-3"><img src={iconAsset.url} alt="UpLIST" className="h-12 w-auto" /><div><h1 className="text-2xl font-bold">UpLIST Revenda</h1><p className="flex items-center gap-1 text-sm text-muted-foreground"><Handshake className="h-4 w-4" />{q.data?.kind === "sub_master" ? "Cadastro de Sub-revenda" : "Cadastro de cliente"}</p></div></div>
      {!valid || (!q.isPending && !q.isError && !q.data) ? <p role="alert">Convite inválido, expirado ou já utilizado. Peça um novo link ao seu Master.</p> : q.isPending ? <p role="status">Verificando convite…</p> : q.isError ? <div className="space-y-3"><p role="alert">Não foi possível verificar o convite.</p><Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div> : waiting ? <div className="space-y-4"><h2 className="font-bold">Confirme seu e-mail</h2><p className="break-words text-sm text-muted-foreground">Abra a confirmação enviada para {email}. Seu cadastro ficará vinculado ao Master, aguardando ativação.</p><Button variant="outline" className="w-full" onClick={() => { setWaiting(false); setMode("signin"); }}>Já confirmei, entrar</Button></div> : <form onSubmit={submit} className="space-y-4">
        {mode === "signup" && <><div><label htmlFor="reseller-name" className="mb-1 block text-sm font-medium">Nome</label><Input id="reseller-name" required maxLength={100} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></div><div><label htmlFor="reseller-phone" className="mb-1 block text-sm font-medium">Telefone</label><Input id="reseller-phone" type="tel" required disabled={busy} value={phone} onChange={(e) => setPhone(maskVerificationPhone(e.target.value))} placeholder="(XX) XXXXX-XXXX" autoComplete="tel-national" /></div></>}
        <div><label htmlFor="reseller-email" className="mb-1 block text-sm font-medium">E-mail</label><Input id="reseller-email" type="email" required maxLength={254} disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
        <div><label htmlFor="reseller-password" className="mb-1 block text-sm font-medium">Senha</label><Input id="reseller-password" type="password" minLength={6} required disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></div>
        <p className="text-xs text-muted-foreground">Ao continuar, você aceita o vínculo de revenda com o Master que enviou este convite.</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy} aria-busy={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy ? "Aguarde…" : mode === "signup" ? "Criar minha conta de revendedor" : "Entrar e aceitar convite"}</Button>
        <Button variant="link" type="button" className="h-auto w-full whitespace-normal" disabled={busy} onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); }}>{mode === "signup" ? "Já tenho conta, entrar" : "Criar nova conta"}</Button>
      </form>}
      {!q.data && !q.isPending && <Button variant="outline" className="w-full" onClick={() => navigate({ to: "/auth" })}>Já confirmei meu cadastro, entrar</Button>}
      <Button variant="ghost" className="w-full" onClick={async () => { await supabase.auth.signOut(); await navigate({ to: "/auth" }); }}>Voltar para entrar</Button>
    </section>
  </main>;
}
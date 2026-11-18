import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { acceptMasterRegistrationInvite, readMasterRegistrationInvite, getResellerProfile } from "@/lib/reseller.functions";
import { masterInviteToken, masterRegistrationInput } from "@/lib/master-registration";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { formatPhone } from "@/lib/iptv";

export const Route = createFileRoute("/cadastro-master")({
  validateSearch: (search: Record<string, unknown>) => ({ token: typeof search['token'] === "string" ? search['token'] : "" }),
  head: () => ({ meta: [
    { title: "Cadastro de Master — UpLIST Revenda" }, { name: "description", content: "Aceite seu convite do Owner para participar da rede comercial UpLIST." },
    { property: "og:title", content: "Cadastro de Master — UpLIST Revenda" }, { property: "og:description", content: "Cadastro exclusivo para parceiros convidados pelo Owner do UpLIST." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: MasterRegistrationPage,
});

function MasterRegistrationPage() {
  const { token } = Route.useSearch();
  const validToken = masterInviteToken.safeParse(token).success;
  const read = useServerFn(readMasterRegistrationInvite);
  const accept = useServerFn(acceptMasterRegistrationInvite);
  const profile = useServerFn(getResellerProfile);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ["master-registration", token], queryFn: () => read({ data: { token } }), enabled: validToken, retry: false });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState("");
  const [dark, setDark] = useState(true);
  const lock = useRef(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);

  // Confirmation may consume the invite before returning here. Only a server-resolved Master can continue.
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const checkConfirmed = async () => {
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (data.user) {
        try { const current = await profile(); if (active && current.master) { await navigate({ to: "/revenda", replace: true }); return; } }
        catch { /* Explicit sign-in remains available; never replay acceptance writes. */ }
      }
      if (active && attempts++ < 15) timer = setTimeout(() => { void checkConfirmed(); }, 500);
    };
    void checkConfirmed();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [profile, navigate, waiting]);

  const finish = async () => {
    await accept({ data: { token } });
    await cache.invalidateQueries({ predicate: (query) => ["reseller-profile", "owner-resellers", "license", "master-panel"].includes(String(query.queryKey[0])) });
    await navigate({ to: "/revenda", replace: true });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (lock.current || !q.data) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const current = await supabase.auth.getUser();
      if (current.data.user) {
        if (current.data.user.email?.toLowerCase() !== q.data.email.toLowerCase()) throw new Error("Você está conectado com outro e-mail. Saia dessa conta antes de aceitar o convite.");
        await finish(); return;
      }
      if (mode === "signin") {
        const result = await supabase.auth.signInWithPassword({ email: q.data.email, password });
        if (result.error) throw result.error;
        await finish();
      } else {
        const values = masterRegistrationInput.parse({ name, phone, password });
        const result = await supabase.auth.signUp({ email: q.data.email, password: values.password, options: {
          emailRedirectTo: `${window.location.origin}/cadastro-master?token=${encodeURIComponent(token)}`,
          data: { display_name: values.name, phone: values.phone, master_invite_token: token },
        } });
        if (result.error) throw result.error;
        setPassword("");
        if (result.data.session) await finish(); else setWaiting(true);
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Não foi possível concluir o cadastro.";
      setError(/weak|password.*(?:at least|contain|short|breach|pwned)/i.test(message) ? "Senha fraca. Escolha uma senha mais forte." : /already registered/i.test(message) ? "Esta conta já existe. Entre com sua senha para aceitar o convite." : /invalid login/i.test(message) ? "E-mail ou senha incorretos." : /not confirmed/i.test(message) ? "Confirme seu e-mail antes de entrar." : message);
    } finally { lock.current = false; setBusy(false); }
  };
  return <main className="relative grid min-h-dvh place-items-center bg-sidebar-grad px-4 pb-8 pt-20">
    <Button variant="ghost" size="icon" className="absolute right-4 top-4" aria-label={dark ? "Modo claro" : "Modo escuro"} title={dark ? "Modo claro" : "Modo escuro"} onClick={() => { const next = !dark; document.documentElement.classList.toggle("dark", next); setDark(next); try { localStorage.setItem("uplist-theme", next ? "dark" : "light"); } catch { /* Appearance still works. */ } }}>{dark ? <Sun /> : <Moon />}</Button>
    <section className="w-full max-w-sm space-y-5 rounded-lg border bg-card p-6 text-card-foreground shadow-lg">
      <img src={iconAsset.url} alt="UpLIST" className="mx-auto h-16 w-auto" />
      <header className="text-center"><h1 className="text-2xl font-bold">UpLIST Revenda</h1><p className="mt-1 text-sm text-muted-foreground">Cadastro de Master</p></header>
      {!validToken || (!q.isPending && !q.isError && !q.data) ? <p role="alert">Convite inválido, expirado ou já utilizado. Peça um novo convite ao Owner.</p> : q.isPending ? <p role="status" className="text-center text-muted-foreground">Verificando convite…</p> : q.isError ? <div className="space-y-3"><p role="alert">Não foi possível verificar o convite.</p><Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div> : waiting ? <div className="space-y-3"><h2 className="font-semibold">Confirme seu e-mail</h2><p className="break-words text-sm text-muted-foreground">Enviamos a confirmação para {q.data?.email}. Abra o link recebido para concluir seu cadastro como Master.</p><Button variant="outline" className="w-full" onClick={() => { setWaiting(false); setMode("signin"); }}>Já confirmei, entrar</Button></div> : <form onSubmit={submit} className="space-y-4">
        <div><label htmlFor="master-email" className="mb-1 block text-sm font-medium">E-mail do convite</label><Input id="master-email" type="email" readOnly value={q.data?.email ?? ""} autoComplete="username" /></div>
        {mode === "signup" && <div><label htmlFor="master-name" className="mb-1 block text-sm font-medium">Nome</label><Input id="master-name" required maxLength={100} disabled={busy} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></div>}
        {mode === "signup" && <div><label htmlFor="master-phone" className="mb-1 block text-sm font-medium">Telefone</label><Input id="master-phone" required type="tel" inputMode="tel" disabled={busy} value={phone} onChange={(event) => setPhone(formatPhone(event.target.value))} placeholder="(XX) XXXXX-XXXX" autoComplete="tel-national" /></div>}
        <div><label htmlFor="master-password" className="mb-1 block text-sm font-medium">Senha</label><Input id="master-password" type="password" required minLength={6} disabled={busy} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} aria-busy={busy} className="w-full">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? "Aguarde…" : mode === "signup" ? "Criar conta Master" : "Entrar e aceitar convite"}</Button>
        <Button type="button" variant="link" disabled={busy} className="h-auto w-full whitespace-normal" onClick={() => { setMode(mode === "signup" ? "signin" : "signup"); setError(""); }}>{mode === "signup" ? "Já tenho conta, entrar" : "Criar nova conta"}</Button>
      </form>}
      <Button variant="ghost" className="w-full" onClick={async () => { await supabase.auth.signOut(); await navigate({ to: "/auth" }); }}>Voltar para entrar</Button>
    </section>
  </main>;
}
import { useEffect, useState, type ReactNode } from "react";
import { Moon, RefreshCw, Sun } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ONBOARDING_KEY, ONBOARDING_VERSION, needsOnboarding } from "@/lib/onboarding";

export function NewAccountNotice({ user, children }: { user: { id: string; created_at: string }; children: ReactNode }) {
  const [state, setState] = useState<"loading" | "notice" | "accepted" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [revision, setRevision] = useState(0);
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
    let active = true;
    setState("loading");
    if (!needsOnboarding(user.created_at, null)) {
      setState("accepted");
      return;
    }
    async function load() {
      try {
        const { data, error } = await supabase.from("user_store").select("value").eq("user_id", user.id).eq("key", ONBOARDING_KEY).maybeSingle();
        if (error) throw error;
        if (active) setState(needsOnboarding(user.created_at, data?.value) ? "notice" : "accepted");
      } catch {
        if (active) setState("error");
      }
    }
    void load();
    return () => { active = false; };
  }, [user.id, user.created_at, revision]);

  const accept = async () => {
    setBusy(true);
    setSaveError(false);
    try {
      const acceptedAt = new Date().toISOString();
      const { error } = await supabase.from("user_store").upsert({ user_id: user.id, key: ONBOARDING_KEY, value: { version: ONBOARDING_VERSION, acceptedAt }, updated_at: acceptedAt });
      if (error) throw error;
      setState("accepted");
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  };

  if (state === "accepted") return children;
  if (state === "loading") return <div className="grid min-h-dvh place-items-center text-muted-foreground" role="status">Carregando…</div>;

  return (
    <div className="relative grid min-h-dvh place-items-center bg-background px-3 pb-3 pt-16 sm:px-6 sm:pb-6 sm:pt-20">
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={dark ? "Modo claro" : "Modo escuro"}
        title={dark ? "Modo claro" : "Modo escuro"}
        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground sm:right-6 sm:top-6"
      >
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </Button>
      <section aria-labelledby="new-account-title" className="w-full max-w-3xl rounded-lg border bg-card p-4 text-card-foreground sm:p-6">
        {state === "error" ? (
          <div className="space-y-4 text-center">
            <p role="alert">Não foi possível carregar sua confirmação.</p>
            <Button variant="outline" onClick={() => setRevision((value) => value + 1)}><RefreshCw /> Tentar novamente</Button>
          </div>
        ) : (
          <>
            <span className="inline-block rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">COMUNICADO OFICIAL</span>
            <h1 id="new-account-title" className="mt-4 text-2xl font-bold">O UpList está em constante evolução!</h1>
            <div className="mt-4 space-y-4 text-sm leading-7 sm:text-base">
              <p>Estamos trabalhando continuamente para melhorar sua experiência, trazendo novos aplicativos, integrações, recursos e melhorias para a plataforma.</p>
              <p className="font-semibold">Sobre os aplicativos e funcionalidades:</p>
              <ul className="list-disc space-y-1 pl-6">
                <li>A lista de aplicativos disponíveis está em constante atualização.</li>
                <li>Novos aplicativos poderão ser adicionados gradualmente, conforme análises técnicas e disponibilidade de integração.</li>
                <li>Nem todos os aplicativos do mercado estarão disponíveis na plataforma.</li>
                <li>Sugestões e solicitações serão consideradas, mas não representam garantia de implementação.</li>
                <li>As funcionalidades seguem um planejamento próprio de desenvolvimento, priorizando a estabilidade e a qualidade do sistema.</li>
              </ul>
              <p>Nosso objetivo é oferecer uma plataforma cada vez mais completa, estável e eficiente, sem comprometer a experiência de todos os usuários para atender solicitações individuais.</p>
              <p className="font-semibold">Agradecemos pela compreensão e por fazer parte do UpList!</p>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Equipe UpList • Tecnologia e inovação em constante evolução.</p>
            {saveError && <p role="alert" className="mt-4 text-sm text-destructive">Não foi possível salvar sua confirmação. Tente novamente.</p>}
            <div className="mt-6 flex justify-center">
              <Button variant="success" size="lg" disabled={busy} onClick={accept} className="h-auto min-h-12 w-full whitespace-normal py-3 text-center font-semibold sm:w-auto">{busy ? "Salvando…" : "Estou ciente e desejo continuar"}</Button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { checkLicense } from "@/lib/license.functions";
import { daysLeft, payUrl } from "@/lib/license";
import type { Access } from "@/lib/subscription";
import { TrialContext } from "@/hooks/use-trial";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: Gate,
});

function Gate() {
  const { user } = Route.useRouteContext();
  const check = useServerFn(checkLicense);
  const q = useQuery({
    queryKey: ["license", user.id],
    queryFn: () => check(),
    refetchInterval: (query) => (query.state.data && !query.state.data.valid ? 15_000 : 60_000),
    refetchIntervalInBackground: false,
  });
  const lic = q.data;

  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;

  if (lic && !lic.valid) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-destructive/10 text-destructive"><Lock className="h-6 w-6" /></div>
          <h1 className="text-2xl font-extrabold">Acesso suspenso</h1>
          <p className="mt-2 text-sm text-muted-foreground">{lic.message || "Sua assinatura não está ativa."}</p>
          <Button asChild className="mt-6 w-full"><a href={payUrl(lic.token)} target="_blank" rel="noreferrer">Pagar assinatura (Pix)</a></Button>
          <Button variant="outline" className="mt-2 w-full" disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Verificando…" : "Já paguei, verificar"}</Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
        </div>
      </div>
    );
  }

  const endsAt = lic?.expires_at ? new Date(lic.expires_at) : new Date(Date.now() + 864e5);
  const access: Access & { allowed: true } = { allowed: true, kind: lic?.trial ? "trial" : "paid", endsAt, daysLeft: daysLeft(lic?.expires_at ?? null) ?? 0 };
  const warn = lic?.reminder || null;
  const renewUrl = lic?.renew_url || payUrl(lic?.token ?? null);

  return (
    <>
      {warn && (
        <div className="sticky top-0 z-40 flex flex-wrap items-center justify-center gap-3 bg-highlight px-4 py-2 text-sm font-bold text-foreground">
          <AlertTriangle className="h-4 w-4" /> {warn}
          <a href={renewUrl} target="_blank" rel="noreferrer" className="rounded-lg bg-background px-3 py-1 text-xs">Pagar agora</a>
        </div>
      )}
      <TrialContext.Provider value={{ trial: !!lic?.trial, token: lic?.token ?? null }}>
        <AppShell email={user.email ?? ""} access={access}>
          <Outlet />
        </AppShell>
      </TrialContext.Provider>
    </>
  );
}

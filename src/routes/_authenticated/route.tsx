import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { accessFor } from "@/lib/subscription";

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
  const { data: profile, isLoading } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("plan_status, trial_ends_at, paid_until").eq("id", user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  const access = profile ? accessFor(profile) : null;

  if (!access || !access.allowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary"><Lock className="h-6 w-6" /></div>
          <h1 className="text-2xl font-extrabold">Seu teste de 3 dias expirou</h1>
          <p className="mt-2 text-sm text-muted-foreground">Assine o UpLIST para continuar acessando seus clientes e playlists. Seus dados continuam salvos.</p>
          <p className="mt-4 rounded-lg bg-muted p-3 text-xs text-muted-foreground">A ativação por token do Forgent Pro será liberada assim que a integração estiver pronta.</p>
          <Button variant="outline" className="mt-6 w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
        </div>
      </div>
    );
  }

  return (
    <AppShell email={user.email ?? ""} access={access}>
      <Outlet />
    </AppShell>
  );
}

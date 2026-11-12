import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { checkLicense, savePhone } from "@/lib/license.functions";
import { useState } from "react";
import { Phone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatPhone } from "@/lib/iptv";
import { toast } from "sonner";
import { daysLeft, payUrl, LICENSE_POLL_MS } from "@/lib/license";
import { LicenseWarning } from "@/components/LicenseWarning";
import type { Access } from "@/lib/subscription";
import { TrialContext } from "@/hooks/use-trial";
import { planFor } from "@/lib/license-plans";
import { NewAccountNotice } from "@/components/NewAccountNotice";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AccountGate,
});

function AccountGate() {
  const { user } = Route.useRouteContext();
  return <NewAccountNotice user={user}><Gate /></NewAccountNotice>;
}

function Gate() {
  const { user } = Route.useRouteContext();
  const check = useServerFn(checkLicense);
  const q = useQuery({
    queryKey: ["license", user.id],
    queryFn: () => check(),
    refetchInterval: LICENSE_POLL_MS,
    refetchIntervalInBackground: false,
  });
  const lic = q.data;

  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;

  if (lic?.needsPhone) return <PhoneGate onDone={() => q.refetch()} />;

  if (lic && (!lic.valid || lic.allowed === false)) {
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

  return (
    <div>
      {lic && <LicenseWarning license={lic} userId={user.id} />}
      <TrialContext.Provider value={{ trial: !!lic?.trial, token: lic?.token ?? null, plan: planFor(lic?.plan_name, !!lic?.trial) }}>
        <AppShell email={user.email ?? ""} access={access}>
          <Outlet />
        </AppShell>
      </TrialContext.Provider>
    </div>
  );
}

function PhoneGate({ onDone }: { onDone: () => void }) {
  const save = useServerFn(savePhone);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 11) { toast.error("Informe o DDD e o número de telefone."); return; }
    setBusy(true);
    try { await save({ data: { phone: digits } }); onDone(); }
    catch { toast.error("Não foi possível salvar. Tente novamente."); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-3 rounded-2xl border bg-card p-8 text-center shadow-lg">
        <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary"><Phone className="h-6 w-6" /></div>
        <h1 className="text-2xl font-extrabold">Informe seu WhatsApp</h1>
        <p className="text-sm text-muted-foreground">Precisamos do seu número com DDD para avisar sobre o vencimento da assinatura.</p>
        <Input type="tel" inputMode="numeric" required placeholder="(11)98765-4321" value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} />
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Salvando…" : "Continuar"}</Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
      </form>
    </div>
  );
}

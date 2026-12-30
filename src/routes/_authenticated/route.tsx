import { createFileRoute, Outlet, redirect, Link, useLocation, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { checkLicense } from "@/lib/license.functions";
import { PhoneVerificationGate } from "@/components/PhoneVerificationGate";
import { daysLeft, LICENSE_POLL_MS } from "@/lib/license";
import { LicenseWarning } from "@/components/LicenseWarning";
import type { Access } from "@/lib/subscription";
import { TrialContext } from "@/hooks/use-trial";
import { planFor } from "@/lib/license-plans";
import { NewAccountNotice } from "@/components/NewAccountNotice";
import { AdministrativeAccess, AdmittedPanelRecovery, CommonAreaContent, useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { NotificationProvider } from "@/components/NotificationCenter";
import { areaAvailable } from "@/lib/admin";
import { useLoginBackup } from "@/hooks/use-login-backup";
import { commercialManagementPath, isDirectLicense } from "@/lib/commercial-license";
import { claimReferral, getResellerProfile } from "@/lib/reseller.functions";
import { captureReferral, claimStoredReferral } from "@/lib/referral";
import { AppearanceToggle } from "@/components/AppearanceToggle";
import { MySubscription } from "@/components/MySubscription";
import { useState } from "react";
import { ContactPhoneGate } from "@/components/ContactPhoneGate";
import { NameGate } from "@/components/NameGate";
import { metadataName } from "@/lib/profile-name";
import { RenewalsContext, RenewalsNotice } from "@/components/RenewalsAvailability";
import { publicSubscriptionPath } from "@/lib/public-billing";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const referral = captureReferral(location.searchStr);
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", ...(referral ? { search: { ref: referral } } : {}) });
    await claimStoredReferral(claimReferral, referral);
    return { user: data.user };
  },
  component: AccountGate,
});

function AccountGate() {
  const { user } = Route.useRouteContext();
  return <NewAccountNotice user={user}><AdministrativeAccess userId={user.id}><Gate /></AdministrativeAccess></NewAccountNotice>;
}

function Gate() {
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const { user } = Route.useRouteContext();
  const { settings, master, permissions } = useAdministrativeAccess();
  const path = useLocation({ select: (l) => l.pathname });
  const commercialRead = useServerFn(getResellerProfile);
  const commercialQ = useQuery({ queryKey: ["reseller-profile", user.id], queryFn: () => commercialRead(), enabled: path === "/revenda", refetchInterval: LICENSE_POLL_MS, refetchIntervalInBackground: false });
  const management = commercialManagementPath(path);
  const check = useServerFn(checkLicense);
  const q = useQuery({
    queryKey: ["license", user.id],
    queryFn: () => check(),
    enabled: !management,
    refetchInterval: LICENSE_POLL_MS,
    refetchIntervalInBackground: false,
  });
  const lic = q.data;
  const contactQ = useQuery({
    queryKey: ["reseller-contact-missing", user.id],
    queryFn: async () => { const { data, error } = await supabase.rpc("reseller_own_contact_missing"); if (error) throw error; return !!data; },
    enabled: !management && lic?.model === "commercial_reseller",
  });
  const nameQ = useQuery({ queryKey: ["own-name-missing", user.id], queryFn: async () => { const { data } = await supabase.auth.getUser(); return !metadataName(data.user?.user_metadata); }, enabled: !management && !!lic && lic.model !== "owner" && lic.model !== "commercial_master" });
  useLoginBackup(user.id, !management && lic?.scope !== "management" && !!lic?.valid && lic.allowed !== false && !lic.needsPhone && areaAvailable("/backups", settings, master, permissions));

  if (management) {
    if (commercialQ.isPending) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
    if (commercialQ.isError) return <div className="p-8"><p role="alert">Não foi possível verificar seu acesso comercial.</p><Button onClick={() => commercialQ.refetch()}>Tentar novamente</Button></div>;
    if (commercialQ.data?.reseller && !commercialQ.data.master) return <Navigate to="/" replace />;
    return <RenewalsContext.Provider value={commercialQ.data?.renewals_enabled !== false}><RenewalsNotice enabled={commercialQ.data?.renewals_enabled !== false} /><div className="min-h-screen bg-background p-3 sm:p-8"><div className="mx-auto w-full min-w-0"><div className="mb-4 flex flex-wrap justify-end gap-2">{commercialQ.data?.master?.status !== "suspended" && <Button variant="outline" asChild><Link to={master ? "/owner" : "/clientes"}>{master ? "Administração Owner" : "Abrir UpList"}</Link></Button>}<AppearanceToggle /><Button variant="ghost" onClick={() => supabase.auth.signOut()}>Sair</Button></div><Outlet /></div></div></RenewalsContext.Provider>;
  }

  if (q.isLoading) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;

  if (q.isError) return <div className="grid min-h-screen place-items-center bg-background p-4"><div className="space-y-4 text-center"><p role="alert">Não foi possível verificar seu acesso.</p><Button disabled={q.isFetching} onClick={() => q.refetch()}>Tentar novamente</Button><Button variant="ghost" onClick={() => supabase.auth.signOut()}>Sair</Button></div></div>;

  if (lic?.model === "commercial_master" && (lic.scope !== "app" || !lic.valid)) return <Navigate to="/revenda" replace />;

  if (lic?.scope === "management" || (lic && !isDirectLicense(lic) && !lic.valid)) return <RenewalsContext.Provider value={lic.renewals_enabled !== false}><RenewalsNotice enabled={lic.renewals_enabled !== false} /><div className="grid min-h-screen place-items-center bg-background p-4"><section className="w-full max-w-lg space-y-4 rounded-lg border bg-card p-6 text-center"><h1 className="text-2xl font-bold">Licença comercial</h1><p>{lic.message}</p>{lic.masterContact && <p className="break-words text-sm text-muted-foreground">Master responsável: {lic.masterContact}</p>}<Button onClick={() => setSubscriptionOpen(true)}>Minha Assinatura</Button><Button variant="outline" disabled={q.isFetching} onClick={() => q.refetch()}>Verificar acesso</Button><Button variant="ghost" onClick={() => supabase.auth.signOut()}>Sair</Button></section><MySubscription license={lic} open={subscriptionOpen} onOpenChange={setSubscriptionOpen} /></div></RenewalsContext.Provider>;

  if (nameQ.data) return <NameGate onDone={() => nameQ.refetch()} />;

  if (lic?.model === "commercial_reseller" && contactQ.isPending) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  if (lic?.model === "commercial_reseller" && contactQ.data) return <ContactPhoneGate onDone={() => contactQ.refetch()} />;

  if (lic?.needsPhone) return <div><PhoneVerificationGate key={user.id} verified={!!lic.phoneVerified} provisionMessage={lic.message} onDone={() => q.refetch()} /><div className="fixed bottom-4 inset-x-0 flex justify-center"><Button variant="outline" asChild><Link to="/revenda">Convites e área comercial</Link></Button></div></div>;

  if (lic && (!lic.valid || lic.allowed === false)) {
    const publicPath = publicSubscriptionPath(lic.public_token);
    const canRenew = lic.renewals_enabled !== false && lic.status !== "cancelled";
    const lockTitle =
      lic.status === "cancelled"
        ? "Assinatura cancelada"
        : lic.status === "blocked"
          ? "Acesso suspenso"
          : "Assinatura vencida";
    return (
      <RenewalsContext.Provider value={lic.renewals_enabled !== false}><RenewalsNotice enabled={lic.renewals_enabled !== false} /><div className="grid min-h-screen place-items-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-destructive/10 text-destructive"><Lock className="h-6 w-6" /></div>
          <h1 className="text-2xl font-extrabold">{lockTitle}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{lic.message || "Sua assinatura não está ativa."}</p>
          {canRenew && publicPath ? (
            <Button asChild className="mt-6 w-full font-extrabold">
              <a href={publicPath}>Renovar com Pix</a>
            </Button>
          ) : canRenew ? (
            <Button className="mt-6 w-full font-extrabold" onClick={() => setSubscriptionOpen(true)}>
              Renovar com Pix
            </Button>
          ) : null}
          <Button variant="outline" className="mt-2 w-full" disabled={q.isFetching} onClick={() => q.refetch()}>{q.isFetching ? "Verificando…" : "Já paguei, verificar"}</Button>
          <Button variant="outline" asChild className="mt-2 w-full"><Link to="/revenda">Convites e área comercial</Link></Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
        </div>
        <MySubscription license={lic} open={subscriptionOpen} onOpenChange={setSubscriptionOpen} />
      </div></RenewalsContext.Provider>
    );
  }

  const endsAt = lic?.expires_at ? new Date(lic.expires_at) : new Date(Date.now() + 864e5);
  const access: Access & { allowed: true } = { allowed: true, kind: lic?.trial ? "trial" : "paid", endsAt, daysLeft: daysLeft(lic?.expires_at ?? null) ?? 0 };

  return (
    <RenewalsContext.Provider value={lic?.renewals_enabled !== false}><div>
      {lic && <LicenseWarning license={lic} userId={user.id} onPayClick={() => setSubscriptionOpen(true)} />}
      <TrialContext.Provider value={{ trial: !!lic?.trial, token: lic?.token ?? null, plan: planFor(lic?.plan_name, !!lic?.trial), model: lic?.model, masterContact: lic?.masterContact ?? null, openSubscription: () => setSubscriptionOpen(true) }}>
        <AdmittedPanelRecovery userId={user.id}><NotificationProvider userId={user.id}><AppShell email={user.email ?? ""} access={access} license={lic ?? null}>
          <CommonAreaContent><Outlet /></CommonAreaContent>
        </AppShell></NotificationProvider></AdmittedPanelRecovery>
      </TrialContext.Provider>
      {lic && <MySubscription license={lic} open={subscriptionOpen} onOpenChange={setSubscriptionOpen} />}
    </div></RenewalsContext.Provider>
  );
}

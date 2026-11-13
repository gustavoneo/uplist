import { useState, Suspense } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { areaAvailable } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { PanelWorkspace } from "@/components/PanelWorkspace";

export function X3MigrateBox({ url, onMigrated }: {
  url: string; contact?: { name?: string | undefined; whatsapp?: string | undefined; notes?: string | undefined } | undefined;
  onMigrated: (url: string, serverName: string) => void;
}) {
  const access = useAdministrativeAccess();
  const { user } = useRouteContext({ from: "/_authenticated" });
  const [open, setOpen] = useState(false);
  if (!areaAvailable("/troca-servidor", access.settings, access.master, access.permissions)) return null;
  return <section className="space-y-3 border-t pt-3">
    <Button variant="outline" type="button" onClick={() => setOpen((value) => !value)}>Troca de Servidor</Button>
    {open && <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando conexões…</p>}><PanelWorkspace key={url} userId={user.id} mode="change" initialUrl={url} onMigrated={onMigrated} /></Suspense>}
  </section>;
}

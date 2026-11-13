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
  const [mode, setMode] = useState<"change" | "import" | null>(null);
  const canChange = areaAvailable("/troca-servidor", access.settings, access.master, access.permissions);
  const canImport = areaAvailable("/migracao", access.settings, access.master, access.permissions) && areaAvailable("/paineis", access.settings, access.master, access.permissions);
  if (!canChange && !canImport) return null;
  return <section className="space-y-3 border-t pt-3">
    <div className="flex flex-wrap gap-2">
      {canChange && <Button variant={mode === "change" ? "default" : "outline"} type="button" aria-pressed={mode === "change"} onClick={() => setMode((value) => value === "change" ? null : "change")}>Troca de Servidor</Button>}
      {canImport && <Button variant={mode === "import" ? "default" : "outline"} type="button" aria-pressed={mode === "import"} onClick={() => setMode((value) => value === "import" ? null : "import")}>Migração entre painéis</Button>}
    </div>
    {mode && (mode === "change" ? canChange : canImport) && <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando conexões…</p>}><PanelWorkspace key={`${mode}:${url}`} userId={user.id} mode={mode} initialUrl={url} playlistOnly={mode === "import"} onMigrated={(newUrl, name) => { setMode(null); onMigrated(newUrl, name); }} /></Suspense>}
  </section>;
}

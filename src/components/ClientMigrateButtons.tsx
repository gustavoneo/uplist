import { Suspense, useState } from "react";
import { ArrowRightLeft, Shuffle } from "lucide-react";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { areaAvailable } from "@/lib/admin";
import { playlistIdentity } from "@/lib/migration-targets";
import { PanelWorkspace } from "@/components/PanelWorkspace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Client card shortcuts: open the existing migration flows prefilled with the client's current list. */
export function ClientMigrateButtons({ userId, name, urls }: { userId: string; name: string; urls: string[] }) {
  const access = useAdministrativeAccess();
  const [mode, setMode] = useState<"change" | "import" | null>(null);
  const url = urls.find((u) => playlistIdentity(u));
  const canChange = areaAvailable("/troca-servidor", access.settings, access.master, access.permissions);
  const canImport = areaAvailable("/migracao", access.settings, access.master, access.permissions) && areaAvailable("/paineis", access.settings, access.master, access.permissions);
  if (!url || (!canChange && !canImport)) return null;
  return <>
    {canImport && <Button size="icon" className="h-8 w-8 rounded-lg bg-linear-to-br from-migrate to-migrate/80 text-white shadow-[0_4px_14px_-4px_var(--color-migrate)] hover:brightness-110" aria-label="Migrar de outro painel" title="Migrar de outro painel" onClick={() => setMode("import")}><Shuffle className="h-3.5 w-3.5" /></Button>}
    {canChange && <Button size="icon" className="h-8 w-8 rounded-lg bg-linear-to-br from-swap to-swap/80 text-white shadow-[0_4px_14px_-4px_var(--color-swap)] hover:brightness-110" aria-label="Trocar servidor interno" title="Trocar servidor interno" onClick={() => setMode("change")}><ArrowRightLeft className="h-3.5 w-3.5" /></Button>}
    <Dialog open={!!mode} onOpenChange={(o) => { if (!o) setMode(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mode === "import" ? "Migrar de outro painel" : "Trocar servidor no mesmo painel"}</DialogTitle>
          <DialogDescription>{mode === "import" ? `${name} · escolha o painel e o servidor para onde a lista atual deste cliente vai.` : `${name} · lista atual já preenchida.`}</DialogDescription>
        </DialogHeader>
        {mode && <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando conexões…</p>}>
          <PanelWorkspace key={`${mode}:${url}`} userId={userId} mode={mode} initialUrl={url} playlistOnly={mode === "import"} />
        </Suspense>}
      </DialogContent>
    </Dialog>
  </>;
}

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
    {canImport && <Button variant="outline" className="h-9 rounded-xl" onClick={() => setMode("import")}><Shuffle className="h-4 w-4" /> Migrar de outro painel</Button>}
    {canChange && <Button variant="outline" className="h-9 rounded-xl" onClick={() => setMode("change")}><ArrowRightLeft className="h-4 w-4" /> Trocar servidor interno</Button>}
    <Dialog open={!!mode} onOpenChange={(o) => { if (!o) setMode(null); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mode === "import" ? "Migrar de outro painel" : "Trocar servidor no mesmo painel"}</DialogTitle>
          <DialogDescription>{name} · lista atual já preenchida.</DialogDescription>
        </DialogHeader>
        {mode && <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando conexões…</p>}>
          <PanelWorkspace key={`${mode}:${url}`} userId={userId} mode={mode} initialUrl={url} />
        </Suspense>}
      </DialogContent>
    </Dialog>
  </>;
}

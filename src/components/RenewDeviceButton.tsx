import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { DollarSign, Loader2 } from "lucide-react";
import { getPanelConnection, prepareSigmaServerChange } from "@/lib/panels.functions";
import { panelCanTrySigma } from "@/lib/panels";
import { resolvePlaylistPanel } from "@/lib/panel-playlist-origin";
import { playlistIdentity } from "@/lib/migration-targets";
import { sigmaRenew, sigmaServerChange } from "@/lib/sigma-browser";
import { usePanelSessions } from "@/components/PanelSessions";
import { SigmaRenewDialog } from "@/components/SigmaRenewDialog";
import { Button } from "@/components/ui/button";

/** Icon-only renew on a client app: reads its saved list, finds the Sigma panel and customer, then asks to confirm with the credit cost. */
export function RenewDeviceButton({ userId, urls }: { userId: string; urls: string[] }) {
  const query = useQuery({ queryKey: ["panel-connection", userId], queryFn: () => getPanelConnection() });
  const { sessions } = usePanelSessions();
  const authorize = useServerFn(prepareSigmaServerChange);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<{ panel: { id: string; name: string }; token: string; customerId: string } | null>(null);
  const url = urls.find((u) => playlistIdentity(u));
  const panels = (query.data ?? []).filter((p) => p.engine === "sigma" && panelCanTrySigma(p) && sessions[p.id]);
  if (!url || !panels.length) return null;

  async function start() {
    if (!url || busy) return;
    setBusy(true);
    try {
      const access = async (id: string) => ({ origin: (await authorize({ data: { connectionId: id } })).origin, token: sessions[id]!.token });
      const id = await resolvePlaylistPanel(url, panels.map((p) => p.id),
        async (pid, page, username) => { const a = await access(pid); return sigmaServerChange.customers(a.origin, a.token, page, username, ""); },
        async (pid, cid) => { const a = await access(pid); return sigmaServerChange.playlist(a.origin, a.token, cid); },
        (pid) => panels.find((p) => p.id === pid)?.name ?? "Painel");
      const panel = panels.find((p) => p.id === id)!;
      const a = await access(id);
      const username = playlistIdentity(url)!.username;
      const found = (await sigmaRenew.find(a.origin, a.token, username)).customers.filter((c) => c.username === username);
      if (found.length !== 1) throw new Error("Não foi possível identificar o cliente no painel.");
      setTarget({ panel, token: a.token, customerId: found[0]!.id });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível localizar o cliente no painel."); }
    finally { setBusy(false); }
  }

  return <>
    <Button size="icon" disabled={busy} className="h-8 w-8 rounded-lg bg-linear-to-br from-success to-success/80 text-success-foreground shadow-[0_4px_14px_-4px_var(--color-success)] hover:brightness-110" aria-label="Renovar no painel" title="Renovar no painel" onClick={() => void start()}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <DollarSign className="h-4 w-4" />}
    </Button>
    {target && <SigmaRenewDialog open quick onOpenChange={(o) => { if (!o) setTarget(null); }} panel={target.panel} token={target.token} customerId={target.customerId} />}
  </>;
}

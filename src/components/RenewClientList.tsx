import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Loader2, UserRound } from "lucide-react";
import { prepareSigmaServerChange } from "@/lib/panels.functions";
import { sigmaRenew } from "@/lib/sigma-browser";
import type { X3Customer } from "@/lib/x3";
import { useServerArrival } from "@/hooks/use-server-arrival";
import { Input } from "@/components/ui/input";

const fmt = (v: string) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toLocaleDateString("pt-BR") : "—"; };

/** Read-only client list loaded as soon as a renewal panel is picked; rows drop in like the server list. */
export function RenewClientList({ panel, token, onPick }: { panel: { id: string }; token: string; onPick: (customerId: string, quick?: boolean) => void }) {
  const authorize = useServerFn(prepareSigmaServerChange);
  const [rows, setRows] = useState<X3Customer[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [q, setQ] = useState("");
  const ref = useServerArrival(revision, !!rows?.length, ".renew-client-row");

  useEffect(() => {
    let alive = true;
    (async () => {
      const { origin } = await authorize({ data: { connectionId: panel.id } });
      const list = await sigmaRenew.recent(origin, token);
      if (alive) { setRows(list); setRevision((r) => r + 1); }
    })().catch((e) => { if (alive) setError(e instanceof Error ? e.message : "Não foi possível ler os clientes."); });
    return () => { alive = false; };
  }, [panel.id, token]);

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!rows) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Carregando clientes…</p>;
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nenhum cliente neste painel.</p>;
  return <div className="space-y-2">
    <p className="text-sm font-medium">Clientes do painel ({rows.length})</p>
    <Input aria-label="Filtrar clientes" placeholder="Filtrar por usuário ou nome" value={q} onChange={(e) => setQ(e.target.value)} />
    <div ref={ref} className="grid max-h-[28rem] grid-cols-1 gap-2 overflow-y-auto p-1.5 sm:grid-cols-2 xl:grid-cols-3">
      {rows.filter((c) => { const t = q.trim().toLowerCase(); return !t || c.username.toLowerCase().includes(t) || (c.name ?? "").toLowerCase().includes(t); }).map((c) => <div key={c.id} role="button" tabIndex={0} onClick={() => onPick(c.id)} onKeyDown={(e) => { if (e.key === "Enter") onPick(c.id); }}
        className="renew-client-row trial-server-chip grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3 py-2 text-left">
        <span className="trial-server-icon grid size-9 shrink-0 place-items-center rounded-lg"><UserRound className="size-4" /></span>
        <span className="min-w-0"><span className="block truncate font-mono text-sm font-bold">{c.username}</span>
          <span className="block truncate text-xs text-muted-foreground">{c.name ? `${c.name} · ` : ""}vence {fmt(c.expiry)}</span></span>
        <ChevronRight className="size-4 shrink-0 opacity-60" />
      </div>)}
    </div>
  </div>;
}

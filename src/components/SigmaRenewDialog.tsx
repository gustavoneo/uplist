import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle2, Copy, Loader2, MessageCircle, RefreshCw, Search } from "lucide-react";
import { prepareSigmaServerChange } from "@/lib/panels.functions";
import { sigmaRenew } from "@/lib/sigma-browser";
import { renewMessage, type RenewCustomer, type RenewPackage, type RenewQuote, type RenewResult } from "@/lib/sigma-renew";
import type { X3Customer } from "@/lib/x3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; panel: { id: string; name: string }; token: string; customerId?: string; initialUsername?: string; inline?: boolean; quick?: boolean; onRenewed?: (r: RenewResult) => void };

const fmt = (v: string) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—"; };
const err = (e: unknown, f: string) => e instanceof Error ? e.message : f;

/** Sigma/X3 renewal (also turns a test into a paid plan). The paid write is sent once and never retried. */
export function SigmaRenewDialog({ open, onOpenChange, panel, token, customerId, initialUsername = "", inline = false, quick = false, onRenewed }: Props) {
  const authorize = useServerFn(prepareSigmaServerChange);
  const [username, setUsername] = useState(initialUsername);
  const [matches, setMatches] = useState<X3Customer[] | null>(null);
  const [scanned, setScanned] = useState(0);
  const [selectedId, setSelectedId] = useState(customerId ?? "");
  const [customer, setCustomer] = useState<RenewCustomer | null>(null);
  const [packages, setPackages] = useState<RenewPackage[] | null>(null);
  const [packageId, setPackageId] = useState("");
  const [connections, setConnections] = useState(1);
  const [quote, setQuote] = useState<RenewQuote | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState<RenewResult | null>(null);

  const origin = async () => (await authorize({ data: { connectionId: panel.id } })).origin;

  useEffect(() => {
    if (!open || !selectedId) return;
    let alive = true;
    setCustomer(null); setPackages(null); setQuote(null); setError("");
    (async () => {
      const o = await origin();
      const c = await sigmaRenew.customer(o, token, selectedId);
      const list = c.serverId ? await sigmaRenew.packages(o, token, c.serverId) : [];
      if (!alive) return;
      setCustomer(c); setPackages(list);
      const current = list.find((p) => p.id === c.packageId);
      const first = current ?? list[0];
      setPackageId(first?.id ?? ""); setConnections(current ? c.connections : first?.connections ?? c.connections);
    })().catch((e) => { if (alive) setError(err(e, "Não foi possível ler o cliente.")); });
    return () => { alive = false; };
  }, [open, selectedId, token, panel.id]);

  useEffect(() => {
    if (!customer || !packageId || sent) return;
    let alive = true;
    setQuote(null); setConfirming(false);
    origin().then((o) => sigmaRenew.quote(o, token, { customerId: customer.id, package_id: packageId, connections }))
      .then((q) => { if (alive) { setQuote(q); if (quick) setConfirming(true); } }, (e) => { if (alive) setError(err(e, "Não foi possível calcular os créditos.")); });
    return () => { alive = false; };
  }, [customer?.id, packageId, connections]);

  // Opened from the test history: look the username up right away.
  useEffect(() => { if (open && initialUsername && !customerId) void find(); }, []);

  async function find() {
    if (!username.trim() || busy) return;
    setBusy(true); setError(""); setMatches(null);
    try {
      const r = await sigmaRenew.find(await origin(), token, username.trim());
      setMatches(r.customers); setScanned(r.scanned);
      const term = username.trim().toLowerCase();
      const exact = r.customers.filter((c) => c.username.trim().toLowerCase() === term);
      if (exact.length === 1) setSelectedId(exact[0]!.id);
      else if (r.customers.length === 1) setSelectedId(r.customers[0]!.id);
    } catch (e) { setError(err(e, "Não foi possível buscar o cliente.")); } finally { setBusy(false); }
  }

  async function renew() {
    if (!customer || !packageId || !quote || sent) return;
    setSent(true); setBusy(true); setError("");
    try {
      const r = await sigmaRenew.renew(await origin(), token, { customerId: customer.id, package_id: packageId, connections });
      setResult(r); onRenewed?.(r); toast.success("Cliente renovado no painel");
    } catch (e) {
      // Never retried: the panel may already have charged the credits.
      setError(`${err(e, "Falha na renovação.")} Confira o cliente no painel antes de tentar de novo.`);
    } finally { setBusy(false); setConfirming(false); }
  }

  const pkg = packages?.find((p) => p.id === packageId);
  const message = result ? renewMessage(result, quote?.days ?? 0) : "";
  const phone = (result?.whatsapp ?? "").replace(/\D/g, "");
  const copy = () => navigator.clipboard.writeText(message).then(() => toast.success("Mensagem copiada"), () => toast.error("Não foi possível copiar"));

  const title = <><RefreshCw className="size-4 text-primary" />Renovar no painel</>;
  const description = `${panel.name} · também transforma um teste em plano pago.`;
  const body = <>

      {result ? <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success/5 p-4">
          <CheckCircle2 className="size-6 shrink-0 text-success" />
          <div className="min-w-0"><p className="font-semibold">Renovado com sucesso</p>
            <p className="truncate text-sm text-muted-foreground">{result.username} · {result.pkg}</p></div>
        </div>
        <p className="flex items-center gap-2 text-sm"><CalendarCheck className="size-4 text-primary" />Próximo vencimento: <strong>{fmt(result.expiresAt)}</strong></p>
        <p className="text-xs text-muted-foreground">Usuário, senha e lista continuam os mesmos; não precisa enviar nada de novo para o aparelho.</p>
        <pre className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-xs">{message}</pre>
      </div> : <div className="space-y-4">
        {!customerId && <div className="space-y-1">
          <Label htmlFor="renew-user">Usuário ou nome do cliente</Label>
          <div className="flex gap-2">
            <Input id="renew-user" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void find(); }} maxLength={160} />
            <Button variant="outline" onClick={find} disabled={busy || !username.trim()}><Search className="size-4" />Buscar</Button>
          </div>
          {matches && !matches.length && <p className="text-sm text-muted-foreground">Nenhum cliente encontrado. {scanned ? `Esta conexão enxergou ${scanned} cliente(s) no painel e nenhum tem esse usuário ou nome.` : "Esta conexão não enxergou nenhum cliente no painel — confira se ela usa a mesma conta de revenda onde o cliente está."}</p>}
          {matches && matches.length > 1 && !selectedId && <div className="divide-y rounded-lg border">
            {matches.slice(0, 10).map((m) => <button key={m.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => setSelectedId(m.id)}>
              <span className="font-mono">{m.username}</span>{m.name ? ` · ${m.name}` : ""}<span className="block text-xs text-muted-foreground">{m.server} · vence {fmt(m.expiry)}</span>
            </button>)}
          </div>}
        </div>}

        {selectedId && !customer && !error && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Lendo cliente…</p>}
        {customer && <>
          <dl className="grid grid-cols-2 gap-2 rounded-lg border bg-background p-3 text-sm">
            <div className="col-span-2 min-w-0"><dt className="text-xs text-muted-foreground">Cliente</dt><dd className="truncate font-medium"><span className="font-mono">{customer.username}</span>{customer.name ? ` · ${customer.name}` : ""}</dd></div>
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">Servidor</dt><dd className="truncate font-medium">{customer.server || "—"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Vence</dt><dd className="font-medium">{fmt(customer.expiresAt)}{customer.isTrial ? " · teste" : ""}</dd></div>
          </dl>
          {packages && !packages.length ? <p className="text-sm text-muted-foreground">Este servidor não tem planos pagos disponíveis.</p> : <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
            <div className="min-w-0 space-y-1"><Label>Plano</Label>
              <Select value={packageId} onValueChange={(v) => { setPackageId(v); const p = packages?.find((x) => x.id === v); if (p) setConnections(p.connections); }}>
                <SelectTrigger><SelectValue placeholder="Selecione o plano" /></SelectTrigger>
                <SelectContent className="max-h-80">{(packages ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select></div>
            <div className="space-y-1"><Label htmlFor="renew-conn">Telas</Label>
              <Input id="renew-conn" type="number" min={1} max={10} value={connections} onChange={(e) => setConnections(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} /></div>
          </div>}
          {pkg && <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
            {quote ? <>Custo: <strong>{quote.credits} crédito{quote.credits === 1 ? "" : "s"}</strong>{quote.days ? ` · ${quote.days} dias` : ""} · {quote.connections || connections} tela{(quote.connections || connections) > 1 ? "s" : ""}</>
              : <span className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Calculando créditos…</span>}
          </div>}
          {confirming && quote && <div className="space-y-2 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm">
            <p>Confirmar a renovação de <strong>{customer.username}</strong> no servidor <strong>{customer.server || "—"}</strong>, plano <strong>{pkg?.name}</strong>? Serão descontados <strong>{quote.credits} crédito{quote.credits === 1 ? "" : "s"}</strong> do painel.</p>
            <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancelar</Button>
              <Button size="sm" onClick={renew} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Confirmar</Button></div>
          </div>}
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>}

      <DialogFooter className="flex-wrap gap-2">
        {result ? <>
          <Button variant="outline" onClick={copy}><Copy className="size-4" />Copiar mensagem</Button>
          <Button asChild><a href={`https://wa.me/${phone ? (phone.length <= 11 ? `55${phone}` : phone) : ""}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer"><MessageCircle className="size-4" />WhatsApp</a></Button>
        </> : <Button onClick={() => setConfirming(true)} disabled={!quote || sent || confirming}><RefreshCw className="size-4" />Renovar</Button>}
        <Button variant="ghost" onClick={() => onOpenChange(false)}>Fechar</Button>
      </DialogFooter>
  </>;
  if (inline) return <section ref={(el) => { el?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }} className="playlist-arrive space-y-4 rounded-xl border bg-card p-4 sm:p-5">
    <div><h3 className="flex items-center gap-2 font-semibold">{title}</h3><p className="text-sm text-muted-foreground">{description}</p></div>
    {body}
  </section>;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {body}
    </DialogContent>
  </Dialog>;
}

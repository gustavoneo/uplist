import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Link2, Loader2, Plus, X, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { createResellerRegistrationLink, listResellerRegistrationLinks, cancelResellerRegistrationLink, removeRegistrationInvite } from "@/lib/reseller.functions";
import { fmtDate, StatusBadge } from "./ResellerUI";

export function ResellerRegistrationLinks({ userId, suspended, kind = "client" }: { userId: string; suspended: boolean; kind?: "client" | "sub_master" }) {
  const create = useServerFn(createResellerRegistrationLink);
  const read = useServerFn(listResellerRegistrationLinks);
  const cancel = useServerFn(cancelResellerRegistrationLink);
  const remove = useServerFn(removeRegistrationInvite);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const cache = useQueryClient();
  const key = ["reseller-registration-links", userId];
  const q = useQuery({ queryKey: key, queryFn: () => read(), select: (rows) => rows.filter((r) => (r.kind ?? "client") === kind) });
  const sub = kind === "sub_master";
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const lock = useRef(false);
  const run = async (op: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await op(); await cache.invalidateQueries({ queryKey: key }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível concluir."); }
    finally { lock.current = false; setBusy(false); }
  };
  return <section className="space-y-5 border-b pb-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div><h2 className="flex items-center gap-2 text-lg font-bold"><Link2 className="h-5 w-5 text-primary" />{sub ? "Convidar Sub-revenda" : "Convidar cliente final"}</h2><p className="mt-1 text-sm text-muted-foreground">{sub ? "Parceiro com painel de revenda e carteira própria" : "Cliente que usa o UpLIST · Nome, telefone, e-mail e senha"}</p></div>
      <Button disabled={busy || suspended} onClick={() => run(async () => { const result = await create({ data: { kind } }); setLink(new URL(result.path, window.location.origin).href); toast.success("Link de cadastro criado."); })}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Criar link de cadastro</Button>
    </div>
    {link && <div className="flex min-w-0 gap-2"><Input aria-label="Link de cadastro do revendedor" readOnly value={link} className="min-w-0" /><Button variant="outline" size="icon" className="shrink-0" aria-label="Copiar link" title="Copiar link" onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success("Link copiado."); } catch { toast.error("Não foi possível copiar. Selecione o link."); } }}><Copy className="h-4 w-4" /></Button></div>}
    {q.isError ? <div><p role="alert" className="text-sm text-destructive">Não foi possível carregar os links.</p><Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div> : q.isPending ? <p className="text-sm text-muted-foreground">Carregando links…</p> : q.data.length ? <div className="resale-table-wrap"><table className="w-full text-left text-sm"><thead className="border-b"><tr><th className="py-3 pr-4">Cadastro</th><th className="py-3 pr-4">Criado</th><th className="py-3 pr-4">Expira</th><th className="py-3 pr-4">Status</th><th className="py-3 text-right">Ação</th></tr></thead><tbody>{q.data.map((i) => {
      const status = i.status === "pending" && new Date(i.expires_at).getTime() <= Date.now() ? "expired" : i.status;
      return <tr key={i.id} className="border-b"><td data-label="Cadastro" className="max-w-64 break-words py-3 pr-4">{i.invited_email ?? "Aguardando cadastro"}</td><td data-label="Criado" className="whitespace-nowrap py-3 pr-4">{fmtDate(i.created_at)}</td><td data-label="Expira" className="whitespace-nowrap py-3 pr-4">{fmtDate(i.expires_at)}</td><td data-label="Status" className="py-3 pr-4"><StatusBadge status={status} /></td><td data-label="Ação" className="py-3 text-right"><div className="flex items-center justify-end gap-1">{status === "pending" && <Button variant="ghost" size="icon" title="Cancelar link" aria-label="Cancelar link" disabled={busy || suspended} onClick={() => setCancelId(i.id)}><X className="h-4 w-4" /></Button>}<Button variant="ghost" size="icon" title="Apagar convite" aria-label="Apagar convite" disabled={busy || suspended} onClick={() => setRemoveId(i.id)}><Trash2 className="h-4 w-4" /></Button></div></td></tr>;
    })}</tbody></table></div> : <p className="text-sm text-muted-foreground">Nenhum link de cadastro criado.</p>}
    <AlertDialog open={!!cancelId} onOpenChange={(open) => !open && !busy && setCancelId(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancelar link de cadastro?</AlertDialogTitle><AlertDialogDescription>Este link não poderá concluir novos cadastros. Contas já vinculadas permanecem intactas.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={() => run(async () => { if (!cancelId) return; await cancel({ data: { inviteId: cancelId } }); setCancelId(null); setLink(""); toast.success("Link cancelado."); })}>Cancelar link</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!removeId} onOpenChange={(open) => !open && !busy && setRemoveId(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Apagar convite enviado?</AlertDialogTitle><AlertDialogDescription>O convite sairá desta lista. Se estiver pendente, o link será cancelado. Contas e assinaturas já vinculadas não serão alteradas.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy || suspended} onClick={() => run(async () => { if (!removeId) return; await remove({ data: { inviteId: removeId, kind: "client" } }); setRemoveId(null); setLink(""); toast.success("Convite apagado da lista."); })}>Apagar convite</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
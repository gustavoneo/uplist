import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Link2, Loader2, X, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { createMasterRegistrationInvite, listMasterRegistrationInvites, cancelMasterRegistrationInvite, removeRegistrationInvite } from "@/lib/reseller.functions";
import { fmtDate } from "@/components/ResellerUI";

export function MasterRegistrationInvites({ userId }: { userId: string }) {
  const create = useServerFn(createMasterRegistrationInvite);
  const list = useServerFn(listMasterRegistrationInvites);
  const cancel = useServerFn(cancelMasterRegistrationInvite);
  const remove = useServerFn(removeRegistrationInvite);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const cache = useQueryClient();
  const key = ["master-registration-invites", userId];
  const q = useQuery({ queryKey: key, queryFn: () => list() });
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [cancelling, setCancelling] = useState<{ id: string; email: string } | null>(null);
  return <section className="space-y-4 border-b pb-5">
    <h2 className="flex items-center gap-2 text-lg font-bold"><Link2 className="h-5 w-5 text-primary" />Convite para novo Master</h2>
    <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={async (event) => {
      event.preventDefault();
      if (lock.current) return;
      lock.current = true; setBusy(true); setLink("");
      try { const result = await create({ data: { email } }); setLink(new URL(result.path, window.location.origin).href); setEmail(""); await cache.invalidateQueries({ queryKey: key }); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível gerar o convite."); }
      finally { lock.current = false; setBusy(false); }
    }}>
      <div className="min-w-0 flex-1"><label htmlFor="master-invite-email" className="mb-2 block text-sm font-medium">E-mail do parceiro</label><Input id="master-invite-email" type="email" required maxLength={254} value={email} disabled={busy} onChange={(event) => setEmail(event.target.value)} /></div>
      <Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}Gerar convite</Button>
    </form>
    {link && <div className="flex min-w-0 items-center gap-2"><Input aria-label="Link de cadastro do Master" value={link} readOnly /><Button variant="outline" size="icon" title="Copiar convite" aria-label="Copiar convite" onClick={async () => { try { await navigator.clipboard.writeText(link); toast.success("Convite copiado."); } catch { toast.error("Não foi possível copiar. Selecione o link para copiar."); } }}><Copy className="h-4 w-4" /></Button></div>}
    {q.isPending ? <p className="text-sm text-muted-foreground">Carregando convites…</p> : q.isError ? <div><p role="alert">Não foi possível carregar os convites de Master.</p><Button variant="outline" onClick={() => q.refetch()}>Tentar novamente</Button></div> : <ul className="divide-y">
      {q.data?.map((invite) => {
        const pending = invite.status === "pending" && new Date(invite.expires_at).getTime() > Date.now();
        return <li key={invite.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div className="min-w-0"><p className="break-words font-medium">{invite.email}</p><p className="text-muted-foreground">{invite.status === "accepted" ? "Aceito" : invite.status === "cancelled" ? "Cancelado" : pending ? `Válido até ${fmtDate(invite.expires_at)}` : "Expirado"}</p></div><div className="flex shrink-0 gap-1">{pending && <Button variant="ghost" size="icon" disabled={busy} title="Cancelar convite" aria-label={`Cancelar convite de ${invite.email}`} onClick={() => setCancelling(invite)}><X className="h-4 w-4" /></Button>}<Button variant="ghost" size="icon" title="Apagar convite" aria-label={`Apagar convite de ${invite.email}`} disabled={busy} onClick={() => setRemoveId(invite.id)}><Trash2 className="h-4 w-4" /></Button></div></li>;
      })}
    </ul>}
    <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && !busy && setCancelling(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancelar convite?</AlertDialogTitle><AlertDialogDescription>O convite de {cancelling?.email} deixará de liberar o cadastro como Master.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={async () => {
      if (!cancelling || lock.current) return;
      lock.current = true; setBusy(true);
      try { await cancel({ data: { inviteId: cancelling.id } }); setCancelling(null); await cache.invalidateQueries({ queryKey: key }); toast.success("Convite cancelado."); }
      catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível cancelar."); }
      finally { lock.current = false; setBusy(false); }
    }}>Cancelar convite</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AlertDialog open={!!removeId} onOpenChange={(open) => !open && !busy && setRemoveId(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Apagar convite enviado?</AlertDialogTitle><AlertDialogDescription>O convite sairá da lista; convites pendentes serão cancelados. Masters já cadastrados e suas contas permanecerão intactos.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Voltar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={async () => { if (!removeId || lock.current) return; lock.current = true; setBusy(true); try { await remove({ data: { inviteId: removeId, kind: "master" } }); setRemoveId(null); setLink(""); await cache.invalidateQueries({ queryKey: key }); toast.success("Convite apagado da lista."); } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível apagar."); } finally { lock.current = false; setBusy(false); } }}>Apagar convite</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
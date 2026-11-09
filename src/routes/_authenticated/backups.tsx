import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CloudUpload, CloudDownload, FileJson, FileSpreadsheet, Upload, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { BACKUP_STATUS_KEY, buildBackup, mergeValue, parseBackup, summarize, type BackupData, type BackupStatus } from "@/lib/backup";
import { fetchLatestBackup, syncBackupNow } from "@/lib/backup.functions";
import { findApp } from "@/lib/app-catalog";

export const Route = createFileRoute("/_authenticated/backups")({
  head: () => ({
    meta: [
      { title: "Backups & Restauração — UpLIST" },
      { name: "description", content: "Faça backup dos seus clientes e DNS na nuvem ou no computador e restaure quando precisar." },
      { property: "og:title", content: "Backups & Restauração — UpLIST" },
      { property: "og:description", content: "Backup na nuvem e local dos seus dados do UpLIST." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BackupsPage,
});

const today = () => new Date().toISOString().slice(0, 10);

async function loadMine() {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error("Sessão expirada");
  const { data, error } = await supabase.from("user_store").select("key, value").eq("user_id", uid);
  if (error) throw new Error(error.message);
  return { uid, rows: data ?? [] };
}

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function BackupsPage() {
  const sync = useServerFn(syncBackupNow);
  const latest = useServerFn(fetchLatestBackup);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, setPending] = useState<{ data: BackupData; source: string; date?: string | null } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void loadMine().then(({ rows }) => setStatus((rows.find((r) => r.key === BACKUP_STATUS_KEY)?.value as BackupStatus | undefined) ?? null)).catch(() => {}); }, []);

  const run = async (k: string, fn: () => Promise<void>) => {
    setBusy(k);
    try { await fn(); } catch (e) { toast.error("Algo deu errado", { description: (e as Error).message }); }
    finally { setBusy(null); }
  };

  const syncNow = () => run("sync", async () => {
    const s = await sync();
    setStatus(s);
    if (s.ok) toast.success("Backup enviado para a nuvem"); else toast.error("Falha ao enviar para a nuvem", { description: s.error });
  });

  const fromCloud = () => run("cloud", async () => {
    const r = await latest();
    if (!r.ok) { toast.error(r.error); return; }
    const d = parseBackup(JSON.parse(r.data));
    if (!d) { toast.error("O backup da nuvem está em um formato inválido"); return; }
    setPending({ data: d, source: "nuvem", date: r.updated_at });
  });

  const downloadJson = () => run("json", async () => {
    const { rows } = await loadMine();
    const payload = { app: "UpLIST", exported_at: new Date().toISOString(), data: buildBackup(rows) };
    download(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `backup-uplist-${today()}.json`);
  });

  const downloadXlsx = () => run("xlsx", async () => {
    const XLSX = await import("xlsx");
    const { rows } = await loadMine();
    const d = buildBackup(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.clientes.map((c) => ({
      Cliente: c.name, WhatsApp: c.whatsapp ?? "", Aplicativo: findApp(c.appId)?.name ?? c.appId, MAC: c.mac,
      "Device Key": c.key, Observação: c.notes ?? "", Playlists: c.playlists.map((p) => p.name).join(", "),
      "Último acesso": c.lastAccess ? new Date(c.lastAccess).toLocaleString("pt-BR") : "",
    }))), "Clientes");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d.dns.map((x) => ({ Servidor: x.name, DNS: x.url }))), "DNS Própria");
    XLSX.writeFile(wb, `dados-uplist-${today()}.xlsx`);
  });

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const d = parseBackup(JSON.parse(await f.text()));
      if (!d) { toast.error("Arquivo inválido", { description: "Esse arquivo não é um backup do UpLIST." }); return; }
      setPending({ data: d, source: "arquivo" });
    } catch { toast.error("Não consegui ler esse arquivo"); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  };

  const apply = () => run("apply", async () => {
    if (!pending) return;
    const { uid, rows } = await loadMine();
    const now = new Date().toISOString();
    const upserts = Object.entries(pending.data.store).map(([key, value]) => ({
      user_id: uid, key, updated_at: now,
      value: mergeValue(rows.find((r) => r.key === key)?.value, value) as Json,
    }));
    if (upserts.length) {
      const { error } = await supabase.from("user_store").upsert(upserts);
      if (error) throw new Error(error.message);
    }
    setPending(null);
    toast.success("Backup restaurado");
    setTimeout(() => window.location.reload(), 800);
  });

  const Spin = ({ k, icon: Icon }: { k: string; icon: typeof Upload }) => busy === k ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />;

  return (
    <div className="w-full space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-black">Backups & Restauração</h1>
        <p className="text-sm text-muted-foreground">Seus clientes, aparelhos e DNS próprias ficam guardados com segurança. Um backup automático é feito todo dia de madrugada.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-bold"><CloudUpload className="h-5 w-5 text-primary" /> Nuvem</h2>
          <p className="text-sm text-muted-foreground">
            Último envio: {status ? `${new Date(status.at).toLocaleString("pt-BR")} — ${status.ok ? "sucesso" : `falhou (${status.error ?? "erro"})`}` : "nenhum ainda"}
          </p>
          <Button className="w-full" onClick={syncNow} disabled={!!busy}><Spin k="sync" icon={CloudUpload} /> Sincronizar com a Nuvem agora</Button>
          <Button className="w-full" variant="outline" onClick={fromCloud} disabled={!!busy}><Spin k="cloud" icon={CloudDownload} /> Restaurar último da Nuvem</Button>
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-bold"><FileJson className="h-5 w-5 text-primary" /> Exportação local</h2>
          <p className="text-sm text-muted-foreground">Baixe uma cópia no seu computador ou celular.</p>
          <Button className="w-full" variant="outline" onClick={downloadJson} disabled={!!busy}><Spin k="json" icon={FileJson} /> Baixar Backup (.json)</Button>
          <Button className="w-full" variant="outline" onClick={downloadXlsx} disabled={!!busy}><Spin k="xlsx" icon={FileSpreadsheet} /> Exportar Planilha Excel (.xlsx)</Button>
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className="flex items-center gap-2 font-bold"><Upload className="h-5 w-5 text-primary" /> Restaurar arquivo</h2>
          <button type="button" onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pickFile(e.dataTransfer.files[0]); }}
            className="grid w-full place-items-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm text-muted-foreground hover:bg-muted">
            <Upload className="h-6 w-6" /> Clique ou arraste o arquivo .json do backup
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void pickFile(e.target.files?.[0])} />
        </section>
      </div>

      <Dialog open={!!pending} onOpenChange={(o) => { if (!o && busy !== "apply") setPending(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar backup da {pending?.source}</DialogTitle>
            <DialogDescription>{pending?.date ? `Backup de ${new Date(pending.date).toLocaleString("pt-BR")}` : "Confira o que será restaurado."}</DialogDescription>
          </DialogHeader>
          {pending && (
            <ul className="space-y-1 text-sm">
              {summarize(pending.data).map((s) => <li key={s.label} className="flex justify-between rounded-lg bg-muted px-3 py-2"><span>{s.label}</span><b>{s.count}</b></li>)}
            </ul>
          )}
          <p className="flex gap-2 rounded-lg border p-3 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" /> Os registros existentes serão atualizados e novos registros serão criados. Nenhum dado fora do arquivo será excluído.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)} disabled={busy === "apply"}>Cancelar</Button>
            <Button onClick={apply} disabled={busy === "apply"}><Spin k="apply" icon={ShieldCheck} /> {busy === "apply" ? "Restaurando..." : "Restaurar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

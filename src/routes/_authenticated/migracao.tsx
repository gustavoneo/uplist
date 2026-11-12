import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { X3ImportMigration } from "@/components/X3ImportMigration";
import { x3, X3_TOKEN_KEY } from "@/lib/x3";
import { getAdminAccess } from "@/lib/admin.functions";
import { areaAvailable } from "@/lib/admin";

export const Route = createFileRoute("/_authenticated/migracao")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!areaAvailable("/migracao", access.settings, access.master, access.permissions)) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Migração para o X3 | UpLIST" },
      { name: "description", content: "Traga clientes de outros servidores para o Painel X3." },
      { property: "og:title", content: "Migração para o X3 — UpLIST" },
      { property: "og:description", content: "Importe listas antigas e migre para o X3." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Migracao,
});

function Migracao() {
  const [token, setToken, ready] = useCloudStore<string>(X3_TOKEN_KEY, "");
  const [draft, setDraft] = useState("");
  const [connecting, setConnecting] = useState(false);
  const connect = async () => {
    setConnecting(true);
    try { await x3.me(draft.trim()); setToken(draft.trim()); toast.success("Token do X3 conectado"); }
    catch { toast.error("Token inválido ou conexão indisponível."); }
    finally { setConnecting(false); }
  };
  const [urls, setUrls] = useState("");
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-black">Migração</h1><p className="text-sm text-muted-foreground">Cole as listas antigas (uma por linha), escolha servidor e plano. Créditos só são gastos ao confirmar.</p></div>
      <form className="flex max-w-2xl flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void connect(); }}><Input aria-label="Seu token de acesso do X3" type="password" autoComplete="off" placeholder="Seu token de acesso do X3" value={draft} onChange={(event) => setDraft(event.target.value)} disabled={!ready || connecting} /><Button type="submit" disabled={!ready || connecting || !draft.trim()}>{connecting ? "Conectando…" : token ? "Alterar token" : "Conectar token"}</Button></form>
      {token && (
        <div className="max-w-2xl space-y-3 rounded-xl border bg-card p-4">
          <textarea className="min-h-32 w-full rounded-md border bg-background p-3 font-mono text-xs" placeholder="http://servidor/get.php?username=...&password=..." value={urls} onChange={(e) => setUrls(e.target.value)} />
          <X3ImportMigration token={token} urls={urls} onDone={(m3u, srv, u) => setDone((d) => [...d, `${u} → ${srv}${m3u ? ` · ${m3u}` : ""}`])} />
          {done.map((d) => <div key={d} className="break-all font-mono text-xs text-muted-foreground">{d}</div>)}
        </div>
      )}
    </div>
  );
}

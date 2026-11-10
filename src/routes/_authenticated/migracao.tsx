import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { X3ImportMigration } from "@/components/X3ImportMigration";
import { isX3Owner, X3_TOKEN_KEY } from "@/lib/x3";

export const Route = createFileRoute("/_authenticated/migracao")({
  beforeLoad: ({ context }) => {
    if (!isX3Owner((context as { user?: { email?: string } }).user?.email)) throw redirect({ to: "/" });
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
  const [token] = useCloudStore<string>(X3_TOKEN_KEY, "");
  const [urls, setUrls] = useState("");
  const [done, setDone] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-black">Migração</h1><p className="text-sm text-muted-foreground">Cole as listas antigas (uma por linha), escolha servidor e plano. Créditos só são gastos ao confirmar.</p></div>
      {!token ? <p className="text-sm">Conecte seu token no menu Painel X3 primeiro.</p> : (
        <div className="max-w-2xl space-y-3 rounded-xl border bg-card p-4">
          <textarea className="min-h-32 w-full rounded-md border bg-background p-3 font-mono text-xs" placeholder="http://servidor/get.php?username=...&password=..." value={urls} onChange={(e) => setUrls(e.target.value)} />
          <X3ImportMigration token={token} urls={urls} onDone={(m3u, srv, u) => setDone((d) => [...d, `${u} → ${srv}${m3u ? ` · ${m3u}` : ""}`])} />
          {done.map((d) => <div key={d} className="break-all font-mono text-xs text-muted-foreground">{d}</div>)}
        </div>
      )}
    </div>
  );
}

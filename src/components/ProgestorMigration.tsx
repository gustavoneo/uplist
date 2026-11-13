import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { checkPanelMigration, importPanelMigration } from "@/lib/panels.functions";
import type { PanelMigrationCheck } from "@/lib/panels";

export function ProgestorMigration({ connectionId }: { connectionId: string }) {
  const check = useServerFn(checkPanelMigration);
  const importLine = useServerFn(importPanelMigration);
  const [url, setUrl] = useState("");
  const [preview, setPreview] = useState<PanelMigrationCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[]>([]);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha na migração.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-2xl space-y-3">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () =>
            setPreview(await check({ data: { connectionId, url: url.trim() } })),
          );
        }}
      >
        <Input
          aria-label="Lista antiga"
          placeholder="http://servidor/get.php?username=...&password=..."
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setPreview(null);
          }}
          disabled={busy}
        />
        <Button type="submit" disabled={busy || !url.trim()}>
          {busy && !preview ? "Verificando…" : "Verificar"}
        </Button>
      </form>
      {preview && (
        <div className="space-y-2 rounded-lg border p-3 text-sm">
          <p>
            Linha <b>{preview.user}</b> · origem <b>{preview.origin}</b> · {preview.screens} telas ·{" "}
            {preview.days} dias
          </p>
          <p>
            Custo: <b>{preview.cost} créditos</b>
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const r = await importLine({ data: { connectionId, url: url.trim() } });
                toast.success(`Criado: ${r.user}`);
                setDone((d) => [`${r.user} · custo ${r.cost} · saldo ${r.balance}`, ...d]);
                setPreview(null);
                setUrl("");
              })
            }
          >
            {busy ? "Migrando…" : "Confirmar migração"}
          </Button>
        </div>
      )}
      {done.map((d) => (
        <div key={d} className="font-mono text-xs text-muted-foreground">
          {d}
        </div>
      ))}
    </div>
  );
}

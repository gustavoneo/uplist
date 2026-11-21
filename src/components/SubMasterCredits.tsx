import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { transferSubMasterCredits } from "@/lib/reseller.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Sub = { id: string; name: string | null; email: string | null; phone: string | null; status: string; balance: number; clients: number };
type Parent = { name: string | null; phone: string | null } | null;

export function useParentMaster(userId: string) {
  return useQuery({
    queryKey: ["reseller-parent", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reseller_my_parent");
      if (error) throw error;
      return (data ?? null) as Parent;
    },
  });
}

export function ParentMasterNotice({ parent }: { parent: NonNullable<Parent> }) {
  const digits = (parent.phone ?? "").replace(/\D/g, "");
  return (
    <div className="rounded-lg border bg-card p-4 text-sm">
      <p className="font-semibold">Você é Sub-revenda de {parent.name ?? "seu Master"}.</p>
      <p className="mt-1 text-muted-foreground">Seus créditos são comprados diretamente com o seu Master, que transfere o saldo para a sua carteira.</p>
      {digits && (
        <Button asChild className="mt-3" size="sm">
          <a href={`https://wa.me/${digits.length <= 11 ? "55" + digits : digits}`} target="_blank" rel="noreferrer">Pedir créditos pelo WhatsApp</a>
        </Button>
      )}
    </div>
  );
}

export function SubMasterCredits({ userId, balance, disabled, onDone, showEmpty }: { userId: string; balance: number; disabled?: boolean; onDone: () => void; showEmpty?: boolean }) {
  const cache = useQueryClient();
  const key = ["reseller-submasters", userId];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("reseller_my_submasters");
      if (error) throw error;
      return (data ?? []) as Sub[];
    },
  });
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const send = useServerFn(transferSubMasterCredits);
  if (!q.data?.length) return showEmpty && q.isSuccess ? <p className="text-sm text-muted-foreground">Você ainda não tem Sub-revendas.</p> : null;
  const transfer = async (sub: Sub) => {
    const amount = Number(amounts[sub.id]);
    if (!Number.isInteger(amount) || amount <= 0) { toast.error("Informe uma quantidade válida."); return; }
    if (amount > balance) { toast.error("Saldo insuficiente."); return; }
    setBusy(sub.id);
    try {
      await send({ data: { subId: sub.id, amount, requestId: crypto.randomUUID() } });
      toast.success(`${amount} crédito(s) transferido(s) para ${sub.name ?? sub.email ?? "Sub-revenda"}.`);
      setAmounts((a) => ({ ...a, [sub.id]: "" }));
      await cache.invalidateQueries({ queryKey: key });
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível transferir.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Users className="h-5 w-5" />Sub-revendas</h2>
      <p className="text-sm text-muted-foreground">Transfira créditos da sua carteira para suas Sub-revendas.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {q.data.map((s) => (
          <div key={s.id} className="rounded-lg border bg-card p-4">
            <p className="font-semibold break-words">{s.name ?? s.email}</p>
            {s.name && s.email && <p className="text-xs text-muted-foreground break-all">{s.email}</p>}
            <p className="mt-2 text-sm">Saldo: <b>{s.balance}</b> · Clientes: <b>{s.clients}</b></p>
            <div className="mt-3 flex gap-2">
              <Input type="number" min={1} inputMode="numeric" placeholder="Créditos" aria-label={`Créditos para ${s.name ?? s.email}`} value={amounts[s.id] ?? ""} onChange={(e) => setAmounts((a) => ({ ...a, [s.id]: e.target.value }))} disabled={disabled || busy === s.id} />
              <Button onClick={() => transfer(s)} disabled={disabled || busy === s.id}>Repor créditos</Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

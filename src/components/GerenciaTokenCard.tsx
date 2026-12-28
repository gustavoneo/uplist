import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { removeGerenciaToken, saveGerenciaToken, testGerenciaToken } from "@/lib/owner-settings.functions";

type Status = { hint: string | null; updatedAt: string | null; fallback: boolean; expiresAt: string | null; autoRenew: boolean };
const brTime = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function GerenciaTokenCard({ status }: { status: Status }) {
  const qc = useQueryClient();
  const [token, setToken] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const save = useServerFn(saveGerenciaToken), test = useServerFn(testGerenciaToken), remove = useServerFn(removeGerenciaToken);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["owner-settings-status"] }), qc.invalidateQueries({ queryKey: ["gerencia-connection"] })]);
  const saving = useMutation({
    mutationFn: () => save({ data: { token } }),
    onSuccess: async (r) => { setToken(""); setResult({ ok: true, text: `Conectado: ${r.apps} apps disponíveis${r.paused ? " (loja pausada no fornecedor)" : ""}.` }); toast.success("Token salvo e testado."); await refresh(); },
    onError: (e) => setResult({ ok: false, text: e instanceof Error ? e.message : "Não foi possível salvar." }),
  });
  const testing = useMutation({
    mutationFn: () => test(),
    onSuccess: (r) => setResult(r.ok ? { ok: true, text: `Conectado (${r.source === "painel" ? "token desta tela" : "token reserva"}): ${r.apps} apps${r.paused ? ", loja pausada no fornecedor" : ""}.` } : { ok: false, text: r.error ?? "Falha na conexão." }),
    onError: (e) => setResult({ ok: false, text: e instanceof Error ? e.message : "Falha no teste." }),
  });
  const removing = useMutation({ mutationFn: () => remove(), onSuccess: async () => { setResult(null); toast.success("Token removido."); await refresh(); } });
  const busy = saving.isPending || testing.isPending || removing.isPending;
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
    <h2 className="flex items-center gap-2 font-bold"><KeyRound className="h-5 w-5 text-primary" />Fornecedor de ativações (Gerencia Clientes)</h2>
    <p className="text-sm">{status.hint ? <>Token cadastrado: <b>{status.hint}</b></> : status.fallback ? "Usando o token reserva configurado no sistema." : "Nenhum token cadastrado."}</p>
    {status.expiresAt && <p className={`text-sm ${new Date(status.expiresAt).getTime() - Date.now() < 36 * 3600_000 ? "text-destructive" : "text-muted-foreground"}`}>Vence em <b>{brTime(status.expiresAt)}</b>{status.updatedAt && <> · atualizado em {brTime(status.updatedAt)}</>}</p>}
    <p className="text-xs text-muted-foreground">{status.autoRenew ? "Recebimento automático configurado. Instale o serviço Gerencia Clientes na VPS para renovar antes de vencer e receber alertas no ntfy." : "Renovação automática desligada: falta configurar a chave da VPS."}</p>
    <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (token.trim()) saving.mutate(); }}>
      <Input type="password" autoComplete="off" placeholder="Cole aqui o token do Gerencia Clientes" value={token} onChange={(e) => setToken(e.target.value)} disabled={busy} aria-label="Token do Gerencia Clientes" />
      <Button type="submit" disabled={busy || !token.trim()}>{saving.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Salvar e testar</Button>
    </form>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={busy || (!status.hint && !status.fallback)} onClick={() => testing.mutate()}>{testing.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Testar conexão</Button>
      {status.hint && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => removing.mutate()}>Remover token</Button>}
    </div>
    {result && <p role="status" className={`break-words text-sm ${result.ok ? "text-success" : "text-destructive"}`}>{result.text}</p>}
    <p className="text-xs text-muted-foreground">O token é testado antes de salvar e fica guardado criptografado; esta tela mostra só os últimos 4 caracteres.</p>
  </section>;
}

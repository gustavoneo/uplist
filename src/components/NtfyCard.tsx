import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { testNtfy } from "@/lib/owner-settings.functions";

export function NtfyCard({ configured }: { configured: boolean }) {
  const test = useServerFn(testNtfy);
  const run = useMutation({ mutationFn: () => test(), onSuccess: (r) => r.ok ? toast.success("Notificação de teste enviada.") : toast.error("O ntfy não confirmou o envio.") });
  return <section className="min-w-0 space-y-3 rounded-xl border bg-card p-5">
    <h2 className="flex items-center gap-2 font-bold"><Bell className="h-5 w-5 text-primary" />Avisos de novos clientes (ntfy)</h2>
    <p className="text-sm">{configured ? "Tópico configurado. Você recebe um aviso a cada novo cliente." : "Nenhum tópico configurado."}</p>
    <Button type="button" variant="outline" size="sm" disabled={!configured || run.isPending} onClick={() => run.mutate()}>{run.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Enviar teste</Button>
    <p className="text-xs text-muted-foreground">O tópico fica guardado protegido. Para trocar, peça no chat.</p>
  </section>;
}

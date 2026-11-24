import { CheckCircle2, Server } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PanelChoices({ panels, value, onChange, label }: {
  panels: { id: string; name: string; type: string; connected: boolean }[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  return <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
    {panels.map((p, i) => <Button key={p.id} type="button" variant="outline" aria-pressed={value === p.id}
      data-hue={i % 4}
      onClick={() => onChange(p.id)} className="trial-panel-chip h-auto min-h-24 min-w-0 justify-start gap-3 whitespace-normal rounded-lg p-3 text-left">
      <span className="trial-panel-icon grid size-10 shrink-0 place-items-center rounded-lg"><Server /></span>
      <span className="min-w-0 flex-1 space-y-1">
        <span className="block break-words text-base font-bold">{p.name}</span>
        <span className="trial-panel-muted block text-sm font-semibold">{p.type}</span>
        <span className={`flex items-center gap-1.5 text-sm font-semibold ${p.connected ? "" : "trial-panel-muted"}`}><span className={`size-1.5 shrink-0 rounded-full ${p.connected ? "bg-success" : "bg-warning"}`} />{p.connected ? "Conectado" : "Desconectado"}</span>
      </span>
      <span className="trial-panel-check grid size-5 shrink-0 place-items-center rounded-full">{value === p.id && <CheckCircle2 />}</span>
    </Button>)}
  </div>;
}

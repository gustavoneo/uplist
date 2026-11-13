import { ArrowRight, ArrowRightLeft, Check, CircleCheck, FileInput, LoaderCircle, Server, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

export function PanelTransferHeading({ mode }: { mode: "import" | "change" }) {
  const Icon = mode === "import" ? FileInput : ArrowRightLeft;
  return <header className="transfer-heading flex flex-wrap items-center justify-between gap-4 border-b pb-6">
    <div className="flex min-w-0 items-center gap-4">
      <span className="transfer-emblem flex size-14 shrink-0 items-center justify-center rounded-lg"><Icon className="size-6" /></span>
      <div className="min-w-0"><p className="mb-1 text-xs font-bold uppercase text-muted-foreground">UpLIST / Operações</p><h1 className="text-2xl font-black tracking-normal sm:text-3xl">{mode === "import" ? "Migração (M3U)" : "Troca de Servidor"}</h1></div>
    </div>
    <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><ShieldCheck className="size-4 text-success" />Confirmação antes de alterar</span>
  </header>;
}

export function TransferSectionTitle({ number, children, detail }: { number: string; children: ReactNode; detail?: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <h2 className="flex items-center gap-3 text-base font-extrabold"><span className="transfer-number flex size-8 shrink-0 items-center justify-center rounded-md font-mono text-xs">{number}</span>{children}</h2>
    {detail && <span className="text-xs font-semibold text-muted-foreground">{detail}</span>}
  </div>;
}

export function TransferSteps({ labels, active, complete = false }: { labels: string[]; active: number; complete?: boolean }) {
  return <ol className="transfer-steps grid grid-cols-3 gap-2 border-b pb-5" aria-label="Etapas da operação">
    {labels.map((label, index) => <li key={label} aria-current={!complete && index === active ? "step" : undefined} data-active={index <= active || complete} className="flex min-w-0 items-center gap-2 text-xs font-bold sm:text-sm">
      <span className="transfer-step-index flex size-7 shrink-0 items-center justify-center rounded-full">{index < active || complete ? <Check className="size-3.5" /> : index + 1}</span><span className="min-w-0 break-words">{label}</span>
    </li>)}
  </ol>;
}

export function TransferConnection({ name, engine }: { name: string; engine?: string | undefined }) {
  return <div className="transfer-connection flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
    <div className="flex min-w-0 items-center gap-3"><Server className="size-5 shrink-0 text-primary" /><div className="min-w-0"><span className="block text-xs text-muted-foreground">Conexão selecionada</span><b className="break-words text-sm">{name}</b></div></div>
    <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">{engine}<ArrowRight className="size-4 text-primary" /></span>
  </div>;
}

export function TransferActivity({ children, success = false }: { children: ReactNode; success?: boolean }) {
  return <div role="status" className={`transfer-arrive flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${success ? "border-success/30 bg-success/10 text-success" : "border-primary/20 bg-primary/5 text-primary"}`}>
    {success ? <CircleCheck className="size-5 shrink-0" /> : <LoaderCircle className="size-5 shrink-0 motion-safe:animate-spin" />}<span>{children}</span>
  </div>;
}
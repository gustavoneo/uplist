import { Printer } from "lucide-react";
import type { ActivationHistoryEntry } from "@/lib/activation-history";
import logo from "@/assets/uplist_logo.png.asset.json";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import "./ActivationReceipt.css";

export function ActivationReceipt({ entry, onClose }: { entry: ActivationHistoryEntry; onClose: () => void }) {
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="activation-receipt sm:max-w-lg">
    <DialogHeader><DialogTitle>Comprovante de ativação</DialogTitle><DialogDescription>UpLIST · {entry.id}</DialogDescription></DialogHeader>
    <img src={logo.url} alt="UpLIST" className="mx-auto h-20 w-32 object-contain" />
    <div className="border-y border-border py-4"><h2 className="text-center text-xl font-extrabold">{entry.appName}</h2><p className="mt-1 text-center text-sm text-success">Ativação confirmada</p></div>
    <dl className="space-y-3 text-sm">{[
      ["Cliente", entry.customerName || "Não informado"], ["Telefone", entry.customerPhone || "Não informado"], ["Aplicativo", entry.appName], ["MAC", entry.mac],
      ["Ativação", new Date(entry.activatedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })],
      ["Vencimento", entry.expiresAt === null ? "Vitalício" : entry.expiresAt ? new Date(entry.expiresAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "Não informado"],
      ["Valor", entry.salePrice.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
    ].map(([label, value]) => <div key={label} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="break-words font-semibold">{value}</dd></div>)}</dl>
    <Button className="receipt-print-button mt-2" onClick={() => window.print()}><Printer className="h-4 w-4" />Imprimir / Salvar PDF</Button>
  </DialogContent></Dialog>;
}
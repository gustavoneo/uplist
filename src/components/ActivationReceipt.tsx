import { useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { CalendarDays, CheckCircle2, ChevronDown, Copy, DollarSign, Download, ImageOff, Pencil, Phone, Send, Share2, User } from "lucide-react";
import { toast } from "sonner";
import type { ActivationHistoryEntry } from "@/lib/activation-history";
import catalog from "@/lib/activation-catalog-data.json";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const logos = import.meta.glob<{ url: string }>("../assets/activation-logos/*.asset.json", { eager: true, import: "default" });
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Finds the activated app's own logo by its catalog name. */
export function activationLogoUrl(appName: string): string | undefined {
  const key = norm(appName);
  const app = (catalog as { slug: string; name: string }[]).find((a) => norm(a.name) === key);
  return app ? logos[`../assets/activation-logos/${app.slug}.asset.json`]?.url : undefined;
}
const tz = { timeZone: "America/Sao_Paulo" } as const;
const date = (v?: string | null) => (v ? new Date(v).toLocaleDateString("pt-BR", tz) : "");
const now = () => { const d = new Date(); return `${d.toLocaleDateString("pt-BR", tz)} às ${d.toLocaleTimeString("pt-BR", { ...tz, hour: "2-digit", minute: "2-digit" })}`; };

type Mode = "both" | "image" | "text";

export function ActivationReceipt({ entry, onClose }: { entry: ActivationHistoryEntry; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("both");
  const [f, setF] = useState({
    app: entry.appName, price: entry.salePrice.toFixed(2), mac: entry.mac, code: "", name: entry.customerName ?? "", phone: entry.customerPhone ?? "",
    activated: date(entry.activatedAt), expires: entry.expiresAt === null ? "Vitalício" : date(entry.expiresAt), generated: now(),
  });
  const [wa, setWa] = useState((entry.customerPhone ?? "").replace(/\D/g, ""));
  const logo = useMemo(() => activationLogoUrl(entry.appName), [entry.appName]);
  const money = Number(f.price.replace(",", ".") || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const text = [`✅ *Comprovante de ativação*`, `📱 Aplicativo: ${f.app}`, `🔢 MAC: ${f.mac}`, f.code && `🔑 Código: ${f.code}`, f.name && `👤 Cliente: ${f.name}`, f.phone && `📞 Telefone: ${f.phone}`, `📅 Ativação: ${f.activated}`, `⏳ Válido até: ${f.expires}`, f.price.trim() && `💰 Valor: ${money}`].filter(Boolean).join("\n");

  const image = async () => {
    const url = await toPng(ref.current!, { pixelRatio: 3, cacheBust: true });
    return { url, file: new File([await (await fetch(url)).blob()], `comprovante-${f.mac.replace(/:/g, "")}.png`, { type: "image/png" }) };
  };
  const save = async () => { try { const { url } = await image(); const a = document.createElement("a"); a.href = url; a.download = `comprovante-${f.mac.replace(/:/g, "")}.png`; a.click(); } catch { toast.error("Não foi possível gerar a imagem."); } };
  const copyText = async () => { await navigator.clipboard.writeText(text); toast.success("Texto copiado."); };
  const share = async (m: Mode = "both") => {
    try {
      if (m !== "text") {
        const { file } = await image();
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], ...(m === "both" ? { text } : {}) }); return true; }
      } else if (navigator.share) { await navigator.share({ text }); return true; }
    } catch (e) { if ((e as Error).name === "AbortError") return true; }
    return false;
  };
  const sendWhatsapp = async () => {
    if (mode !== "text" && (await share(mode))) return;
    if (mode !== "text") { await save(); toast.info("Imagem salva. Anexe-a na conversa do WhatsApp."); }
    const num = wa.replace(/\D/g, ""); const full = num.length <= 11 ? `55${num}` : num;
    window.open(`https://wa.me/${full}${mode !== "image" ? `?text=${encodeURIComponent(text)}` : ""}`, "_blank", "noopener");
  };
  const field = (k: keyof typeof f, label: string, ph = "") => <label className="space-y-1 text-xs font-semibold text-muted-foreground">{label}<Input value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  const row = (icon: React.ReactNode, label: string, value: string, cls = "") => <div className="flex items-center justify-between gap-3 py-1.5 text-sm"><span className="flex items-center gap-1.5 text-muted-foreground">{icon}{label}</span><span className={`break-all text-right font-bold ${cls}`}>{value}</span></div>;

  return <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md">
    <DialogTitle className="sr-only">Comprovante de ativação</DialogTitle><DialogDescription className="sr-only">Comprovante do aplicativo {f.app}</DialogDescription>
    <div className="flex flex-wrap gap-2 pr-8">
      <Button size="sm" onClick={save} className="bg-success text-success-foreground hover:bg-success/90"><Download className="h-4 w-4" />Salvar Imagem HD</Button>
      <Button size="sm" onClick={copyText}><Copy className="h-4 w-4" />Copiar Texto</Button>
      <Button size="sm" variant="secondary" onClick={async () => { if (!(await share("both"))) await copyText(); }}><Share2 className="h-4 w-4" />Copiar</Button>
    </div>
    <div ref={ref} className="rounded-xl border border-primary/40 bg-card p-5 text-card-foreground">
      <div className="mx-auto grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border border-border bg-background">
        {logo ? <img src={logo} alt={f.app} crossOrigin="anonymous" className="h-full w-full object-cover" /> : <ImageOff className="h-6 w-6 text-muted-foreground" />}
      </div>
      <h2 className="mt-3 text-center text-xl font-extrabold">{f.app}</h2>
      <p className="mx-auto mt-2 flex w-fit items-center gap-1 rounded-full border border-success/40 bg-success/10 px-3 py-0.5 text-xs font-semibold text-success"><CheckCircle2 className="h-3.5 w-3.5" />Ativado</p>
      <div className="mt-4 border-y border-dashed border-border py-2">
        {row(null, "MAC Address", f.mac, "font-mono")}
        {f.code && row(null, "Código / Device Key", f.code, "font-mono")}
        {f.name && row(<User className="h-3.5 w-3.5" />, "Cliente", f.name)}
        {f.phone && row(<Phone className="h-3.5 w-3.5" />, "Telefone", f.phone)}
        {row(<CalendarDays className="h-3.5 w-3.5" />, "Data da Ativação", f.activated)}
        {row(null, "Válido até", f.expires, "text-success")}
        {f.price.trim() && row(<DollarSign className="h-3.5 w-3.5 text-warning" />, "Valor Cobrado", money, "text-warning")}
      </div>
      <p className="mt-3 rounded-lg border border-border py-1.5 text-center text-xs text-muted-foreground">Comprovante gerado em {f.generated}</p>
    </div>
    <div className="rounded-xl border border-border">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm font-semibold"><span className="flex items-center gap-2"><Pencil className="h-4 w-4 text-primary" />Editar dados do comprovante</span><ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} /></button>
      {open && <div className="grid grid-cols-2 gap-3 border-t border-border p-3">
        {field("app", "Nome do Aplicativo")}{field("price", "Valor Cobrado (R$)")}{field("mac", "Endereço MAC")}{field("code", "Código / Device Key", "Ex: 1790688276")}
        {field("name", "Nome do Cliente")}{field("phone", "Telefone / WhatsApp")}{field("activated", "Data da Ativação")}{field("expires", "Validade / Vencimento")}
        <div className="col-span-2">{field("generated", "Data/Hora de geração do comprovante")}</div>
      </div>}
    </div>
    <div className="space-y-3 rounded-xl border border-border p-3">
      <p className="flex items-center gap-2 text-sm font-semibold"><Send className="h-4 w-4 text-success" />Enviar ao cliente pelo seu WhatsApp</p>
      <Input value={wa} inputMode="tel" onChange={(e) => setWa(e.target.value)} placeholder="DDD + número" />
      <div className="grid grid-cols-3 gap-2">{([["both", "Imagem + texto"], ["image", "Só imagem"], ["text", "Só texto"]] as const).map(([m, l]) => <Button key={m} size="sm" variant={mode === m ? "default" : "outline"} onClick={() => setMode(m)}>{l}</Button>)}</div>
      <Button className="w-full bg-success text-success-foreground hover:bg-success/90" disabled={wa.replace(/\D/g, "").length < 10} onClick={sendWhatsapp}><Send className="h-4 w-4" />Enviar via WhatsApp</Button>
    </div>
  </DialogContent></Dialog>;
}

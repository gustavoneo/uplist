import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import zuxoLogo from "@/assets/zuxo-logo.png.asset.json";

const ZUXO_URL = "https://zuxoplayer.com/playlist?lang=pt";

export const Route = createFileRoute("/_authenticated/zuxo")({
  head: () => ({
    meta: [
      { title: "Zuxo Player (envio manual) — UpLIST" },
      { name: "description", content: "Prepare a lista e envie pelo site oficial do Zuxo Player." },
      { property: "og:title", content: "Zuxo Player (envio manual) — UpLIST" },
      { property: "og:description", content: "Envio de listas para o Zuxo Player pelo site oficial." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ZuxoPage,
});

function ZuxoPage() {
  const [mac, setMac] = useState("");
  const [url, setUrl] = useState("");
  const copy = async (text: string, what: string) => {
    if (!text.trim()) { toast.error(`Preencha ${what} primeiro`); return; }
    try { await navigator.clipboard.writeText(text.trim()); toast.success(`${what} copiado`); } catch { toast.error("Não foi possível copiar"); }
  };
  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <img src={zuxoLogo.url} alt="Zuxo Player" width={56} height={56} className="h-14 w-14 rounded-xl bg-muted object-contain" />
        <div>
          <h1 className="text-xl font-black sm:text-2xl">Zuxo Player</h1>
          <p className="text-sm text-muted-foreground">Envio manual pelo site oficial</p>
        </div>
      </div>

      <div className="flex gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
        <p>O Zuxo <b>não recebe listas automaticamente</b> pelo UpLIST. O site exige a confirmação "Não sou um robô", então o envio é feito por você no site do Zuxo. Copie os dados abaixo e cole lá.</p>
      </div>

      <div className="space-y-4 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="space-y-1.5">
          <Label htmlFor="zx-mac">MAC do aparelho</Label>
          <div className="flex gap-2">
            <Input id="zx-mac" className="font-mono" placeholder="ex: 3b:75:fd:55:16:03" value={mac} onChange={(e) => setMac(e.target.value)} />
            <Button variant="outline" onClick={() => copy(mac, "MAC")}><Copy className="h-4 w-4" /> Copiar</Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="zx-url">Link da lista (M3U)</Label>
          <div className="flex gap-2">
            <Input id="zx-url" className="font-mono" placeholder="http://servidor:8080/get.php?..." value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button variant="outline" onClick={() => copy(url, "Link")}><Copy className="h-4 w-4" /> Copiar</Button>
          </div>
        </div>
        <Button asChild className="h-11 w-full rounded-xl bg-cta text-primary-foreground">
          <a href={ZUXO_URL} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Abrir site do Zuxo</a>
        </Button>
      </div>

      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Copie o MAC e abra o site do Zuxo.</li>
        <li>Cole o MAC, marque "Não sou um robô" e toque em Localizar aparelho.</li>
        <li>Volte aqui, copie o link da lista e cole no site para enviar.</li>
      </ol>
    </div>
  );
}

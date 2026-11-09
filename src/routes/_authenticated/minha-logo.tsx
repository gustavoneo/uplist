import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { ImageUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { BRAND_LOGO_KEY, logoFileError, prepareLogo } from "@/lib/brand-logo";

export const Route = createFileRoute("/_authenticated/minha-logo")({
  head: () => ({
    meta: [
      { title: "Minha Logo — UpLIST" },
      { name: "description", content: "Coloque a logo da sua revenda no UpLIST." },
      { property: "og:title", content: "Minha Logo — UpLIST" },
      { property: "og:description", content: "Personalize o UpLIST com a sua logo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoPage,
});

function LogoPage() {
  const [logo, setLogo] = useCloudStore<string>(BRAND_LOGO_KEY, "");
  const pick = (f?: File) => {
    if (!f) return;
    const err = logoFileError(f);
    if (err) { toast.error(err); return; }
    prepareLogo(f).then((u) => { setLogo(u); toast.success("Logo salva sem fundo"); }).catch((e) => toast.error((e as Error).message));
  };
  return (
    <div className="w-full space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black"><ImageUp className="h-6 w-6 text-primary" /> Minha Logo</h1>
        <p className="text-sm text-muted-foreground">Sua logo aparece no menu do app. PNG ou JPG — o fundo é removido e o tamanho ajustado automaticamente.</p>
      </div>
      <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-6">
        <div className="grid h-40 w-40 place-items-center rounded-xl border bg-[repeating-conic-gradient(var(--color-muted)_0_25%,transparent_0_50%)] bg-[length:16px_16px]">
          {logo ? <img src={logo} alt="Sua logo" className="max-h-36 max-w-36 object-contain" /> : <span className="text-xs text-muted-foreground">Sem logo</span>}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild><label className="cursor-pointer">
            <ImageUp className="mr-2 h-4 w-4" />{logo ? "Trocar logo" : "Enviar logo"}
            <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label></Button>
          {logo && <Button variant="outline" onClick={() => { setLogo(""); toast.success("Logo removida"); }}><Trash2 className="mr-2 h-4 w-4" />Voltar à logo UpLIST</Button>}
        </div>
      </div>
    </div>
  );
}

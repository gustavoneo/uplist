import { useRef, useState } from "react";
import { ImagePlus, Link2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  composeBillingMessage,
  TEMPLATE_KEYS,
  TEMPLATE_META,
  TEMPLATE_VARIABLES,
  type SendStyle,
  type TemplateKey,
  type WhatsAppBillingConfig,
} from "@/lib/whatsapp-billing";

const MAX_IMAGE_DIM = 900;

async function resizeImageToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg)$/i.test(file.type)) {
    throw new Error("Envie apenas imagens PNG ou JPEG.");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      el.src = objectUrl;
    });
    const ratio = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Falha ao processar imagem no navegador.");
    ctx.drawImage(img, 0, 0, width, height);
    const isPng = file.type.toLowerCase() === "image/png";
    return isPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Safely renders WhatsApp *bold* formatting as React nodes without raw HTML injection. */
function renderWhatsAppFormattedText(text: string) {
  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*[^*\n]+\*)/g);
    return (
      <span key={lineIdx} className="block min-h-[1.1em] break-words">
        {parts.map((part, idx) =>
          part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
            <strong key={idx} className="font-bold">
              {part.slice(1, -1)}
            </strong>
          ) : (
            <span key={idx}>{part}</span>
          ),
        )}
      </span>
    );
  });
}

export function WhatsAppTemplateEditor({
  config,
  sendStyle,
  disabled,
  onChange,
}: {
  config: WhatsAppBillingConfig;
  sendStyle: SendStyle;
  disabled?: boolean;
  onChange: (next: WhatsAppBillingConfig) => void;
}) {
  const [selected, setSelected] = useState<TemplateKey>("before");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const meta = TEMPLATE_META[selected];
  const tpl = config.templates[selected];

  const updateTemplate = (patch: Partial<typeof tpl>) => {
    onChange({
      ...config,
      templates: {
        ...config.templates,
        [selected]: {
          ...tpl,
          ...patch,
          ...(selected === "renewed" ? { button: "" } : {}),
        },
      },
    });
  };

  const insertVariable = (variable: string) => {
    const el = textareaRef.current;
    if (!el) {
      updateTemplate({ text: `${tpl.text}${variable}`.slice(0, 3000) });
      return;
    }
    const start = el.selectionStart ?? tpl.text.length;
    const end = el.selectionEnd ?? tpl.text.length;
    const next = `${tpl.text.slice(0, start)}${variable}${tpl.text.slice(end)}`.slice(0, 3000);
    updateTemplate({ text: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = Math.min(next.length, start + variable.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file);
      updateTemplate({ image: resized });
      toast.success("Imagem redimensionada e aplicada ao modelo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar imagem.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const previewImage = tpl.image || config.defaultImage;
  const sampleDays = selected === "before" ? 3 : selected === "today" ? 0 : selected === "expired" ? 0 : 30;
  const composed = composeBillingMessage({
    templateKey: selected,
    template: tpl,
    vars: {
      cliente: "Carlos",
      sistema: "UpList",
      plano: "UpLIST Pro",
      valorCents: 5990,
      vencimento: "15/01/2027",
      dias: sampleDays,
      link: "https://uplist.site/assinatura/exemplo-token",
    },
  });

  const showButtonPreview = sendStyle === "botao" && meta.usesButton;
  const previewText = showButtonPreview ? composed.buttonDescription : composed.linkText;

  return (
    <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)_minmax(0,340px)]">
      {/* Lista lateral de modelos */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Modelos</p>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {TEMPLATE_KEYS.map((key) => {
            const item = TEMPLATE_META[key];
            const active = config.templates[key].active;
            const isSel = selected === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                  isSel
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-card hover:bg-muted/60"
                }`}
              >
                <span className="text-lg leading-none" aria-hidden>{item.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.shortLabel}</p>
                  <p className={`text-[11px] font-medium ${active ? "text-success" : "text-muted-foreground"}`}>
                    {active ? "Envio automático ligado" : "Somente manual"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editor do modelo */}
      <div className="min-w-0 space-y-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
          <div>
            <h3 className="text-base font-bold">
              {meta.emoji} {meta.label}
            </h3>
            <p className="text-xs text-muted-foreground">{meta.description}</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <Switch
              checked={tpl.active}
              disabled={disabled}
              onCheckedChange={(active) => updateTemplate({ active })}
            />
            <span>Envio automático</span>
          </label>
        </div>

        {/* Variáveis clicáveis */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">
            Clique para inserir variáveis no texto:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TEMPLATE_VARIABLES.map((v) => (
              <Button
                key={v.key}
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                title={v.label}
                className="h-7 px-2 font-mono text-xs"
                onClick={() => insertVariable(v.key)}
              >
                {v.key}
              </Button>
            ))}
          </div>
        </div>

        {/* Texto */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor={`tpl-text-${selected}`} className="font-medium text-foreground">
              Mensagem (use *negrito* para destacar)
            </label>
            <span className="tabular-nums text-muted-foreground">{tpl.text.length}/3000</span>
          </div>
          <Textarea
            id={`tpl-text-${selected}`}
            ref={textareaRef}
            rows={7}
            maxLength={3000}
            disabled={disabled}
            value={tpl.text}
            onChange={(e) => updateTemplate({ text: e.target.value })}
          />
          {meta.usesButton && (
            <p className="text-[11px] text-muted-foreground">
              Segurança: em mensagens de cobrança, o link de pagamento sempre é incluído automaticamente mesmo que {"{link}"} seja removido.
            </p>
          )}
        </div>

        {/* Botão de renovação (não usado em renewed) */}
        {meta.usesButton && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor={`tpl-btn-${selected}`} className="font-medium text-foreground">
                Texto do botão / destaque de renovação (opcional)
              </label>
              <span className="tabular-nums text-muted-foreground">{tpl.button.length}/25</span>
            </div>
            <Input
              id={`tpl-btn-${selected}`}
              maxLength={25}
              disabled={disabled}
              placeholder="Ex.: Renove Agora 🔥"
              value={tpl.button}
              onChange={(e) => updateTemplate({ button: e.target.value })}
            />
          </div>
        )}

        {/* Upload de imagem opcional */}
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-semibold text-muted-foreground">
            Imagem do modelo (PNG/JPEG, redimensionada automaticamente até 900px)
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              {tpl.image ? "Trocar imagem" : "Enviar imagem"}
            </Button>
            {tpl.image && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                className="text-destructive"
                onClick={() => updateTemplate({ image: null })}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover imagem
              </Button>
            )}
            {!tpl.image && config.defaultImage && (
              <span className="text-xs text-muted-foreground">
                Usando imagem padrão de cobrança como fallback.
              </span>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>
      </div>

      {/* Prévia estilo WhatsApp em tempo real */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Prévia em tempo real (WhatsApp)
        </p>
        <div className="rounded-2xl border bg-muted/40 p-4">
          <div className="ml-auto max-w-full overflow-hidden rounded-2xl rounded-tr-sm border border-success/30 bg-card shadow-sm">
            {previewImage ? (
              <img
                src={previewImage}
                alt="Prévia da imagem"
                className="max-h-48 w-full object-cover"
              />
            ) : (
              <div className="flex items-center gap-1.5 border-b bg-muted/30 px-3 py-1.5 text-[11px] text-muted-foreground">
                <ImagePlus className="h-3.5 w-3.5" />
                Envio somente texto
              </div>
            )}
            <div className="space-y-1 p-3 text-sm leading-relaxed">
              {renderWhatsAppFormattedText(previewText)}
              <p className="pt-1 text-right text-[10px] text-muted-foreground">09:00 ✓✓</p>
            </div>
            {showButtonPreview && (
              <div className="flex items-center justify-center gap-1.5 border-t bg-primary/5 px-3 py-2.5 text-xs font-bold text-primary">
                <Link2 className="h-3.5 w-3.5" />
                {composed.buttonLabel}
              </div>
            )}
          </div>
          <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
            Modo ativo: <strong>{showButtonPreview ? "Botão URL (com fallback para link)" : "Link clicável (estável)"}</strong>
          </p>
        </div>
      </div>
    </div>
  );
}

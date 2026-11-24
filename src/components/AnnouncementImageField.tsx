import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const BUCKET = "announcement-images";
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

export function AnnouncementImageField({ value, disabled, onChange }: { value: string | null; disabled?: boolean; onChange: (path: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let live = true;
    if (!value) { setPreview(null); return; }
    void supabase.storage.from(BUCKET).createSignedUrl(value, 3600).then(({ data }) => { if (live) setPreview(data?.signedUrl ?? null); });
    return () => { live = false; };
  }, [value]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const ext = TYPES[file.type];
    if (!ext) { toast.error("Use uma imagem PNG, JPG, WEBP ou GIF."); return; }
    if (file.size > 5 * 1024 * 1024) { toast.error("A imagem deve ter até 5 MB."); return; }
    setUploading(true);
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) { toast.error("Não foi possível enviar a imagem."); return; }
    onChange(path);
  };

  return (
    <div className="space-y-2">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      {preview && (
        <div className="relative">
          <img src={preview} alt="Imagem do comunicado" className="max-h-64 w-full rounded-lg border object-contain" />
          <Button type="button" size="icon" variant="destructive" className="absolute right-2 top-2 h-8 w-8" disabled={disabled} aria-label="Remover imagem" onClick={() => onChange(null)}><X className="h-4 w-4" /></Button>
        </div>
      )}
      <Button type="button" variant="outline" disabled={disabled || uploading} onClick={() => input.current?.click()}>
        {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImagePlus className="mr-2 h-4 w-4" />}
        {value ? "Trocar imagem" : "Adicionar imagem"}
      </Button>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { getMasterWhatsapp, saveMasterWhatsapp } from "@/lib/master-pix.functions";
import { masterWhatsappInput } from "@/lib/master-pix";
import { formatPhone } from "@/lib/iptv";

export function MasterWhatsappSettings() {
  const read = useServerFn(getMasterWhatsapp), save = useServerFn(saveMasterWhatsapp);
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["master-whatsapp"], queryFn: () => read() });
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => { if (q.data) setPhone(formatPhone(q.data.phone ?? "")); }, [q.data]);
  const submit = async () => {
    if (saving.current) return;
    const parsed = masterWhatsappInput.safeParse({ phone });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Confira o WhatsApp."); return; }
    saving.current = true; setBusy(true);
    try {
      const result = await save({ data: parsed.data });
      cache.setQueryData(["master-whatsapp"], result);
      await cache.invalidateQueries({ queryKey: ["client-pix-options"] });
      toast.success("WhatsApp salvo.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { saving.current = false; setBusy(false); }
  };
  return <section className="space-y-3 border-b pb-5">
    <h3 className="flex items-center gap-2 font-bold"><WhatsAppIcon className="h-5 w-5 shrink-0 text-whatsapp" />Meu WhatsApp</h3>
    {q.isError && <div role="alert" className="text-sm text-destructive">Não foi possível carregar seu WhatsApp. <Button variant="link" onClick={() => q.refetch()}>Tentar novamente</Button></div>}
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="master-whatsapp">WhatsApp de atendimento</Label><Input id="master-whatsapp" type="tel" autoComplete="tel" maxLength={40} placeholder="(11)99999-9999" value={phone} onChange={(event) => setPhone(formatPhone(event.target.value))} disabled={q.isPending || q.isError || busy} /></div>
      <Button type="submit" disabled={q.isPending || q.isError || busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />}Salvar WhatsApp</Button>
    </form>
  </section>;
}
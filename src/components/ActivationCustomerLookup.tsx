import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { readClientDirectory } from "@/lib/client-directory.functions";
import { directoryInput } from "@/lib/client-directory";
import { Button } from "@/components/ui/button";

export function ActivationCustomerLookup({ name, onSelect }: { name: string; onSelect: (name: string, phone: string) => void }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const read = useServerFn(readClientDirectory);
  useEffect(() => { let active = true; void supabase.auth.getUser().then(({ data }) => { if (active) setUserId(data.user?.id ?? null); }); return () => { active = false; }; }, []);
  useEffect(() => { const timer = setTimeout(() => setTerm(name.trim()), 300); return () => clearTimeout(timer); }, [name]);
  const { data, isFetching, isError } = useQuery({ queryKey: ["activation-customer-search", userId, term], queryFn: () => read({ data: directoryInput.parse({ query: term }) }), enabled: !!userId && term.length >= 2, retry: false });
  if (name.trim().length < 2 || name.trim() !== term) return null;
  return <div className="mt-2 space-y-1">
    {isFetching ? <Loader2 aria-label="Buscando clientes" className="h-4 w-4 animate-spin text-muted-foreground" /> : isError ? <p role="alert" className="text-xs text-muted-foreground">Não foi possível consultar seus clientes.</p> : data?.groups.slice(0, 6).map((client) => <Button key={client.key} type="button" variant="ghost" className="h-auto w-full justify-start gap-2 whitespace-normal py-2 text-left" onClick={() => onSelect(client.name, client.whatsapp ?? "")}><UserRound className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words"><span className="block text-xs font-bold">{client.name}</span><span className="block text-xs text-muted-foreground">{client.whatsapp || "Sem telefone"}</span></span></Button>)}
  </div>;
}
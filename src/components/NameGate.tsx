import { useState } from "react";
import { Loader2, UserRound } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { saveOwnName } from "@/lib/profile-name.functions";
import { cleanProfileName } from "@/lib/profile-name";

export function NameGate({ onDone }: { onDone: () => Promise<unknown> }) {
  const save = useServerFn(saveOwnName);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const valid = !!cleanProfileName(name);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !valid) return;
    setBusy(true); setMessage("");
    try { await save({ data: { name } }); await supabase.auth.refreshSession(); await onDone(); }
    catch (err) { setMessage(err instanceof Error ? err.message : "Não foi possível salvar. Tente novamente."); }
    finally { setBusy(false); }
  }
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-6 shadow-lg">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary"><UserRound className="h-6 w-6" /></div>
        <h1 className="text-center text-2xl font-bold">Bem-vindo ao UpLIST!</h1>
        <p className="text-center text-sm text-muted-foreground">Para começar, digite seu nome completo.</p>
        <Input autoFocus autoComplete="name" maxLength={100} placeholder="Nome completo" aria-label="Nome completo" value={name} onChange={(e) => setName(e.target.value)} />
        {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
        <Button type="submit" className="w-full" disabled={busy || !valid}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Continuar</Button>
        <Button type="button" variant="ghost" className="w-full" onClick={() => supabase.auth.signOut()}>Sair</Button>
      </form>
    </div>
  );
}

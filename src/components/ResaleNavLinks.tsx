import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Handshake, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getResellerProfile } from "@/lib/reseller.functions";
import { useEffect, useState } from "react";
import { showResaleNavigation } from "@/lib/account-entry";
import { Button } from "@/components/ui/button";

/** Master management and unaccepted invitations only; linked clients use Minha Assinatura. */
export function ResaleNavLinks({ mini, owner, onNavigate }: { mini: boolean; owner: boolean; onNavigate: () => void }) {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  const read = useServerFn(getResellerProfile);
  const q = useQuery({ queryKey: ["reseller-profile", uid], queryFn: () => read(), enabled: !!uid, staleTime: 60_000 });
  const p = q.data;
  const showResale = showResaleNavigation(p);
  const cls = `h-8 w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground ${mini ? "px-0" : "justify-start px-3"}`;
  return <>
    {(showResale || owner) && <div className="border-t border-sidebar-border pt-2">{!mini && <p className="px-3 pb-1 text-[10px] font-bold uppercase text-sidebar-foreground/45">Gestão</p>}</div>}
    {showResale && p && <Button asChild variant="ghost" className={cls}><Link to="/revenda" onClick={onNavigate} title="Revenda" aria-label="Revenda" className="data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground"><Handshake className="h-4 w-4 shrink-0" />{!mini && <>Revenda{p.pendingInvites > 0 && <span className="ml-auto rounded-full bg-primary px-2 text-xs text-primary-foreground">{p.pendingInvites}</span>}</>}</Link></Button>}
    {owner && <Button asChild variant="ghost" className={cls}><Link to="/owner/revendedores" onClick={onNavigate} title="Revendedores" aria-label="Revendedores" className="data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground"><Handshake className="h-4 w-4 shrink-0" />{!mini && "Revendedores"}</Link></Button>}
    {owner && <Button asChild variant="ghost" className={cls}><Link to="/owner/apps" onClick={onNavigate} title="Ativar Apps" aria-label="Ativar Apps" className="data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-foreground"><Store className="h-4 w-4 shrink-0" />{!mini && "Ativar Apps"}</Link></Button>}
  </>;
}

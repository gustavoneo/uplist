import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Handshake, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getResellerProfile } from "@/lib/reseller.functions";
import { useEffect, useState } from "react";
import { showResaleNavigation } from "@/lib/account-entry";

/** Master management and unaccepted invitations only; linked clients use Minha Assinatura. */
export function ResaleNavLinks({ mini, owner, onNavigate }: { mini: boolean; owner: boolean; onNavigate: () => void }) {
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  const read = useServerFn(getResellerProfile);
  const q = useQuery({ queryKey: ["reseller-profile", uid], queryFn: () => read(), enabled: !!uid, staleTime: 60_000 });
  const p = q.data;
  const showResale = showResaleNavigation(p);
  const cls = "mt-3 flex items-center gap-3 border-t border-sidebar-border px-3 py-3 text-sm font-bold text-sidebar-foreground";
  return <>
    {showResale && p && <Link to="/revenda" onClick={onNavigate} title="Revenda" className={cls}><Handshake className="h-5 w-5 shrink-0" />{!mini && <>Revenda{p.pendingInvites > 0 && <span className="ml-auto rounded-full bg-primary px-2 text-xs text-primary-foreground">{p.pendingInvites}</span>}</>}</Link>}
    {owner && <Link to="/owner/revendedores" onClick={onNavigate} title="Revendedores" className={cls}><Handshake className="h-5 w-5 shrink-0" />{!mini && "Revendedores"}</Link>}
    {owner && <Link to="/owner/apps" onClick={onNavigate} title="Ativar Apps" className={cls}><Store className="h-5 w-5 shrink-0" />{!mini && "Ativar Apps"}</Link>}
  </>;
}

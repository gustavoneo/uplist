import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { checkLicense } from "@/lib/license.functions";
import { Button } from "@/components/ui/button";
import { MySubscription } from "@/components/MySubscription";
import { supabase } from "@/integrations/supabase/client";

export function CommercialSubscriptionButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const cache = useQueryClient();
  useEffect(() => { let active = true; void supabase.auth.getUser().then(({ data }) => { if (active) setUserId(data.user?.id ?? null); }); return () => { active = false; }; }, []);
  const read = useServerFn(checkLicense);
  const q = useQuery({ queryKey: ["license", userId], queryFn: () => read(), enabled: open && !!userId, initialData: () => userId ? cache.getQueryData(["license", userId]) : undefined });
  return <><Button size="sm" variant={compact ? "link" : "outline"} onClick={() => setOpen(true)}>Minha Assinatura</Button><MySubscription license={q.data ?? null} open={open} onOpenChange={setOpen} /></>;
}
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminAccess, getPublishedAnnouncements, recordFeatureVisit } from "@/lib/admin.functions";
import { ADMIN_AREAS, areaAvailable } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { Megaphone, CheckCheck } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { PanelSessions } from "@/components/PanelSessions";
import { PanelConnectionRecovery } from "@/components/PanelConnectionRecovery";

const AdministrativeContext = createContext({ master: false, settings: [] as { area: string; enabled: boolean }[], permissions: [] as { area: string; enabled: boolean }[] });
export const useAdministrativeAccess = () => useContext(AdministrativeContext);

export function AdministrativeAccess({ userId, children }: { userId: string; children: ReactNode }) {
  const read = useServerFn(getAdminAccess);
  const q = useQuery({ queryKey: ["admin-access", userId], queryFn: () => read(), refetchInterval: 30000 });
  if (q.isPending) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  if (q.isError || !q.data) return <div className="grid min-h-screen place-items-center"><div className="space-y-3 text-center"><p role="alert">Não foi possível verificar as permissões.</p><Button onClick={() => q.refetch()}>Tentar novamente</Button></div></div>;
  return <AdministrativeContext.Provider value={q.data}><PanelSessions key={userId} userId={userId} allowed={areaAvailable("/paineis", q.data.settings, q.data.master, q.data.permissions)}>{children}</PanelSessions></AdministrativeContext.Provider>;
}

export function AdmittedPanelRecovery({ userId, children }: { userId: string; children: ReactNode }) {
  const { settings, master, permissions } = useAdministrativeAccess();
  return <PanelConnectionRecovery userId={userId} allowed={areaAvailable("/paineis", settings, master, permissions)}>{children}</PanelConnectionRecovery>;
}

export function CommonAreaContent({ children }: { children: ReactNode }) {
  const { master, settings, permissions } = useAdministrativeAccess();
  const path = useLocation({ select: (location) => location.pathname });
  const record = useServerFn(recordFeatureVisit);
  const allowed = areaAvailable(path, settings, master, permissions);
  const area = ADMIN_AREAS.find((item) => item.path === path)?.id;
  useEffect(() => { if (area && allowed && !master) void record({ data: { area } }).catch(() => {}); }, [area, allowed, master, record]);
  if (path === "/master" && !master) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">Esta área é exclusiva do Owner.</p></div>;
  if (!allowed) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Área temporariamente indisponível</h1><p className="mt-2 text-muted-foreground">Seus dados continuam salvos.</p></div>;
  return <>{children}</>;
}

export function PublishedAnnouncements({ userId }: { userId: string }) {
  const read = useServerFn(getPublishedAnnouncements);
  const q = useQuery({ queryKey: ["published-announcements", userId], queryFn: () => read(), refetchInterval: 30000 });
  const [dismissed, setDismissed, dismissedReady] = useCloudStore<string[]>("uplist.dismissed-announcements", []);
  const [closed, setClosed] = useState<string[]>([]);
  const list = Array.isArray(dismissed) ? dismissed : [];
  const pending = (q.data ?? []).filter((n) => !list.includes(n.id) && !closed.includes(n.id));
  const notice = pending[0];
  if (!dismissedReady || !notice) return null;
  const close = () => setClosed((c) => [...c, notice.id]);
  const markRead = () => { setDismissed([...list.filter((id) => id !== notice.id), notice.id].slice(-200)); close(); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary"><Megaphone className="h-6 w-6" /></div>
          <DialogTitle className="text-center break-words">{notice.title}</DialogTitle>
          <DialogDescription className="text-center text-xs">{pending.length > 1 ? `Comunicado · mais ${pending.length - 1} não lido(s)` : "Comunicado"}</DialogDescription>
        </DialogHeader>
        <p className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{notice.body}</p>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={close}>Fechar</Button>
          <Button type="button" onClick={markRead}><CheckCheck className="h-4 w-4" /> Marcar como lido</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

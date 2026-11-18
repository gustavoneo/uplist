import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminAccess, getPublishedAnnouncements, recordFeatureVisit } from "@/lib/admin.functions";
import { ADMIN_AREAS, areaAvailable } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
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
  return <AdministrativeContext.Provider value={q.data}><PanelSessions key={userId} userId={userId}>{children}</PanelSessions></AdministrativeContext.Provider>;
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
  const [dismissed, setDismissed] = useCloudStore<string[]>("uplist.dismissed-announcements", []);
  if (q.isError) return <p role="alert" className="mb-4 text-sm text-muted-foreground">Não foi possível carregar os comunicados. <Button variant="link" onClick={() => q.refetch()}>Tentar novamente</Button></p>;
  const list = Array.isArray(dismissed) ? dismissed : [];
  return <>{q.data?.filter((n) => !list.includes(n.id)).map((notice) => <section key={notice.id} className="relative mb-4 border-l-4 border-primary bg-muted py-3 pl-4 pr-12"><h2 className="font-bold">{notice.title}</h2><p className="mt-1 whitespace-pre-wrap break-words text-sm">{notice.body}</p><Button type="button" variant="ghost" size="icon" aria-label="Fechar comunicado" className="absolute right-2 top-2" onClick={() => setDismissed([...list.filter((id) => id !== notice.id), notice.id].slice(-200))}><X className="h-4 w-4" /></Button></section>)}</>;
}
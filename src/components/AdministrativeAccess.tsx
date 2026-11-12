import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getAdminAccess, getPublishedAnnouncements, recordFeatureVisit } from "@/lib/admin.functions";
import { ADMIN_AREAS, areaAvailable } from "@/lib/admin";
import { Button } from "@/components/ui/button";

const AdministrativeContext = createContext({ master: false, settings: [] as { area: string; enabled: boolean }[], permissions: [] as { area: string; enabled: boolean }[] });
export const useAdministrativeAccess = () => useContext(AdministrativeContext);

export function AdministrativeAccess({ userId, children }: { userId: string; children: ReactNode }) {
  const read = useServerFn(getAdminAccess);
  const q = useQuery({ queryKey: ["admin-access", userId], queryFn: () => read(), refetchInterval: 30000 });
  if (q.isPending) return <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>;
  if (q.isError || !q.data) return <div className="grid min-h-screen place-items-center"><div className="space-y-3 text-center"><p role="alert">Não foi possível verificar as permissões.</p><Button onClick={() => q.refetch()}>Tentar novamente</Button></div></div>;
  return <AdministrativeContext.Provider value={q.data}>{children}</AdministrativeContext.Provider>;
}

export function CommonAreaContent({ children }: { children: ReactNode }) {
  const { master, settings, permissions } = useAdministrativeAccess();
  const path = useLocation({ select: (location) => location.pathname });
  const record = useServerFn(recordFeatureVisit);
  const allowed = areaAvailable(path, settings, master, permissions);
  const area = ADMIN_AREAS.find((item) => item.path === path)?.id;
  useEffect(() => { if (area && allowed && !master) void record({ data: { area } }).catch(() => {}); }, [area, allowed, master, record]);
  if (path === "/master" && !master) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">Esta área é exclusiva do Master.</p></div>;
  if (!allowed) return <div className="py-16 text-center"><h1 className="text-2xl font-bold">Área temporariamente indisponível</h1><p className="mt-2 text-muted-foreground">Seus dados continuam salvos.</p></div>;
  return <>{children}</>;
}

export function PublishedAnnouncements({ userId }: { userId: string }) {
  const read = useServerFn(getPublishedAnnouncements);
  const q = useQuery({ queryKey: ["published-announcements", userId], queryFn: () => read(), refetchInterval: 30000 });
  if (q.isError) return <p role="alert" className="mb-4 text-sm text-muted-foreground">Não foi possível carregar os comunicados. <Button variant="link" onClick={() => q.refetch()}>Tentar novamente</Button></p>;
  return <>{q.data?.map((notice) => <section key={notice.id} className="mb-4 border-l-4 border-primary bg-muted px-4 py-3"><h2 className="font-bold">{notice.title}</h2><p className="mt-1 whitespace-pre-wrap break-words text-sm">{notice.body}</p></section>)}</>;
}
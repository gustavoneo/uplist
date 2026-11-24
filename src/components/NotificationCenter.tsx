import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, CheckCheck, Megaphone, Trash2, UserPlus } from "lucide-react";
import { getPublishedAnnouncements } from "@/lib/admin.functions";
import { getSignupNotifications } from "@/lib/notifications.functions";
import { useCloudStore } from "@/hooks/use-cloud-store";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Item = { id: string; kind: "notice" | "signup"; title: string; body: string; at: string | null; imageUrl?: string | null };
type Ctx = { items: Item[]; unread: number; isRead: (id: string) => boolean; markRead: (ids: string[]) => void; remove: (ids: string[]) => void; openNotice: (id: string) => void };
const NotificationContext = createContext<Ctx | null>(null);

// Announcement ids keep the legacy read-list format; signups are prefixed so they never collide.
const signupId = (id: string) => `s:${id}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

export function NotificationProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const readNotices = useServerFn(getPublishedAnnouncements);
  const readSignups = useServerFn(getSignupNotifications);
  const notices = useQuery({ queryKey: ["published-announcements", userId], queryFn: () => readNotices(), refetchInterval: 30000 });
  const signups = useQuery({ queryKey: ["signup-notifications", userId], queryFn: () => readSignups(), refetchInterval: 60000 });
  const [readList, setRead, readReady] = useCloudStore<string[]>("uplist.dismissed-announcements", []);
  const [deletedList, setDeleted, deletedReady] = useCloudStore<string[]>("uplist.deleted-notifications", []);
  const [closed, setClosed] = useState<string[]>([]);
  const [viewing, setViewing] = useState<string | null>(null);
  const read = Array.isArray(readList) ? readList : [];
  const deleted = Array.isArray(deletedList) ? deletedList : [];
  const items = useMemo<Item[]>(() => [
    ...(notices.data ?? []).map((n) => ({ id: n.id, kind: "notice" as const, title: n.title, body: n.body, imageUrl: (n as { imageUrl?: string | null }).imageUrl ?? null, at: (n as { created_at?: string }).created_at ?? null })),
    ...(signups.data ?? []).map((s) => ({ id: signupId(s.id), kind: "signup" as const, title: "Novo cadastro", body: [s.name, s.email !== s.name ? s.email : null, s.phone].filter(Boolean).join(" · "), at: s.created_at })),
  ].filter((i) => !deleted.includes(i.id)).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")), [notices.data, signups.data, deleted]);
  const ready = readReady && deletedReady;
  const isRead = (id: string) => read.includes(id);
  const unread = ready ? items.filter((i) => !isRead(i.id)).length : 0;
  const markRead = (ids: string[]) => setRead([...read.filter((id) => !ids.includes(id)), ...ids].slice(-400));
  const remove = (ids: string[]) => { setDeleted([...deleted.filter((id) => !ids.includes(id)), ...ids].slice(-400)); markRead(ids); };
  const pending = ready ? items.filter((i) => i.kind === "notice" && !isRead(i.id) && !closed.includes(i.id)) : [];
  const viewed = viewing ? items.find((i) => i.id === viewing && i.kind === "notice") : undefined;
  const popup = viewed ?? pending[0];
  const close = () => { if (viewed) { setViewing(null); return; } if (popup) setClosed((c) => [...c, popup.id]); };
  const openNotice = (id: string) => setViewing(id);
  return (
    <NotificationContext.Provider value={{ items, unread, isRead, markRead, remove, openNotice }}>
      {children}
      {popup && (
        <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary"><Megaphone className="h-6 w-6" /></div>
              <DialogTitle className="break-words text-center">{popup.title}</DialogTitle>
              <DialogDescription className="text-center text-xs">{!viewed && pending.length > 1 ? `Comunicado · mais ${pending.length - 1} não lido(s)` : "Comunicado"}</DialogDescription>
            </DialogHeader>
            {popup.imageUrl && <img src={popup.imageUrl} alt={popup.title} className="max-h-[55vh] w-full rounded-lg border object-contain" />}
            <p className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed">{popup.body}</p>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={close}>Fechar</Button>
              {!isRead(popup.id) && <Button type="button" onClick={() => { markRead([popup.id]); close(); }}><CheckCheck className="h-4 w-4" /> Marcar como lido</Button>}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </NotificationContext.Provider>
  );
}

export function NotificationBell({ className = "" }: { className?: string }) {
  const ctx = useContext(NotificationContext);
  const [open, setOpen] = useState(false);
  if (!ctx) return null;
  const { items, unread, isRead, markRead, remove, openNotice } = ctx;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={unread ? `Notificações (${unread} não lidas)` : "Notificações"} title="Notificações" className={`relative ${className}`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unread > 99 ? "99+" : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <p className="text-sm font-bold">Notificações</p>
          <div className="flex gap-1">
            {unread > 0 && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => markRead(items.map((i) => i.id))}><CheckCheck className="h-3.5 w-3.5" /> Ler todas</Button>}
            {items.length > 0 && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive" onClick={() => remove(items.map((i) => i.id))}><Trash2 className="h-3.5 w-3.5" /> Limpar</Button>}
          </div>
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {items.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">Nenhuma notificação.</p>}
          {items.map((i) => {
            const unreadItem = !isRead(i.id);
            const Icon = i.kind === "notice" ? Megaphone : UserPlus;
            return (
              <div key={i.id} className={`flex gap-3 border-b px-3 py-3 last:border-b-0 ${unreadItem ? "bg-primary/5" : ""}`}>
                <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Icon className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    {i.kind === "notice" ? (
                      <button type="button" className={`min-w-0 flex-1 break-words text-left text-sm hover:underline ${unreadItem ? "font-bold" : "font-medium"}`} onClick={() => { setOpen(false); openNotice(i.id); }}>{i.title}</button>
                    ) : (
                      <p className={`min-w-0 flex-1 break-words text-sm ${unreadItem ? "font-bold" : "font-medium"}`}>{i.title}</p>
                    )}
                    {unreadItem && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />}
                  </div>
                  <p className="mt-0.5 line-clamp-4 whitespace-pre-wrap break-words text-xs text-muted-foreground">{i.body}</p>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground">
                    {i.at && <span>{when(i.at)}</span>}
                    {i.kind === "notice" && <button type="button" className="font-semibold text-primary hover:underline" onClick={() => { setOpen(false); openNotice(i.id); }}>Ler</button>}
                    {unreadItem && <button type="button" className="font-semibold text-primary hover:underline" onClick={() => markRead([i.id])}>Marcar como lida</button>}
                    <button type="button" className="ml-auto inline-flex items-center gap-1 hover:text-destructive" aria-label="Excluir notificação" onClick={() => remove([i.id])}><Trash2 className="h-3 w-3" /> Excluir</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

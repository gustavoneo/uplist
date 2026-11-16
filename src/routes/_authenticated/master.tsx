import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ShieldCheck, Users, Monitor, ListVideo, Megaphone, Settings, History, ExternalLink, Pencil, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { ADMIN_AREAS } from "@/lib/admin";
import { MasterOverview, MasterAccountControls } from "@/components/MasterInsights";
import { userFeatureInput } from "@/lib/admin";
import { getMasterDashboard, saveAnnouncement, saveAreaSetting, saveUserFeature, savePanelTypeSetting, saveOfficeBridge } from "@/lib/admin.functions";
import { PANEL_CATALOG, panelTypeEnabled, panelTypeSettingInput } from "@/lib/panels";

export const Route = createFileRoute("/_authenticated/master")({
  head: () => ({ meta: [
    { title: "Painel Master — UpList" }, { name: "description", content: "Administração exclusiva de contas, comunicados e configurações do UpList." },
    { property: "og:title", content: "Painel Master — UpList" }, { property: "og:description", content: "Administração exclusiva do UpList." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" },
  ] }), component: MasterPage,
});

function MasterPage() {
  const { user } = Route.useRouteContext();
  const { master } = useAdministrativeAccess();
  const read = useServerFn(getMasterDashboard);
  const saveNotice = useServerFn(saveAnnouncement);
  const saveArea = useServerFn(saveAreaSetting);
  const saveFeature = useServerFn(saveUserFeature);
  const savePanelType = useServerFn(savePanelTypeSetting);
  const saveBridge = useServerFn(saveOfficeBridge);
  const [bridgeDraft, setBridgeDraft] = useState<string | null>(null);
  const cache = useQueryClient();
  const q = useQuery({ queryKey: ["master-dashboard", user.id], queryFn: () => read(), enabled: master });
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<{ id?: string; title: string; body: string; published: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = async () => { await Promise.all([cache.invalidateQueries({ queryKey: ["master-dashboard", user.id] }), cache.invalidateQueries({ queryKey: ["admin-access", user.id] }), cache.invalidateQueries({ queryKey: ["published-announcements"] })]); };
  const mutate = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    try { await operation(); await refresh(); toast.success("Alteração salva."); return true; }
    catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); return false; }
    finally { setBusy(false); }
  };
  if (!master) return <p role="alert">Acesso exclusivo do Master.</p>;
  if (q.isPending) return <p className="py-12 text-muted-foreground">Carregando painel…</p>;
  if (q.isError || !q.data) return <div className="space-y-4"><p role="alert">Não foi possível carregar o painel.</p><Button onClick={() => q.refetch()}>Tentar novamente</Button></div>;
  const data = q.data;
  const date = (value: string) => new Date(value).toLocaleString("pt-BR");
  const accounts = data.accounts.filter((account) => (account.email ?? "").toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-primary" />Painel Master</h1><p className="mt-1 text-sm text-muted-foreground">UpList · Administração</p></div><Button variant="outline" asChild><a href="https://painel.forgent.pro" target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Forgent · Assinaturas</a></Button></header>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[
      { name: "Contas", count: data.counts.accounts, icon: Users }, { name: "Clientes", count: data.counts.customers, icon: Users },
      { name: "TVs", count: data.counts.devices, icon: Monitor }, { name: "Playlists", count: data.counts.playlists, icon: ListVideo },
    ].map((stat) => <div key={stat.name} className="rounded-lg border bg-card p-4"><stat.icon className="h-5 w-5 text-primary" /><p className="mt-3 text-3xl font-bold">{stat.count}</p><p className="text-sm text-muted-foreground">{stat.name}</p></div>)}</div>
    <Tabs defaultValue="overview"><TabsList className="h-auto w-full flex-wrap justify-start gap-1"><TabsTrigger value="overview"><Monitor className="mr-2 h-4 w-4" />Visão geral</TabsTrigger><TabsTrigger value="accounts"><Users className="mr-2 h-4 w-4" />Contas</TabsTrigger><TabsTrigger value="notices"><Megaphone className="mr-2 h-4 w-4" />Comunicados</TabsTrigger><TabsTrigger value="settings"><Settings className="mr-2 h-4 w-4" />Configurações</TabsTrigger><TabsTrigger value="audit"><History className="mr-2 h-4 w-4" />Histórico</TabsTrigger></TabsList>
      <TabsContent value="overview"><MasterOverview usage={data.usage} accounts={data.accounts} /></TabsContent>
      <TabsContent value="accounts" className="space-y-4 pt-4"><MasterAccountControls accounts={data.accounts} settings={data.settings} permissions={data.permissions} masterId={user.id} busy={busy} onSave={async (userId, area, enabled) => { await mutate(() => saveFeature({ data: userFeatureInput.parse({ userId, area, enabled }) })); }} /><Input aria-label="Pesquisar contas" placeholder="Pesquisar por e-mail" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-md" /><p className="text-sm text-muted-foreground">{accounts.length} conta(s) exibida(s) · {data.counts.accounts} no total</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b"><tr><th className="py-3 pr-4">E-mail</th><th className="py-3 pr-4">Cadastro</th><th className="py-3">WhatsApp</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.id} className="border-b"><td className="max-w-72 break-words py-3 pr-4">{account.email ?? "Sem e-mail"}</td><td className="whitespace-nowrap py-3 pr-4">{date(account.createdAt)}</td><td className="py-3">{account.phoneVerified ? "Confirmado" : "Não confirmado"}</td></tr>)}</tbody></table></div>{!accounts.length && <p className="py-6 text-muted-foreground">Nenhuma conta encontrada.</p>}</TabsContent>
      <TabsContent value="notices" className="space-y-4 pt-4"><Button disabled={busy} onClick={() => setEdit({ title: "", body: "", published: false })}><Plus className="mr-2 h-4 w-4" />Novo comunicado</Button>{edit && <form className="space-y-3 border-y py-5" onSubmit={async (e) => { e.preventDefault(); if (await mutate(() => saveNotice({ data: edit }))) setEdit(null); }}><Input aria-label="Título do comunicado" placeholder="Título" maxLength={120} required value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /><Textarea aria-label="Mensagem do comunicado" placeholder="Mensagem" rows={5} maxLength={4000} required value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /><label className="flex items-center gap-3 text-sm"><Switch checked={edit.published} disabled={busy} onCheckedChange={(published) => setEdit({ ...edit, published })} />Publicado</label><div className="flex gap-2"><Button disabled={busy} type="submit"><Save className="mr-2 h-4 w-4" />Salvar</Button><Button disabled={busy} variant="outline" type="button" onClick={() => setEdit(null)}>Cancelar</Button></div></form>}{data.notices.map((notice) => <article key={notice.id} className="border-b py-4"><div className="flex items-start justify-between gap-3"><h2 className="break-words font-bold">{notice.title}</h2><Button aria-label={`Editar ${notice.title}`} title="Editar comunicado" size="icon" variant="ghost" disabled={busy} onClick={() => setEdit({ id: notice.id, title: notice.title, body: notice.body, published: notice.published })}><Pencil className="h-4 w-4" /></Button></div><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{notice.body}</p><div className="mt-3 flex items-center gap-3"><Switch aria-label={`Publicar ${notice.title}`} disabled={busy} checked={notice.published} onCheckedChange={(published) => mutate(() => saveNotice({ data: { id: notice.id, title: notice.title, body: notice.body, published } }))} /><span className="text-sm">{notice.published ? "Publicado" : "Rascunho"}</span></div></article>)}{!data.notices.length && <p className="py-6 text-muted-foreground">Nenhum comunicado cadastrado.</p>}</TabsContent>
      <TabsContent value="settings" className="pt-4">
        <section className="mb-8 border-b pb-6">
          <h2 className="text-lg font-bold">Ponte Office · UniPlay</h2>
          <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            if (await mutate(() => saveBridge({ data: { url: bridgeDraft ?? data.officeBridgeUrl } }))) setBridgeDraft(null);
          }}>
            <div className="min-w-0 flex-1"><label htmlFor="office-bridge-url" className="mb-2 block text-sm font-medium">URL da ponte Office</label>
              <Input id="office-bridge-url" type="url" required disabled={busy} value={bridgeDraft ?? data.officeBridgeUrl} onChange={(event) => setBridgeDraft(event.target.value)} placeholder="https://sua-ponte.trycloudflare.com" />
            </div>
            <Button type="submit" disabled={busy}><Save className="mr-2 h-4 w-4" />Salvar URL</Button>
          </form>
        </section>
        <section className="mb-8">
          <h2 className="text-lg font-bold">Tipos de painel · Novos servidores</h2>
          {PANEL_CATALOG.map((panel) => {
            const enabled = panelTypeEnabled(panel.id, data.settings);
            return <div key={panel.id} className="flex items-center justify-between gap-4 border-b py-4">
              <div><label htmlFor={`panel-type-${panel.id}`} className="font-medium">{panel.name}</label><p className="text-sm text-muted-foreground">{enabled ? "Cadastro liberado" : "Cadastro desativado"}</p></div>
              <Switch id={`panel-type-${panel.id}`} disabled={busy} checked={enabled} onCheckedChange={(enabled) => mutate(() => savePanelType({ data: panelTypeSettingInput.parse({ area: `panel-type:${panel.id}`, enabled }) }))} />
            </div>;
          })}
        </section>
        <h2 className="text-lg font-bold">Áreas do aplicativo</h2>
        {ADMIN_AREAS.map((area) => {
          const enabled = data.settings.find((setting) => setting.area === area.id)?.enabled ?? !["migracao", "painel-x3"].includes(area.id);
          return <div key={area.id} className="flex items-center justify-between gap-4 border-b py-4"><div><label htmlFor={`area-${area.id}`} className="font-medium">{area.label}</label><p className="text-sm text-muted-foreground">{enabled ? "Padrão geral: liberado" : "Padrão geral: desativado"}</p></div><Switch id={`area-${area.id}`} disabled={busy} checked={enabled} onCheckedChange={(enabled) => mutate(() => saveArea({ data: { area: area.id, enabled } }))} /></div>;
        })}
      </TabsContent>
      <TabsContent value="audit" className="space-y-3 pt-4"><p className="text-sm text-muted-foreground">Últimas 100 alterações</p>{data.audit.map((event) => <div key={event.id} className="border-b py-3 text-sm"><p className="font-medium">{event.resource === "admin_announcements" ? "Comunicado" : event.resource === "admin_user_features" ? "Permissão individual" : "Configuração"} · {event.action === "INSERT" ? "Criação" : event.action === "DELETE" ? "Restaurar padrão" : "Alteração"}</p><p className="mt-1 text-muted-foreground">{date(event.created_at)} · {event.actor_id === user.id ? user.email : "Master"}</p><p className="break-all text-xs text-muted-foreground">{event.resource_id}</p></div>)}{!data.audit.length && <p className="py-6 text-muted-foreground">Nenhuma alteração registrada.</p>}</TabsContent>
    </Tabs>
  </div>;
}
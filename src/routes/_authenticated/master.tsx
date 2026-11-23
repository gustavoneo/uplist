import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Users,
  Monitor,
  ListVideo,
  Megaphone,
  Settings,
  History,
  ExternalLink,
  Pencil,
  Plus,
  Save,
  RefreshCw,
  Handshake,
  Store,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useAdministrativeAccess } from "@/components/AdministrativeAccess";
import { ADMIN_AREAS, DEFAULT_OFF_AREAS } from "@/lib/admin";
import { PendingSalesCard } from "@/components/PendingSalesAlert";
import { MasterOverview, MasterAccountControls } from "@/components/MasterInsights";
import { userFeatureInput } from "@/lib/admin";
import {
  getMasterDashboard,
  saveAnnouncement,
  deleteAnnouncement,
  saveAreaSetting,
  saveUserFeature,
  savePanelTypeSetting,
  saveOfficeBridge,
} from "@/lib/admin.functions";
import iconAsset from "@/assets/uplist_mark.png.asset.json";
import { Stat } from "@/components/ResellerUI";
import { PANEL_CATALOG, panelTypeEnabled, panelTypeSettingInput } from "@/lib/panels";

import {
  DirectoryToolbar,
  DirectoryPagination,
  useDashboardDirectory,
} from "@/components/DashboardDirectory";

export const Route = createFileRoute("/_authenticated/master")({
  head: () => ({
    meta: [
      { title: "Painel Owner — UpList" },
      {
        name: "description",
        content: "Administração exclusiva de contas, comunicados e configurações do UpList.",
      },
      { property: "og:title", content: "Painel Owner — UpList" },
      { property: "og:description", content: "Administração exclusiva do UpList." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: MasterPage,
});

function MasterPage() {
  const { user } = Route.useRouteContext();
  const { master } = useAdministrativeAccess();
  const read = useServerFn(getMasterDashboard);
  const saveNotice = useServerFn(saveAnnouncement);
  const removeNotice = useServerFn(deleteAnnouncement);
  const saveArea = useServerFn(saveAreaSetting);
  const saveFeature = useServerFn(saveUserFeature);
  const savePanelType = useServerFn(savePanelTypeSetting);
  const saveBridge = useServerFn(saveOfficeBridge);
  const [bridgeDraft, setBridgeDraft] = useState<string | null>(null);
  const cache = useQueryClient();
  const q = useQuery({
    queryKey: ["master-dashboard", user.id],
    queryFn: () => read(),
    enabled: master,
  });
  const accountsDirectory = useDashboardDirectory();
  const auditDirectory = useDashboardDirectory();
  const noticesDirectory = useDashboardDirectory();
  const [tab, setTab] = useState("overview");
  const [edit, setEdit] = useState<{
    id?: string;
    title: string;
    body: string;
    published: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const noticeFormRef = useRef<HTMLFormElement>(null);
  const editKey = edit ? edit.id ?? "new" : null;
  useEffect(() => {
    if (!editKey) return;
    const form = noticeFormRef.current;
    form?.scrollIntoView({ behavior: "smooth", block: "start" });
    form?.querySelector("input")?.focus({ preventScroll: true });
  }, [editKey]);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["master-dashboard", user.id] }),
      cache.invalidateQueries({ queryKey: ["admin-access", user.id] }),
      cache.invalidateQueries({ queryKey: ["published-announcements"] }),
    ]);
  };
  const mutate = async (operation: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await operation();
      await refresh();
      toast.success("Alteração salva.");
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!master) return <p role="alert">Acesso exclusivo do Owner.</p>;
  if (q.isPending) return <p className="py-12 text-muted-foreground">Carregando painel…</p>;
  if (q.isError || !q.data)
    return (
      <div className="space-y-4">
        <p role="alert">Não foi possível carregar o painel.</p>
        <Button onClick={() => q.refetch()}>Tentar novamente</Button>
      </div>
    );
  const data = q.data;
  const date = (value: string) => new Date(value).toLocaleString("pt-BR");
  const accountResult = accountsDirectory.apply(data.accounts, (a) => ({
    text: a.email ?? "",
    status: a.phoneVerified ? "verified" : "unverified",
    date: a.createdAt,
    value: a.devices ?? 0,
  }));
  const auditResult = auditDirectory.apply(data.audit, (a) => ({
    text: `${a.resource} ${a.action} ${a.resource_id}`,
    status: a.resource,
    date: a.created_at,
  }));
  const noticeResult = noticesDirectory.apply(data.notices, (n) => ({
    text: `${n.title} ${n.body}`,
    status: n.published ? "published" : "draft",
  }));
  return (
    <div className="dashboard-workspace master-refresh space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="dashboard-brand">
          <img src={iconAsset.url} alt="UpLIST" />
          <div>
            <p className="dashboard-kicker">UpLIST · Central de controle</p>
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              <ShieldCheck className="h-6 w-6 text-primary" />
              Painel Owner
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Administração da plataforma</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Atualizar painel Owner"
            title="Atualizar dados"
            disabled={q.isFetching}
            onClick={() => q.refetch()}
          >
            <RefreshCw
              className={`h-4 w-4 ${q.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
            />
          </Button>
          <Button variant="outline" asChild>
            <a href="https://painel.forgent.pro" target="_blank" rel="noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" />
              Forgent · Assinaturas
            </a>
          </Button>
        </div>
      </header>
      <div className="dashboard-metrics grid grid-cols-2 lg:grid-cols-4">
        {[
          { name: "Contas", count: data.counts.accounts, icon: Users },
          { name: "Clientes", count: data.counts.customers, icon: Users },
          { name: "TVs", count: data.counts.devices, icon: Monitor },
          { name: "Playlists", count: data.counts.playlists, icon: ListVideo },
        ].map((stat) => (
          <Stat key={stat.name} label={stat.name} value={stat.count} icon={stat.icon} />
        ))}
      </div>
      <Tabs value={tab} onValueChange={setTab} className="dashboard-tabs">
        <TabsList className="master-tabs grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-5 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:px-2 [&>button]:text-xs sm:[&>button]:text-sm">
          <TabsTrigger value="overview">
            <Monitor className="mr-2 h-4 w-4" />
            Visão geral
          </TabsTrigger>
          <TabsTrigger value="accounts">
            <Users className="mr-2 h-4 w-4" />
            Contas
          </TabsTrigger>
          <TabsTrigger value="notices">
            <Megaphone className="mr-2 h-4 w-4" />
            Comunicados
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings className="mr-2 h-4 w-4" />
            Configurações
          </TabsTrigger>
          <TabsTrigger value="audit">
            <History className="mr-2 h-4 w-4" />
            Histórico
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="space-y-6 pt-5">
          <section className="master-welcome flex flex-wrap items-center justify-between gap-4"><div><p className="mb-2 text-xs font-semibold text-primary">Central de controle</p><h2>Visão da plataforma UpLIST</h2><p className="mt-2 text-sm text-muted-foreground">Contas, uso, comunicados e configurações em um só lugar.</p></div><div className="flex flex-wrap gap-2"><Button onClick={() => setTab("accounts")}><Users className="h-4 w-4" />Ver contas</Button><Button variant="outline" onClick={() => setTab("notices")}><Megaphone className="h-4 w-4" />Comunicados</Button></div></section>
          <div className="dashboard-finance-layout">
            <section className="dashboard-finance">
              <p className="dashboard-kicker">Presença na plataforma</p>
              <h2>Atividade dos usuários</h2>
              <p className="dashboard-finance-value">
                {data.usage.activeToday}
                <span className="ml-3 text-sm font-semibold text-muted-foreground">
                  ativos hoje
                </span>
              </p>
              <div className="dashboard-finance-details">
                <div>
                  <span>Ativos em 30 dias</span>
                  <strong>{data.usage.active30Days}</strong>
                </div>
                <div>
                  <span>Acessos em 30 dias</span>
                  <strong>{data.usage.visits30Days.toLocaleString("pt-BR")}</strong>
                </div>
              </div>
            </section>
            <section className="dashboard-activity">
              <div className="dashboard-section-heading">
                <div>
                  <p className="dashboard-kicker">Últimos 30 dias</p>
                  <h2>Funções mais usadas</h2>
                </div>
              </div>
              {data.usage.ranking.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum acesso registrado ainda.</p>
              ) : (
                <ol className="space-y-3">
                  {(() => {
                    const top = Math.max(1, ...data.usage.ranking.map((r) => r.visits));
                    return [...data.usage.ranking]
                      .sort((a, b) => b.visits - a.visits)
                      .map((row, index) => (
                        <li key={row.area} className="space-y-1">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="font-semibold">
                              {index + 1}º {ADMIN_AREAS.find((a) => a.id === row.area)?.label ?? row.area}
                            </span>
                            <span className="tabular-nums text-muted-foreground">
                              {row.visits.toLocaleString("pt-BR")} acessos · {row.users} {row.users === 1 ? "usuário" : "usuários"}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-muted">
                            <div className="h-2 rounded-full" style={{ width: `${(row.visits / top) * 100}%`, background: `var(--rank-${(index % 11) + 1})` }} />
                          </div>
                        </li>
                      ));
                  })()}
                </ol>
              )}
            </section>
          </div>
          <section className="border-y py-5">
            <h2 className="mb-4 text-lg font-bold">Central de administração</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Button
                variant="outline"
                className="h-auto justify-start whitespace-normal py-4"
                asChild
              >
                <Link to="/owner/revendedores">
                  <Handshake className="h-5 w-5 shrink-0" />
                  Rede de revendedores
                </Link>
              </Button>
              <Button
                variant="outline"
                className="h-auto justify-start whitespace-normal py-4"
                asChild
              >
                <Link to="/owner/apps">
                  <Store className="h-5 w-5 shrink-0" />
                  Catálogo de ativações
                </Link>
              </Button>
              <Button
                variant="outline"
                className="h-auto justify-start whitespace-normal py-4"
                onClick={() => setTab("accounts")}
              >
                <Users className="h-5 w-5 shrink-0" />
                Contas e permissões
              </Button>
              <Button
                variant="outline"
                className="h-auto justify-start whitespace-normal py-4"
                onClick={() => setTab("settings")}
              >
                <Settings className="h-5 w-5 shrink-0" />
                Áreas e integrações
              </Button>
            </div>
          </section>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="border-l-2 border-warning pl-4">
              <p className="text-2xl font-bold">
                {data.accounts.filter((a) => !a.phoneVerified).length}
              </p>
              <p className="text-sm text-muted-foreground">WhatsApp não confirmado</p>
            </div>
            <div className="border-l-2 border-success pl-4">
              <p className="text-2xl font-bold">{data.notices.filter((n) => n.published).length}</p>
              <p className="text-sm text-muted-foreground">Comunicados publicados</p>
            </div>
            <div className="border-l-2 border-primary pl-4">
              <p className="text-2xl font-bold">{data.permissions.length}</p>
              <p className="text-sm text-muted-foreground">Permissões individuais definidas</p>
            </div>
          </div>
          <PendingSalesCard />
          <MasterOverview usage={data.usage} accounts={data.accounts} compact />
        </TabsContent>
        <TabsContent value="accounts" className="space-y-4 pt-4">
          <MasterAccountControls
            accounts={data.accounts}
            settings={data.settings}
            permissions={data.permissions}
            masterId={user.id}
            busy={busy}
            onSave={async (userId, area, enabled) => {
              await mutate(() =>
                saveFeature({ data: userFeatureInput.parse({ userId, area, enabled }) }),
              );
            }}
          />
          <DirectoryToolbar
            directory={accountsDirectory}
            label="contas"
            total={accountResult.total}
            statuses={[
              { value: "verified", label: "WhatsApp confirmado" },
              { value: "unverified", label: "WhatsApp não confirmado" },
            ]}
            period
            numeric
          />
          <p className="text-xs text-muted-foreground">
            {data.accounts.length} contas carregadas · {data.counts.accounts} no total
          </p>
          <div className="resale-table-wrap">
            <table className="w-full text-left text-sm">
              <thead className="border-b">
                <tr>
                  <th className="py-3 pr-4">E-mail</th>
                  <th className="py-3 pr-4">Cadastro</th>
                  <th className="py-3">WhatsApp</th>
                  <th className="py-3">Clientes / TVs / Listas</th>
                  <th className="py-3">Último acesso</th>
                </tr>
              </thead>
              <tbody>
                {accountResult.rows.map((account) => (
                  <tr key={account.id} className="border-b">
                    <td data-label="E-mail" className="max-w-72 break-words py-3 pr-4">
                      {account.email ?? "Sem e-mail"}
                    </td>
                    <td data-label="Cadastro" className="py-3 pr-4">
                      {date(account.createdAt)}
                    </td>
                    <td data-label="WhatsApp" className="py-3">
                      {account.phoneVerified ? "Confirmado" : "Não confirmado"}
                    </td>
                    <td data-label="Clientes / TVs / Listas" className="py-3 tabular-nums">
                      {account.customers ?? 0} / {account.devices ?? 0} / {account.playlists ?? 0}
                    </td>
                    <td data-label="Último acesso" className="py-3">
                      {account.last_used_at ? date(account.last_used_at) : "Sem registro"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DirectoryPagination result={accountResult} directory={accountsDirectory} />
          {!accountResult.total && (
            <p className="py-6 text-muted-foreground">Nenhuma conta encontrada.</p>
          )}
        </TabsContent>
        <TabsContent value="notices" className="space-y-4 pt-4">
          <Button
            disabled={busy}
            onClick={() => setEdit({ title: "", body: "", published: false })}
          >
            <Plus className="mr-2 h-4 w-4" />
            Novo comunicado
          </Button>
          {edit && (
            <form
              ref={noticeFormRef}
              className="scroll-mt-24 space-y-3 border-y py-5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await mutate(() => saveNotice({ data: edit }))) setEdit(null);
              }}
            >
              <p className="text-sm font-bold">{edit.id ? "Editando comunicado" : "Novo comunicado"}</p>
              <Input
                aria-label="Título do comunicado"
                placeholder="Título"
                maxLength={120}
                required
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
              <Textarea
                aria-label="Mensagem do comunicado"
                placeholder="Mensagem"
                rows={5}
                maxLength={4000}
                required
                value={edit.body}
                onChange={(e) => setEdit({ ...edit, body: e.target.value })}
              />
              <label className="flex items-center gap-3 text-sm">
                <Switch
                  checked={edit.published}
                  disabled={busy}
                  onCheckedChange={(published) => setEdit({ ...edit, published })}
                />
                Publicado
              </label>
              <div className="flex gap-2">
                <Button disabled={busy} type="submit">
                  <Save className="mr-2 h-4 w-4" />
                  Salvar
                </Button>
                <Button
                  disabled={busy}
                  variant="outline"
                  type="button"
                  onClick={() => setEdit(null)}
                >
                  Cancelar
                </Button>
              </div>
            </form>
          )}
          <DirectoryToolbar
            directory={noticesDirectory}
            label="comunicados"
            total={noticeResult.total}
            statuses={[
              { value: "published", label: "Publicados" },
              { value: "draft", label: "Rascunhos" },
            ]}
            dates={false}
          />
          <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir comunicado?</AlertDialogTitle>
                <AlertDialogDescription className="break-words">
                  "{deleting?.title}" será desativado e removido para todos.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    const target = deleting;
                    setDeleting(null);
                    if (target) void mutate(() => removeNotice({ data: { id: target.id } }));
                  }}
                >
                  Excluir
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {noticeResult.rows.map((notice) => (
            <article key={notice.id} className="border-b py-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 flex-1 break-words font-bold">{notice.title}</h2>
                <div className="flex shrink-0 items-center gap-1">
                <Button
                  aria-label={`Editar ${notice.title}`}
                  title="Editar comunicado"
                  size="icon"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    setEdit({
                      id: notice.id,
                      title: notice.title,
                      body: notice.body,
                      published: notice.published,
                    })
                  }
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  aria-label={`Excluir ${notice.title}`}
                  title="Excluir comunicado"
                  size="icon"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10"
                  disabled={busy}
                  onClick={() => setDeleting({ id: notice.id, title: notice.title })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                </div>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
                {notice.body}
              </p>
              <div className="mt-3 flex items-center gap-3">
                <Switch
                  aria-label={`Publicar ${notice.title}`}
                  disabled={busy}
                  checked={notice.published}
                  onCheckedChange={(published) =>
                    mutate(() =>
                      saveNotice({
                        data: { id: notice.id, title: notice.title, body: notice.body, published },
                      }),
                    )
                  }
                />
                <span className="text-sm">{notice.published ? "Publicado" : "Rascunho"}</span>
              </div>
            </article>
          ))}
          <DirectoryPagination result={noticeResult} directory={noticesDirectory} />
          {!noticeResult.total && (
            <p className="py-6 text-muted-foreground">Nenhum comunicado cadastrado.</p>
          )}
        </TabsContent>
        <TabsContent value="settings" className="pt-4">
          <section className="mb-8 border-b pb-6">
            <h2 className="text-lg font-bold">Ponte Office · UniPlay</h2>
            <form
              className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={async (event) => {
                event.preventDefault();
                if (busy) return;
                if (
                  await mutate(() =>
                    saveBridge({ data: { url: bridgeDraft ?? data.officeBridgeUrl } }),
                  )
                )
                  setBridgeDraft(null);
              }}
            >
              <div className="min-w-0 flex-1">
                <label htmlFor="office-bridge-url" className="mb-2 block text-sm font-medium">
                  URL da ponte Office
                </label>
                <Input
                  id="office-bridge-url"
                  type="url"
                  required
                  disabled={busy}
                  value={bridgeDraft ?? data.officeBridgeUrl}
                  onChange={(event) => setBridgeDraft(event.target.value)}
                  placeholder="https://bridge.uplist.site"
                />
              </div>
              <Button type="submit" disabled={busy}>
                <Save className="mr-2 h-4 w-4" />
                Salvar URL
              </Button>
            </form>
          </section>
          <section className="mb-8">
            <h2 className="text-lg font-bold">Renovação de clientes no painel</h2>
            <div className="flex items-center justify-between gap-4 border-b py-4">
              <div>
                <label htmlFor="feature-renovacao" className="font-medium">Renovar cliente (painéis Sigma)</label>
                <p className="text-sm text-muted-foreground">
                  {data.settings.some((s) => s.area === "feature:renovacao" && s.enabled) ? "Liberado para todos os usuários" : "Visível só para você (Owner)"}
                </p>
              </div>
              <Switch
                id="feature-renovacao"
                disabled={busy}
                checked={data.settings.some((s) => s.area === "feature:renovacao" && s.enabled)}
                onCheckedChange={(enabled) => mutate(() => savePanelType({ data: panelTypeSettingInput.parse({ area: "feature:renovacao", enabled }) }))}
              />
            </div>
          </section>
          <section className="mb-8">
            <h2 className="text-lg font-bold">Tipos de painel · Novos servidores</h2>
            {PANEL_CATALOG.map((panel) => {
              const enabled = panelTypeEnabled(panel.id, data.settings);
              return (
                <div
                  key={panel.id}
                  className="flex items-center justify-between gap-4 border-b py-4"
                >
                  <div>
                    <label htmlFor={`panel-type-${panel.id}`} className="font-medium">
                      {panel.name}
                    </label>
                    <p className="text-sm text-muted-foreground">
                      {enabled ? "Cadastro liberado" : "Cadastro desativado"}
                    </p>
                  </div>
                  <Switch
                    id={`panel-type-${panel.id}`}
                    disabled={busy}
                    checked={enabled}
                    onCheckedChange={(enabled) =>
                      mutate(() =>
                        savePanelType({
                          data: panelTypeSettingInput.parse({
                            area: `panel-type:${panel.id}`,
                            enabled,
                          }),
                        }),
                      )
                    }
                  />
                </div>
              );
            })}
          </section>
          <h2 className="text-lg font-bold">Áreas do aplicativo</h2>
          {ADMIN_AREAS.map((area) => {
            const enabled =
              data.settings.find((setting) => setting.area === area.id)?.enabled ??
              !DEFAULT_OFF_AREAS.includes(area.id);
            return (
              <div key={area.id} className="flex items-center justify-between gap-4 border-b py-4">
                <div>
                  <label htmlFor={`area-${area.id}`} className="font-medium">
                    {area.label}
                  </label>
                  <p className="text-sm text-muted-foreground">
                    {enabled ? "Padrão geral: liberado" : "Padrão geral: desativado"}
                  </p>
                </div>
                <Switch
                  id={`area-${area.id}`}
                  disabled={busy}
                  checked={enabled}
                  onCheckedChange={(enabled) =>
                    mutate(() => saveArea({ data: { area: area.id, enabled } }))
                  }
                />
              </div>
            );
          })}
        </TabsContent>
        <TabsContent value="audit" className="space-y-3 pt-4">
          <DirectoryToolbar
            directory={auditDirectory}
            label="histórico"
            total={auditResult.total}
            statuses={[
              { value: "admin_announcements", label: "Comunicados" },
              { value: "admin_user_features", label: "Permissões individuais" },
              { value: "admin_system_settings", label: "Configurações" },
            ]}
            period
          />
          <p className="text-sm text-muted-foreground">Últimas 100 alterações disponíveis</p>
          {auditResult.rows.map((event) => (
            <div key={event.id} className="border-b py-3 text-sm">
              <p className="font-medium">
                {event.resource === "admin_announcements"
                  ? "Comunicado"
                  : event.resource === "admin_user_features"
                    ? "Permissão individual"
                    : "Configuração"}{" "}
                ·{" "}
                {event.action === "INSERT"
                  ? "Criação"
                  : event.action === "DELETE"
                    ? "Restaurar padrão"
                    : "Alteração"}
              </p>
              <p className="mt-1 text-muted-foreground">
                {date(event.created_at)} ·{" "}
                {event.actor_id === user.id ? user.email : "Administrador"}
              </p>
              <p className="break-all text-xs text-muted-foreground">{event.resource_id}</p>
            </div>
          ))}
          <DirectoryPagination result={auditResult} directory={auditDirectory} />
          {!auditResult.total && (
            <p className="py-6 text-muted-foreground">Nenhuma alteração registrada.</p>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Eye, EyeOff, KeyRound, ListPlus, Monitor, Plus, Search, Trash2, Pencil, RefreshCw, Copy, LogOut,
  Lock, UserRound, History, UserPlus, Loader2, ExternalLink, Share2, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PlaylistDialog } from "@/components/PlaylistDialog";
import { ReplicatePlaylistDialog } from "@/components/ReplicatePlaylistDialog";
import { APP_CATALOG, enabledApps, findApp, findManualApp } from "@/lib/app-catalog";
import { AppLogo } from "@/components/AppLogo";
import { CLIENTS_KEY, groupClients, mergeRemotePlaylists, personKey, type Client, type Playlist } from "@/lib/clients";
import { formatPhone, relativeTime } from "@/lib/iptv";
import { isValidDeviceIdentifier } from "@/lib/device-identifier";
import { DeviceIdentifierInput } from "@/components/DeviceIdentifierInput";
import { useCloudStore as useLocalStore } from "@/hooks/use-cloud-store";
import { useIsTrial, usePlan } from "@/hooks/use-trial";
import { planLimitError } from "@/lib/license-plans";
import { TrialLocked } from "@/components/TrialLocked";
import { trialLimitReached } from "@/lib/clients";
import { solveCaptcha } from "@/lib/captcha.functions";
import { captchaPng } from "@/lib/captcha-image";
import { externalPortal, friendlyPortalError, getDriver, isUploadOnlyApp, isUploadSession, needsCaptcha, needsDeviceKey } from "@/lib/portal-drivers";
import type { PortalInput as FullPortalInput } from "@/lib/portal.functions";
import { queuedPortalAction } from "@/lib/queued-portal";
import { sendPlaylistTo } from "@/lib/device-session";
import { replicationTargets } from "@/lib/replication";
import { usePlaylistScroll } from "@/hooks/use-playlist-scroll";

interface Remote { token: string; expires: string | null }
interface PendingCaptcha { client: Client; svg: string; captchaToken: string; cookie: string }
type PortalInput = Omit<FullPortalInput, "appId" | "mac">;

export const Route = createFileRoute("/_authenticated/")({
  validateSearch: (s: Record<string, unknown>): { client?: string; novaPlaylist?: boolean } => ({
    ...(typeof s["client"] === "string" ? { client: s["client"] } : {}),
    ...(s["novaPlaylist"] === true || s["novaPlaylist"] === "true" ? { novaPlaylist: true } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Carregar Playlists nos Apps — UpLIST" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Cadastre clientes com app, MAC e Device Key e gerencie as playlists de cada aparelho." },
      { property: "og:title", content: "Carregar Playlists nos Apps — UpLIST" },
      { property: "og:description", content: "Clientes, aparelhos e playlists IPTV em um só painel." },
    ],
  }),
  component: PlaylistsPage,
});


const DEFAULT_APP = APP_CATALOG.find((a) => a.id === "9xtream-4k-player") ?? APP_CATALOG[0]!;
const ACTIVE_APPS = enabledApps();


function PlaylistsPage() {
  const { client: clientParam, novaPlaylist } = Route.useSearch();
  const [clients, setClients, clientsReady] = useLocalStore<Client[]>(CLIENTS_KEY, []);
  const isTrial = useIsTrial();
  const plan = usePlan();
  const trialBlocked = (c: Client) => { const m = planLimitError(clients, c, plan); if (m) toast.error("Limite do plano atingido", { description: m }); return !!m; };
  const [hiddenHistory, setHiddenHistory] = useLocalStore<string[]>("uplist.history.hidden", []);
  const history = [...clients].filter((c) => !hiddenHistory.includes(c.id)).sort((a, b) => b.lastAccess - a.lastAccess).slice(0, 10);
  const [confirmClear, setConfirmClear] = useState(false);
  const [appId, setAppId] = useState(DEFAULT_APP.id);
  const [appQuery, setAppQuery] = useState("");
  const [clientQuery, setClientQuery] = useState("");
  const [selectedClient, setSelectedClient] = useState<string>("");
  const [mac, setMac] = useState("");
  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [notes, setNotes] = useState("");
  const [save, setSave] = useState(true);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState<Client | null>(null);
  const [connectionRevision, setConnectionRevision] = useState(0);
  const [newClientOpen, setNewClientOpen] = useState(false);

  const app = findApp(appId) ?? DEFAULT_APP;
  const apps = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    return q ? ACTIVE_APPS.filter((a) => a.name.toLowerCase().includes(q)) : ACTIVE_APPS;
  }, [appQuery]);
  const filteredClients = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return clients.filter((c) => !q || c.name.toLowerCase().includes(q) || (digits && c.whatsapp?.replace(/\D/g, "").includes(digits)));
  }, [clients, clientQuery]);
  const clientGroups = useMemo(() => groupClients(filteredClients), [filteredClients]);
  const [selectedPerson, setSelectedPerson] = useState("");
  const personApps = useMemo(() => clients.filter((c) => personKey(c) === selectedPerson && !findManualApp(c.appId)), [clients, selectedPerson]);
  /** Picking a person shows their apps; a person with a single app loads it right away. */
  function clearForm(keepQuery = false) {
    setMac(""); setKey(""); setName(""); setWhatsapp(""); setNotes(""); setShowKey(false); setAppId(DEFAULT_APP.id);
    if (!keepQuery) setClientQuery("");
    setSelectedClient(""); setSelectedPerson(""); setSession(null); setRemote(null); setCaptcha(null); setCaptchaText("");
    pendingSave.current = null;
  }

  /** Picking a person fills their name/phone and shows their apps; "Selecionar Cliente" clears the form. */
  function pickPerson(k: string) {
    if (!k) { clearForm(true); return; }
    setSelectedPerson(k);
    setSelectedClient("");
    const all = clients.filter((c) => personKey(c) === k);
    const list = all.filter((c) => !findManualApp(c.appId));
    const first = all[0];
    if (first) { setName(first.name); setWhatsapp(first.whatsapp ? formatPhone(first.whatsapp) : ""); setMac(""); setKey(""); setNotes(""); }
    if (list.length === 1 && list[0]) loadClient(list[0].id);
  }

  /** A new client is only saved after the portal accepts its MAC/key. */
  const pendingSave = useRef<string | null>(null);
  const upsert = (c: Client) => setClients((all) => (all.some((x) => x.id === c.id) ? all.map((x) => (x.id === c.id ? c : x)) : [c, ...all]));

  const [remote, setRemote] = useState<Remote | null>(null);
  const [captcha, setCaptcha] = useState<PendingCaptcha | null>(null);
  const [captchaText, setCaptchaText] = useState("");

  const portal = async (c: Client, extra: PortalInput) => {
    try {
      const r = await queuedPortalAction({ data: { appId: c.appId, mac: c.mac, ...extra } });
      return r.ok ? r : { ...r, error: friendlyPortalError(r.error) };
    } catch (err) {
      return { ok: false as const, error: friendlyPortalError(err) };
    }
  };

  function finishSession(c: Client, r: Remote | null, playlists?: Playlist[]) {
    const updated = { ...c, lastAccess: Date.now(), ...(playlists ? { playlists } : {}) };
    setSession(updated);
    setConnectionRevision((revision) => revision + 1);
    setRemote(r);
    if (pendingSave.current === c.id || clients.some((x) => x.id === c.id)) upsert(updated);
    pendingSave.current = null;
    toast.success(`${updated.name || "Aparelho"} conectado`, { className: "toast-glass", description: `${findApp(c.appId)?.name ?? ""} · ${c.mac}${r ? " · portal oficial" : ""}`, position: "bottom-center", duration: 2000 });
  }

  async function fetchRemoteList(c: Client, token: string, extra: Playlist[] = []): Promise<{ playlists: Playlist[]; expires: string | null } | null> {
    // Upload-page apps (e.g. Brasil IPTV) can't read the TV's lists: keep the ones saved here.
    if (isUploadSession(token)) return { playlists: c.playlists, expires: null };
    const r = await portal(c, { action: "list", token });
    if (!r.ok) { toast.error("Não foi possível ler as playlists", { description: r.error }); return null; }
    return {
      expires: r.expires ?? null,
      playlists: mergeRemotePlaylists([...c.playlists, ...extra], r.playlists ?? []),
    };
  }

  async function loginRemote(c: Client, extra: Omit<PortalInput, "action">) {
    setLoading(true);
    try {
      const r = await portal(c, { action: "login", key: c.key, includeList: true, ...extra });
      if (!r.ok || !r.token) { toast.error(`Não foi possível conectar ao ${findApp(c.appId)?.name ?? "aplicativo"}`, { description: r.ok ? "O portal não devolveu o acesso. Nenhuma playlist foi alterada." : `${r.error} Nenhuma playlist foi alterada.` }); return false; }
      if (isUploadSession(r.token)) {
        finishSession(c, { token: r.token, expires: r.expires ?? null }, c.playlists);
        return true;
      }
      if (Array.isArray(r.playlists)) {
        finishSession(c, { token: r.token, expires: r.expires ?? null }, mergeRemotePlaylists(c.playlists, r.playlists));
        return true;
      }
      const list = await fetchRemoteList(c, r.token);
      finishSession(c, { token: r.token, expires: list?.expires ?? r.expires ?? null }, list?.playlists);
      return true;
    } finally { setLoading(false); }
  }

  async function openSession(c: Client) {
    if (!getDriver(c.appId)) { finishSession(c, null); return; }
    if (needsCaptcha(c.appId)) {
      setLoading(true);
      try {
        // Read the portal code automatically; only show the manual box if every try fails.
        let unusedCap: PendingCaptcha | null = null;
        for (let i = 0; i < 3; i++) {
          const cap = await portal(c, { action: "captcha" });
          if (!cap.ok || !cap.svg) {
            toast.error("Não foi possível abrir a verificação do portal", { description: cap.ok ? "O portal não devolveu o código." : cap.error });
            return;
          }
          const solved = await solveCaptcha({ data: { image: await captchaPng(cap.svg) } }).catch(() => ({ ok: false, code: "" }));
          if (!solved.ok) {
            unusedCap = { client: c, svg: cap.svg, captchaToken: cap.captchaToken ?? "", cookie: cap.cookie ?? "" };
            continue;
          }
          unusedCap = null;
          const r = await portal(c, { action: "login", key: c.key, captcha: solved.code, captchaToken: cap.captchaToken ?? "", cookie: cap.cookie ?? "", includeList: true });
          if (r.ok && r.token) {
            if (Array.isArray(r.playlists)) {
              finishSession(c, { token: r.token, expires: r.expires ?? null }, mergeRemotePlaylists(c.playlists, r.playlists));
              return;
            }
            const list = await fetchRemoteList(c, r.token);
            finishSession(c, { token: r.token, expires: list?.expires ?? r.expires ?? null }, list?.playlists);
            return;
          }
          if (!r.ok && /device key|mac/i.test(r.error) && !/verifica|captcha|c[oó]digo/i.test(r.error)) {
            toast.error(`Não foi possível conectar ao ${findApp(c.appId)?.name ?? "aplicativo"}`, { description: `${r.error} Nenhuma playlist foi alterada.` });
            return;
          }
        }
        if (unusedCap) {
          setCaptchaText("");
          setCaptcha(unusedCap);
          return;
        }
        const r = await portal(c, { action: "captcha" });
        if (!r.ok || !r.svg) { toast.error("Não foi possível abrir a verificação do portal", { description: r.ok ? "" : r.error }); return; }
        setCaptchaText("");
        setCaptcha({ client: c, svg: r.svg, captchaToken: r.captchaToken ?? "", cookie: r.cookie ?? "" });
      } finally { setLoading(false); }
      return;
    }
    await loginRemote(c, {});
  }

  async function submitCaptcha() {
    if (!captcha || !captchaText.trim()) return;
    const ok = await loginRemote(captcha.client, { captcha: captchaText.trim().toUpperCase(), captchaToken: captcha.captchaToken, cookie: captcha.cookie });
    if (ok) setCaptcha(null);
    else openSession(captcha.client);
  }

  const remoteOps = session && remote ? {
    expires: remote.expires,
    uploadOnly: isUploadSession(remote.token),
    refresh: async () => {
      if (isUploadSession(remote.token)) return;
      const list = await fetchRemoteList(session, remote.token);
      if (list) { updateSession({ ...session, playlists: list.playlists }); toast.success("Lista atualizada do portal"); }
    },
    save: async (p: Playlist, isEdit: boolean) => {
      const r = await portal(session, { action: "save", token: remote.token, playlist: { ...(isEdit ? { id: p.id } : {}), name: p.name, url: p.url, ...(p.pin ? { pin: p.pin } : {}) } });
      if (!r.ok) { toast.error("O portal recusou a playlist", { description: r.error }); return; }
      toast.success(isEdit ? "Playlist atualizada no aparelho" : "Playlist enviada para o aparelho");
      if (isUploadSession(remote.token)) {
        const updated = { ...session, playlists: [...session.playlists, p] };
        updateSession(updated);
        return;
      }
      const list = await fetchRemoteList(session, remote.token, [p]);
      if (list) updateSession({ ...session, playlists: list.playlists });
    },
    remove: async (p: Playlist, pin: string, quiet?: boolean) => {
      const r = await portal(session, { action: "delete", token: remote.token, playlistId: p.id, ...(pin ? { pin } : {}) });
      if (!r.ok) { toast.error("O portal não excluiu a playlist", { description: r.error }); return false; }
      if (!quiet) toast.success("Playlist excluída do aparelho");
      updateSession({ ...session, playlists: session.playlists.filter((x) => x.id !== p.id) });
      return true;
    },
  } : null;

  const siblings = session ? clients.filter((c) => c.id !== session.id && personKey(c) === personKey(session)) : [];
  const otherDevices = replicationTargets(clients, session);
  async function replicate(p: Playlist, targets: Client[]) {
    let ok = 0; const fails: string[] = [];
    const id = toast.loading(`Enviando "${p.name}" para ${targets.length} aparelho(s)...`);
    for (const c of targets) {
      try {
        const pl = await sendPlaylistTo(c, p);
        if (!await setClients((all) => all.map((x) => (x.id === c.id ? { ...x, playlists: pl } : x)))) throw new Error("Playlist enviada, mas não salva na conta.");
        ok++;
      } catch (e) { fails.push(`${findApp(c.appId)?.name ?? c.appId}${c.notes ? ` (${c.notes})` : ""}: ${(e as Error).message}`); }
    }
    toast.dismiss(id);
    if (fails.length) toast.warning(`${ok} aparelho(s) receberam a lista, ${fails.length} com erro`, { description: fails.join("\n") });
    else toast.success(`Lista enviada também para ${ok} outro(s) aparelho(s)`);
  }

  /** Picking a client fills the app, MAC and key and opens its playlists. */
  function loadClient(id: string) {
    setSelectedClient(id);
    const c = clients.find((x) => x.id === id);
    if (!c) return;
    if (findManualApp(c.appId)) { toast.error("Este app é de ativação manual", { description: "Use o menu Ativação Manual para enviar a lista." }); return; }
    setSelectedPerson(personKey(c));
    setHiddenHistory((h) => (h.includes(id) ? h.filter((x) => x !== id) : h));
    setAppId(c.appId); setMac(c.mac); setKey(c.key); setName(c.name); setWhatsapp(c.whatsapp ?? ""); setNotes(c.notes ?? "");
    openSession(c);
  }

  function connect() {
    if (!isValidDeviceIdentifier(appId, mac)) { toast.error("Identificação inválida", { description: appId === "cap-player" ? "Informe o MAC ou marque Usuário Windows e informe o UUID completo." : "Use o formato XX:XX:XX:XX:XX:XX" }); return; }
    if (needsDeviceKey(appId) && !key.trim()) { toast.error("Informe a Device Key / senha do app"); return; }
    const deviceKey = needsDeviceKey(appId) ? key : "";
    const existing = clients.find((x) => x.mac === mac && x.appId === appId);
    const c: Client = existing
      ? { ...existing, key: deviceKey, name: name || existing.name, whatsapp: whatsapp || existing.whatsapp, notes: notes.trim() || existing.notes }
      : { id: crypto.randomUUID(), name: name || "Sem nome", whatsapp: whatsapp || undefined, notes: notes.trim() || undefined, appId, mac, key: deviceKey, lastAccess: Date.now(), playlists: [] };
    if (!existing && save && trialBlocked(c)) return;
    if (existing) upsert(c);
    pendingSave.current = !existing && save ? c.id : null;
    openSession(c);
  }

  useEffect(() => {
    if (clientsReady && clientParam && clients.some((c) => c.id === clientParam)) loadClient(clientParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientsReady, clientParam]);

  const updateSession = (c: Client) => { setSession(c); if (clients.some((x) => x.id === c.id)) upsert(c); };

  if (isTrial && clientsReady && trialLimitReached(clients)) return <TrialLocked />;
  return (
    <div className="space-y-6">
      {/* App picker */}
      <section className="panel p-4 sm:p-5 md:p-7">
        <div className="relative flex items-start gap-4 overflow-hidden rounded-2xl bg-hero p-4 sm:p-5 text-primary-foreground shadow-glow md:p-6">
          <div className="pointer-events-none absolute inset-0 hero-grid" /><div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-foreground/40 to-transparent" />
          <div className="relative hidden h-14 w-14 shrink-0 place-items-center sm:grid rounded-2xl border border-primary-foreground/15 bg-primary-foreground/10 ring-1 ring-inset ring-primary/40 backdrop-blur"><ListPlus className="h-6 w-6" /></div>
          <div className="relative">
            <h1 className="flex flex-wrap items-center gap-3 text-xl font-black tracking-tight sm:text-2xl">
              Carregar Playlists nos Apps
              <span className="rounded-full border border-success/50 bg-success/20 px-2.5 py-0.5 text-xs font-bold text-primary-foreground">ONLINE</span>
            </h1>
            <p className="mt-1 text-sm text-primary-foreground/75">Cadastre o cliente com o app, MAC e Device Key dele e gerencie as listas M3U ou Xtream Codes.</p>
          </div>
        </div>
        <div className="mt-5 grid min-w-0 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <span className="min-w-0 text-xs font-bold uppercase tracking-wide text-muted-foreground">Selecione o aplicativo alvo ({ACTIVE_APPS.length} disponíveis):</span>
          <div className="relative w-full min-w-0 sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-9 rounded-xl bg-card pl-9" placeholder="Pesquisar aplicativo..." value={appQuery} onChange={(e) => setAppQuery(e.target.value)} />
          </div>
        </div>
        <div aria-label="Aplicativos disponíveis" className="mt-4 grid max-h-[20rem] grid-cols-1 auto-rows-[minmax(80px,auto)] gap-3 overflow-y-auto p-1 sm:grid-cols-2 md:max-h-none md:grid-cols-3 md:overflow-visible lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {apps.map((a) => {
            const active = a.id === appId;
            return (
              <Button key={a.id} variant="ghost" type="button" onClick={() => setAppId(a.id)} title={a.name} aria-label={a.name} aria-pressed={active}
                className={`relative grid h-auto min-h-20 w-full min-w-0 grid-cols-[48px_minmax(0,1fr)] items-center justify-start gap-3 whitespace-normal rounded-lg border p-3 text-left transition-colors hover:border-primary/40 ${active ? "border-highlight bg-highlight-soft shadow-sm ring-2 ring-highlight/25 hover:bg-highlight-soft" : "border-border bg-card hover:bg-accent/40"}`}>
                <AppLogo app={a} size={48} />
                <div className="min-w-0 space-y-1">
                  <div className="flex min-h-8 items-center pr-1 text-xs font-extrabold uppercase leading-4 tracking-normal [overflow-wrap:anywhere]">{a.name}</div>
                  <div className={`text-[11px] font-semibold leading-4 ${a.direct ? "text-success" : "text-muted-foreground"}`}>{a.direct ? "API Direta Ativa" : "Gerenciador Web"}</div>
                </div>
                {active && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-highlight" />}
              </Button>
            );
          })}
          {apps.length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Nenhum aplicativo encontrado.</p>}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Device form */}
        <section className="panel space-y-5 p-4 sm:p-5 md:p-7">
          <h2 className="flex items-center gap-2 text-xl font-extrabold"><KeyRound className="h-5 w-5 text-highlight" /> Identificação do Aparelho</h2>

          <div className="space-y-3 rounded-2xl border border-highlight/30 bg-highlight-soft p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-accent-foreground"><UserRound className="h-4 w-4 shrink-0" /> Carregar cliente salvo</span>
              <button onClick={() => setNewClientOpen(true)} className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold text-primary transition-colors hover:bg-primary/10"><UserPlus className="h-3.5 w-3.5" /> Novo cliente</button>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="rounded-xl bg-card pl-9" placeholder="Buscar cliente por nome ou WhatsApp..." value={clientQuery} onChange={(e) => setClientQuery(e.target.value)} />
            </div>
            <select aria-label="Cliente" value={selectedPerson} onChange={(e) => pickPerson(e.target.value)}
              className="h-10 w-full rounded-xl border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring">
              <option value="">-- Selecionar Cliente ({clientGroups.length}) --</option>
              {clientGroups.map((g) => <option key={g.key} value={g.key}>{g.name || "Sem nome"}{g.whatsapp ? ` · ${g.whatsapp}` : ""}{g.apps.length > 1 ? ` (${g.apps.length} apps)` : ""}</option>)}
            </select>
            {personApps.length > 0 && (
              <select aria-label="Aplicativo do cliente" value={selectedClient} onChange={(e) => e.target.value && loadClient(e.target.value)}
                className="h-10 w-full rounded-xl border bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring">
                <option value="">-- Escolher aplicativo ({personApps.length}) --</option>
                {personApps.map((c) => <option key={c.id} value={c.id}>{findApp(c.appId)?.name ?? c.appId} · {c.mac}{c.notes ? ` · ${c.notes}` : ""}</option>)}
              </select>
            )}
            <div className="flex items-center justify-between gap-3 border-t border-highlight/20 pt-3">
              <span className="flex shrink-0 items-center gap-2 text-sm text-accent-foreground"><Monitor className="h-4 w-4" /> Aplicativo Ativado:</span>
              <span className="flex min-w-0 items-center gap-2 rounded-xl border border-highlight/40 bg-card px-3 py-1.5 text-sm font-extrabold uppercase text-accent-foreground">
                <AppLogo app={app} size={24} /> <span className="truncate">{app.name}</span>
              </span>
            </div>
          </div>

          {isUploadOnlyApp(appId) && <UploadOnlyNotice />}

          <Field label={appId === "cap-player" ? "MAC / UUID do aparelho:" : "Endereço MAC da TV / Aparelho:"}>
            <DeviceIdentifierInput appId={appId} className="h-12 rounded-xl bg-field font-mono" value={mac} onChange={setMac} />
          </Field>
          {needsDeviceKey(appId) && <Field label="Device Key / Senha do app:" extra={
            <button type="button" onClick={() => setShowKey(!showKey)} className="flex items-center gap-1 text-xs font-semibold text-highlight">
              {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {showKey ? "Ocultar" : "Mostrar"}
            </button>}>
            <Input className="h-12 rounded-xl bg-field" type={showKey ? "text" : "password"} value={key} onChange={(e) => setKey(e.target.value)} />
          </Field>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome do cliente:"><Input className="h-11 rounded-xl" placeholder="Ex: João Silva" value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="WhatsApp:"><Input className="h-11 rounded-xl" placeholder="(21)99999-9999" inputMode="tel" value={formatPhone(whatsapp)} onChange={(e) => setWhatsapp(formatPhone(e.target.value))} /></Field>
          </div>
          <Field label="Observação (opcional):"><Input className="h-11 rounded-xl" maxLength={80} placeholder="Ex: TV da Sala, TV do Quarto" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={save} onCheckedChange={(v) => setSave(!!v)} /> Salvar este cliente para acesso rápido futuro</label>
          <Button onClick={connect} disabled={loading} className="bg-cta h-12 w-full rounded-xl text-base font-bold text-primary-foreground shadow-lg hover:opacity-95">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Conectar & Carregar Playlists
          </Button>
          <Button type="button" variant="outline" className="h-11 w-full rounded-xl font-bold" onClick={() => clearForm()}>Limpar formulário</Button>
        </section>

        {/* Connected panel */}
        <section className="panel p-4 sm:p-5 md:p-7">
          <AnimatePresence mode="wait">
            {session ? (
              <motion.div key={session.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <DevicePanel connectionRevision={connectionRevision} client={session} siblings={siblings} devices={otherDevices} onReplicate={replicate} remote={remoteOps} onChange={updateSession} openNewPlaylist={novaPlaylist === true && session.id === clientParam} onDisconnect={() => { setSession(null); setRemote(null); setSelectedClient(""); setSelectedPerson(""); }} />
              </motion.div>
            ) : (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex h-full flex-col items-center justify-center py-8 text-center">
                <AppLogo app={app} size={96} />
                <div className="mt-4 text-xs font-extrabold uppercase text-highlight">{app.name}</div>
                <h3 className="mt-1 text-xl font-black">Nenhum Aparelho Conectado</h3>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">Busque um cliente cadastrado ou preencha o MAC e a Device Key ao lado para carregar ou alterar as playlists.</p>
                <div className="mt-8 grid w-full max-w-xl gap-3 sm:grid-cols-3">
                  {[["1. Pegue na TV", "O cliente abre o app e vê o MAC e a senha na tela."], ["2. Digite & Conecte", "Preencha o formulário ou selecione o cliente salvo."], ["3. Envie a M3U", "Adicione a lista M3U ou os dados Xtream do cliente."]].map(([t, d]) => (
                    <div key={t} className="rounded-2xl border bg-card p-4 text-left transition-shadow hover:shadow-md">
                      <div className="mb-2 grid h-7 w-7 place-items-center rounded-full bg-highlight-soft text-xs font-black text-highlight">{t?.slice(0, 1)}</div>
                      <div className="text-sm font-extrabold">{t?.slice(3)}</div>
                      <div className="mt-1 text-xs text-muted-foreground">{d}</div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar histórico?</AlertDialogTitle>
            <AlertDialogDescription>Os acessos recentes somem desta lista, mas os clientes continuam cadastrados.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { setHiddenHistory((h) => [...new Set([...h, ...clients.map((c) => c.id)])]); toast.success("Histórico limpo"); }}>Limpar tudo</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Saved clients */}
      <section className="panel p-5 md:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold"><History className="h-5 w-5 text-highlight" /> Histórico de acesso rápido ({history.length}){history.length > 0 && <Button size="sm" variant="ghost" className="ml-auto rounded-lg text-destructive" onClick={() => setConfirmClear(true)}><Trash2 className="h-3.5 w-3.5" /> Limpar histórico</Button>}</h2>
        {history.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">Nenhum acesso recente. Os clientes que você abrir aparecem aqui.</p>
        ) : (
          <div className="grid max-h-[28rem] gap-3 overflow-y-auto p-1 md:grid-cols-2">
            {history.map((c) => {
              const a = findApp(c.appId) ?? DEFAULT_APP;
              return (
                <div key={c.id} className={`flex items-center gap-3 rounded-2xl border bg-card p-3 transition-shadow hover:shadow-md ${session?.id === c.id ? "border-highlight" : ""}`}>
                  <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => loadClient(c.id)}>
                    <AppLogo app={a} size={48} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-extrabold">{c.name}</span>
                        <span className="rounded-md bg-highlight-soft px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-accent-foreground">{a.name}</span>
                      </div>
                      <div className="font-mono text-xs text-muted-foreground">MAC: {c.mac.toLowerCase()}</div>
                      <div className="text-[11px] text-muted-foreground">{c.playlists.length} lista(s) · {relativeTime(c.lastAccess)}</div>
                    </div>
                  </button>
                  <button aria-label="Remover do histórico" title="Remover do histórico" onClick={() => { setHiddenHistory((h) => [...h, c.id]); toast.success("Removido do histórico. O cliente continua cadastrado."); }}
                    className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Dialog open={!!captcha} onOpenChange={(o) => !o && setCaptcha(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Verificação do portal {captcha ? findApp(captcha.client.appId)?.name : ""}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Digite os caracteres da imagem para entrar no portal oficial.</p>
          {captcha && (
            <div className="flex items-center gap-3">
              <img alt="Código de verificação" className="h-24 w-auto rounded-lg border bg-foreground"
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(captcha.svg)}`} />
              <Button variant="outline" size="icon" aria-label="Novo código" onClick={() => openSession(captcha.client)}><RefreshCw className="h-4 w-4" /></Button>
            </div>
          )}
          <Input autoFocus placeholder="Código da imagem" value={captchaText} onChange={(e) => setCaptchaText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submitCaptcha(); }} />
          <DialogFooter>
            <Button className="bg-cta text-primary-foreground" disabled={loading || !captchaText.trim()} onClick={submitCaptcha}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ClientDialog open={newClientOpen} onClose={() => setNewClientOpen(false)} defaultAppId={appId}
        onSave={(c) => { if (trialBlocked(c)) return; upsert(c); toast.success("Cliente cadastrado"); }} />
    </div>
  );
}

function Field({ label, extra, children }: { label: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase text-foreground/80">{label}</span>{extra}</div>
      {children}
    </div>
  );
}

function ClientDialog({ open, onClose, onSave, defaultAppId }: { open: boolean; onClose: () => void; onSave: (c: Client) => void; defaultAppId: string }) {
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [appId, setAppId] = useState(defaultAppId);
  const [mac, setMac] = useState("");
  const [key, setKey] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) { setWasOpen(true); setName(""); setWhatsapp(""); setAppId(defaultAppId); setMac(""); setKey(""); }
  if (!open && wasOpen) setWasOpen(false);
  function submit() {
    if (!name.trim()) { toast.error("Informe o nome do cliente"); return; }
    if (!isValidDeviceIdentifier(appId, mac)) { toast.error("MAC ou UUID inválido"); return; }
    onSave({ id: crypto.randomUUID(), name: name.trim(), whatsapp: whatsapp || undefined, appId, mac, key: needsDeviceKey(appId) ? key : "", lastAccess: Date.now(), playlists: [] });
    onClose();
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo cliente</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Input placeholder="Nome do cliente" value={name} onChange={(e) => setName(e.target.value)} />
          <Input placeholder="(21)99999-9999" inputMode="tel" value={formatPhone(whatsapp)} onChange={(e) => setWhatsapp(formatPhone(e.target.value))} />
          <select value={appId} onChange={(e) => setAppId(e.target.value)} className="h-9 w-full rounded-md border bg-card px-3 text-sm">
            {ACTIVE_APPS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <DeviceIdentifierInput appId={appId} value={mac} onChange={setMac} />
          {needsDeviceKey(appId) && <Input placeholder="Device Key / Senha" value={key} onChange={(e) => setKey(e.target.value)} />}
        </div>
        <DialogFooter><Button onClick={submit}>Cadastrar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface RemoteOps {
  expires: string | null;
  uploadOnly: boolean;
  refresh: () => Promise<void>;
  save: (p: Playlist, isEdit: boolean) => Promise<void>;
  remove: (p: Playlist, pin: string, quiet?: boolean) => Promise<boolean>;
}

function DevicePanel({ connectionRevision, client, siblings, devices, onReplicate, remote, onChange, onDisconnect, openNewPlaylist = false }: { connectionRevision: number; client: Client; siblings: Client[]; devices: Client[]; onReplicate: (p: Playlist, targets: Client[]) => Promise<void>; remote: RemoteOps | null; onChange: (c: Client) => void; onDisconnect: () => void; openNewPlaylist?: boolean }) {
  const playlistsRef = usePlaylistScroll(connectionRevision);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); } finally { setBusy(false); } };
  const app = findApp(client.appId) ?? DEFAULT_APP;
  const uploadOnly = isUploadOnlyApp(client.appId) || remote?.uploadOnly === true;
  const [editing, setEditing] = useState<Playlist | null>(null);
  const [adding, setAdding] = useState(false);
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (openNewPlaylist && openedFor.current !== client.id) {
      openedFor.current = client.id;
      setAdding(true);
    }
  }, [openNewPlaylist, client.id]);
  const [sharing, setSharing] = useState<Playlist | null>(null);
  const [toDelete, setToDelete] = useState<Playlist | null>(null);
  const [pinTry, setPinTry] = useState("");
  const [wipeStep, setWipeStep] = useState<0 | 1 | 2>(0);
  const [reveal, setReveal] = useState<Record<string, boolean>>({});

  /** Deletes every unprotected playlist of this device after two confirmations. PIN-protected lists are skipped. */
  async function wipeAll() {
    if (uploadOnly) return;
    const removable = client.playlists.filter((p) => !p.pin && !p.locked);
    const skipped = client.playlists.length - removable.length;
    let ok = 0; const fails: string[] = [];
    if (remote) {
      for (const p of removable) { if (await remote.remove(p, "", true)) ok++; else fails.push(p.name); }
    } else {
      onChange({ ...client, playlists: client.playlists.filter((p) => p.pin || p.locked) });
      ok = removable.length;
    }
    const parts = [`${ok} playlist(s) excluída(s)`];
    if (fails.length) parts.push(`${fails.length} com erro`);
    if (skipped) parts.push(`${skipped} protegida(s) por PIN mantida(s)`);
    if (fails.length) toast.warning("Exclusão concluída com falhas", { description: `${parts.join(" · ")}\n${fails.join("\n")}` });
    else toast.success(parts.join(" · "));
  }

  const savePlaylist = (p: Playlist, targets: Client[] = []) => {
    if (targets.length) void run(async () => { if (remote) await remote.save(p, false); else onChange({ ...client, playlists: [...client.playlists, p] }); await onReplicate(p, targets); });
    else if (remote) { void run(() => remote.save(p, client.playlists.some((x) => x.id === p.id))); return; }
    if (targets.length) return;
    const exists = client.playlists.some((x) => x.id === p.id);
    onChange({ ...client, playlists: exists ? client.playlists.map((x) => (x.id === p.id ? p : x)) : [...client.playlists, p] });
    toast.success(exists ? "Playlist atualizada" : "Playlist adicionada");
  };

  return (
    <div ref={playlistsRef} className="space-y-4 scroll-mt-[calc(var(--license-banner-height,0px)+5.25rem)] md:scroll-mt-[calc(var(--license-banner-height,0px)+3rem)]">
      <div className="flex flex-wrap items-center gap-3 border-b pb-4 sm:gap-4 [&>a]:flex-1 [&>button]:flex-1 sm:[&>a]:flex-none sm:[&>button]:flex-none">
        <AppLogo app={app} size={56} />
        <div className="min-w-0 flex-1 basis-[calc(100%-5rem)] sm:basis-auto">
          <div className="text-xs font-extrabold uppercase text-highlight">{app.name}</div>
          <div className="text-lg font-black">{client.name}</div>
          <div className="truncate font-mono text-sm text-muted-foreground">{client.mac}</div>
          {client.notes && <p className="mt-1.5 w-fit max-w-full whitespace-pre-wrap break-words rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-primary [overflow-wrap:anywhere]">{client.notes}</p>}
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {remote
              ? <span className="rounded-full bg-success/15 px-2 py-0.5 font-bold text-success">Conectado ao portal oficial</span>
              : <span className="rounded-full bg-muted px-2 py-0.5 font-bold text-muted-foreground">Listas salvas só no painel</span>}
            {remote && <span className="text-muted-foreground">Licença: {remote.expires ?? "não informada"}</span>}
          </div>
        </div>
        {!remote && externalPortal(client.appId) && (
          <Button asChild className="rounded-xl bg-cta text-primary-foreground">
            <a href={externalPortal(client.appId)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" /> Abrir Portal Oficial</a>
          </Button>
        )}
        {remote && !uploadOnly && <Button variant="outline" className="rounded-xl" disabled={busy} onClick={() => run(remote.refresh)}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Atualizar</Button>}
        <Button variant="outline" className="rounded-xl" onClick={onDisconnect}><LogOut className="h-4 w-4" /> Desconectar</Button>
      </div>
      {uploadOnly && <UploadOnlyNotice />}
      <div key={`arrive-${connectionRevision}`} className="playlist-arrive -mx-2 flex rounded-xl px-2 py-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="font-extrabold">{uploadOnly ? "Playlists salvas no UpLIST" : "Playlists do aparelho"} ({client.playlists.length})</h3>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button className="bg-cta h-11 rounded-xl sm:h-9 text-primary-foreground" disabled={busy} onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Nova playlist</Button>
          {!uploadOnly && client.playlists.length > 0 && (
            <Button variant="outline" className="h-11 rounded-xl danger-soft sm:h-9" disabled={busy} onClick={() => setWipeStep(1)}><Trash2 className="h-4 w-4" /> Excluir todas</Button>
          )}
        </div>
      </div>

      {client.playlists.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">{uploadOnly ? "Nenhuma playlist salva no UpLIST para este aplicativo." : "Nenhuma playlist neste aparelho."}</p>
      ) : (
        <div key={`rows-${connectionRevision}`} className="divide-y rounded-2xl border bg-card">
          {client.playlists.map((p, i) => (
            <div key={p.id} style={{ animationDelay: `${1100 + i * 150}ms` }} className="playlist-row-in grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-3 sm:flex">
              <div className="min-w-0 sm:flex-1">
                <div className="flex min-w-0 items-center gap-2 font-bold"><span className="truncate">{p.name}</span> {(p.pin || p.locked) && <Lock className="h-3.5 w-3.5 shrink-0 text-warning" />}</div>
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {reveal[p.id] ? p.url : (() => { try { return new URL(p.url).host; } catch { return "••••"; } })()}
                </div>
                {p.fromUplist && <div className="text-[11px] text-muted-foreground">Lista enviada pelo UpLIST: o link aparece porque foi guardado aqui. O portal oculta listas protegidas por segurança.</div>}
              </div>
              <StatusBadge s={p.pin || p.locked ? "protected" : p.status} />
              <div className={`col-span-2 grid ${uploadOnly ? "grid-cols-3" : "grid-cols-5"} gap-1.5 sm:flex sm:gap-1`}>
                <IconBtn label="Mostrar URL" onClick={() => setReveal((r) => ({ ...r, [p.id]: !r[p.id] }))}>{reveal[p.id] ? <EyeOff /> : <Eye />}</IconBtn>
                <IconBtn label="Copiar" onClick={() => { navigator.clipboard.writeText(p.url); toast.success("URL copiada"); }}><Copy /></IconBtn>
                <IconBtn label="Enviar para outros aparelhos" onClick={() => setSharing(p)}><Share2 /></IconBtn>
                {!uploadOnly && <IconBtn label="Editar" onClick={() => setEditing(p)}><Pencil /></IconBtn>}
                {!uploadOnly && <IconBtn label="Excluir" onClick={() => { setPinTry(""); setToDelete(p); }}><Trash2 /></IconBtn>}
              </div>
            </div>
          ))}
        </div>
      )}

      <PlaylistDialog open={adding || !!editing} initial={editing} onClose={() => { setAdding(false); setEditing(null); }} siblings={siblings} contact={client} onSave={savePlaylist} />

      <ReplicatePlaylistDialog playlist={sharing} devices={devices} onClose={() => setSharing(null)} onSend={(p, targets) => void run(() => onReplicate(p, targets))} />

      <Dialog open={wipeStep > 0} onOpenChange={(o) => !o && setWipeStep(0)}>
        <DialogContent>
          {wipeStep === 1 ? (
            <>
              <DialogHeader><DialogTitle>Excluir TODAS as playlists de "{client.name}"?</DialogTitle></DialogHeader>
              <p className="text-sm text-muted-foreground">
                Isso vai apagar as <strong>{client.playlists.length} playlist(s)</strong> deste aparelho{remote ? " e do portal oficial" : ""}.
                {client.playlists.some((p) => p.pin || p.locked) && " Listas protegidas por PIN serão mantidas."}
              </p>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setWipeStep(0)}>Cancelar</Button>
                <Button variant="destructive" onClick={() => setWipeStep(2)}>Continuar</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader><DialogTitle>Tem certeza absoluta?</DialogTitle></DialogHeader>
              <p className="text-sm text-muted-foreground">Esta é a última confirmação. Depois de excluídas, as playlists <strong>não poderão ser recuperadas</strong> por aqui.</p>
              <DialogFooter>
                <Button variant="secondary" onClick={() => setWipeStep(1)}>Voltar</Button>
                <Button variant="destructive" disabled={busy} onClick={() => { const step = wipeStep; setWipeStep(0); if (step === 2) void run(wipeAll); }}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Sim, excluir tudo
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Excluir "{toDelete?.name}"?</DialogTitle></DialogHeader>
          {(toDelete?.pin || toDelete?.locked) && <Input placeholder="PIN de 4 dígitos" maxLength={4} inputMode="numeric" value={pinTry} onChange={(e) => setPinTry(e.target.value.replace(/\D/g, ""))} />}
          <DialogFooter>
            <Button variant="secondary" onClick={() => setToDelete(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={busy} onClick={() => {
              if (remote && toDelete) { const p = toDelete; void run(async () => { if (await remote.remove(p, pinTry)) setToDelete(null); }); return; }
              if (toDelete?.pin && pinTry !== toDelete.pin) { toast.error("PIN incorreto"); return; }
              onChange({ ...client, playlists: client.playlists.filter((x) => x.id !== toDelete?.id) });
              setToDelete(null);
              toast.success("Playlist excluída");
            }}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


function UploadOnlyNotice() {
  return (
    <div role="note" className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
      <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
      <p className="min-w-0 break-words text-foreground">
        <strong className="text-warning">Somente envio de listas.</strong>{" "}
        Para excluir as playlists, abra o próprio aplicativo na TV. A exclusão não está disponível pelo UpLIST.
      </p>
    </div>
  );
}

function StatusBadge({ s }: { s: Playlist["status"] }) {
  const map = { active: ["Ativa", "bg-success/15 text-success"], protected: ["Protegida por PIN", "bg-warning/15 text-warning"], expired: ["Expirada", "bg-destructive/15 text-destructive"] } as const;
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${map[s][1]}`}>{map[s][0]}</span>;
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className="grid h-11 place-items-center rounded-xl bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-9 sm:w-9 sm:rounded-md sm:bg-transparent [&>svg]:h-4 [&>svg]:w-4">{children}</button>;
}

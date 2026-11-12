import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { z } from "zod";
import { isAllowedProxyHost, isBlockedHostname, normalizeHost } from "@/lib/iptv";

async function fetchJson(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal, headers: { "User-Agent": "IPTVSmartersPlayer" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

type Item = { id: string; name: string; category: string };
type Cat = { id: string; name: string; count: number };

function mapItems(list: unknown, cats: unknown, idKey: string): { items: Item[]; categories: Cat[] } {
  const catArr = Array.isArray(cats) ? (cats as Record<string, string>[]) : [];
  const names = new Map(catArr.map((c) => [String(c["category_id"]), c["category_name"]]));
  const arr = Array.isArray(list) ? (list as Record<string, unknown>[]) : [];
  const counts = new Map<string, number>();
  const items = arr.map((s) => {
    const cid = String(s["category_id"] ?? "");
    counts.set(cid, (counts.get(cid) ?? 0) + 1);
    return { id: String(s[idKey] ?? ""), name: String(s["name"] ?? ""), category: String(names.get(cid) ?? "Sem categoria") };
  });
  const categories = [...counts.entries()].map(([id, count]) => ({ id, name: String(names.get(id) ?? "Sem categoria"), count }));
  categories.sort((a, b) => b.count - a.count);
  return { items, categories };
}

export const testM3u = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ host: z.string().min(3).max(300), username: z.string().min(1).max(200), password: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAnyFeature(context.supabase, ["m3u"]);
    let url: URL;
    try {
      url = new URL(normalizeHost(data.host));
    } catch {
      return { ok: false as const, error: "Endereço do servidor inválido." };
    }
    if (isBlockedHostname(url.hostname)) return { ok: false as const, error: "Endereço bloqueado por segurança (rede interna)." };

    const base = `${url.protocol}//${url.host}/player_api.php?username=${encodeURIComponent(data.username)}&password=${encodeURIComponent(data.password)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    try {
      let auth: Record<string, any> | null;
      try {
        auth = await fetchJson(base, ctrl.signal);
      } catch (e) {
        return { ok: false as const, error: ctrl.signal.aborted ? "Tempo esgotado (30s). Servidor não respondeu." : `Servidor inacessível (${(e as Error).message}).` };
      }
      const ui = auth?.["user_info"];
      if (!ui || Number(ui.auth) === 0) return { ok: false as const, error: "Usuário ou senha inválidos." };
      if (String(ui.status).toLowerCase() === "expired") return { ok: false as const, error: "Conta expirada." };

      const act = (a: string) => fetchJson(`${base}&action=${a}`, ctrl.signal).catch(() => []);
      const [lc, ls, vc, vs, sc, ss] = await Promise.all([
        act("get_live_categories"), act("get_live_streams"),
        act("get_vod_categories"), act("get_vod_streams"),
        act("get_series_categories"), act("get_series"),
      ]);
      const si = auth?.["server_info"] ?? {};
      return {
        ok: true as const,
        account: {
          status: String(ui.status ?? "Unknown"),
          expDate: ui.exp_date ? Number(ui.exp_date) : null,
          activeCons: Number(ui.active_cons ?? 0),
          maxConnections: Number(ui.max_connections ?? 0),
          isTrial: String(ui.is_trial) === "1",
          formats: (ui.allowed_output_formats ?? []) as string[],
        },
        server: {
          host: url.hostname,
          port: String(si.port ?? url.port ?? "80"),
          httpsPort: si.https_port ? String(si.https_port) : null,
          protocol: String(si.server_protocol ?? url.protocol.replace(":", "")),
          timezone: String(si.timezone ?? "—"),
        },
        live: mapItems(ls, lc, "stream_id"),
        vod: mapItems(vs, vc, "stream_id"),
        series: mapItems(ss, sc, "series_id"),
      };
    } finally {
      clearTimeout(timer);
    }
  });

export const playlistProxy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      url: z.string().url(),
      method: z.enum(["GET", "POST", "DELETE"]).default("GET"),
      headers: z.record(z.string()).optional(),
      cookie: z.string().optional(),
      form: z.record(z.string()).optional(),
      json: z.unknown().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAnyFeature(context.supabase, ["playlists", "manual-apps", "clientes", "troca-dns"]);
    const target = new URL(data.url);
    if (!isAllowedProxyHost(target.hostname)) return { ok: false as const, status: 403, error: "Domínio não permitido pelo proxy." };
    const headers: Record<string, string> = { ...(data.headers ?? {}) };
    if (data.cookie) headers["cookie"] = data.cookie;
    let body: string | null = null;
    if (data.form) {
      body = new URLSearchParams(data.form).toString();
      headers["content-type"] = "application/x-www-form-urlencoded";
    } else if (data.json !== undefined) {
      body = JSON.stringify(data.json);
      headers["content-type"] = "application/json";
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const res = await fetch(target, { method: data.method, headers, body, signal: ctrl.signal, redirect: "follow" });
      const text = await res.text();
      return {
        ok: res.ok,
        status: res.status,
        setCookie: res.headers.getSetCookie?.() ?? [],
        body: text.slice(0, 500_000),
      };
    } catch (e) {
      return { ok: false as const, status: 0, error: ctrl.signal.aborted ? "Tempo esgotado." : (e as Error).message };
    } finally {
      clearTimeout(timer);
    }
  });

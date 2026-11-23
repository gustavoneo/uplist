import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";
import { z } from "zod";
import { readXtream, readXtreamContent } from "@/lib/xtream-test";
import { isAllowedProxyHost, isBlockedHostname, normalizeHost } from "@/lib/iptv";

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

    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      return { ok: false as const, error: "Endereço do servidor inválido." };
    }
    return readXtream(data, (input, init) => fetch(input, {
      ...init, headers: { "User-Agent": "IPTVSmartersPlayer" }, redirect: "manual",
    }), 0);
  });

/** Second step after a successful test: loads one full catalog section (channels, movies or series). */
export const loadM3uContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ host: z.string().min(3).max(300), username: z.string().min(1).max(200), password: z.string().min(1).max(200), kind: z.enum(["live", "vod", "series"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAnyFeature(context.supabase, ["m3u"]);
    let url: URL;
    try { url = new URL(normalizeHost(data.host)); } catch { return { ok: false as const, browserFallback: false, error: "Endereço do servidor inválido." }; }
    if (isBlockedHostname(url.hostname) || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      return { ok: false as const, browserFallback: false, error: "Endereço do servidor inválido." };
    }
    return readXtreamContent(data, data.kind, (input, init) => fetch(input, { ...init, headers: { "User-Agent": "IPTVSmartersPlayer" }, redirect: "manual" }));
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

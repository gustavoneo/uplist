import { isBlockedHostname, normalizeHost, type XtreamCreds } from "./iptv";
import { scanXtreamStream, summarize, type ScanResult } from "./xtream-scan";

export type XtreamKind = 'live' | 'vod' | 'series';
/** Full-content reads run only after a successful test; this cap keeps very large catalogs within browser memory. */
export const FULL_CONTENT_LIMIT = 150_000;
const KIND_ACTIONS: Record<XtreamKind, { cats: string; streams: string; key: string }> = {
  live: { cats: 'get_live_categories', streams: 'get_live_streams', key: 'stream_id' },
  vod: { cats: 'get_vod_categories', streams: 'get_vod_streams', key: 'stream_id' },
  series: { cats: 'get_series_categories', streams: 'get_series', key: 'series_id' },
};

class XtreamHttpError extends Error {
  constructor(public status: number) { super(`HTTP ${status}`); }
}

export function browserXtreamHost(host: string) {
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(host.trim()) && !/^https?:\/\//i.test(host.trim())) {
    throw new Error("Endereço do servidor inválido.");
  }
  const url = new URL(normalizeHost(host));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || isBlockedHostname(url.hostname)) {
    throw new Error("Endereço do servidor inválido ou bloqueado por segurança.");
  }
  // An explicit nonstandard port is preserved; never guess an HTTPS port.
  url.protocol = 'https:';
  return url.origin;
}

export function isXtreamTransportFailure(error: unknown) {
  if (error instanceof XtreamHttpError) return [502, 503, 504, 520, 521, 522, 523, 524].includes(error.status);
  return error instanceof TypeError || (typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError');
}

export async function readXtream(data: XtreamCreds, request: typeof fetch, itemLimit?: number) {
  const url = new URL(normalizeHost(data.host));
  const base = new URL('/player_api.php', url.origin);
  base.searchParams.set('username', data.username);
  base.searchParams.set('password', data.password);
  const ctrl = new AbortController();
  let timer = setTimeout(() => ctrl.abort(), 30_000);
  const response = async (action?: string) => {
    const target = new URL(base);
    if (action) target.searchParams.set('action', action);
    const res = await request(target.href, { signal: ctrl.signal });
    if (!res.ok) { await res.body?.cancel(); throw new XtreamHttpError(res.status); }
    return res;
  };
  try {
    let auth: Record<string, unknown> | null;
    try {
      auth = await (await response()).json();
    } catch (error) {
      return { ok: false as const, browserFallback: isXtreamTransportFailure(error), error: ctrl.signal.aborted ? 'Tempo esgotado (30s). Servidor não respondeu.' : error instanceof XtreamHttpError ? `Servidor inacessível (HTTP ${error.status}).` : 'O servidor da lista não respondeu com dados válidos.' };
    }
    const ui = auth?.['user_info'] as { auth?: unknown; status?: unknown } | undefined;
    if (!ui || Number(ui.auth) === 0) return { ok: false as const, browserFallback: false, error: 'Usuário ou senha inválidos.' };
    if (String(ui.status).toLowerCase() === 'expired') return { ok: false as const, browserFallback: false, error: 'Conta expirada.' };
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(), 60_000);
    const categories = async (action: string): Promise<unknown> => {
      try { return await (await response(action)).json(); } catch { return []; }
    };
    const scan = async (action: string, key: string) => {
      try { return await scanXtreamStream((await response(action)).body, key, itemLimit); } catch { return null; }
    };
    const lc = await categories('get_live_categories');
    const vc = await categories('get_vod_categories');
    const sc = await categories('get_series_categories');
    const ls = await scan('get_live_streams', 'stream_id');
    const vs = await scan('get_vod_streams', 'stream_id');
    const ss = await scan('get_series', 'series_id');
    const empty: ScanResult = { items: [], counts: new Map(), total: 0, names: new Map() };
    const si = auth?.['server_info'] ?? {};
    return {
      ok: true as const,
      account: { status: String(ui.status ?? 'Unknown'), expDate: ui.exp_date ? Number(ui.exp_date) : null, activeCons: Number(ui.active_cons ?? 0), maxConnections: Number(ui.max_connections ?? 0), isTrial: String(ui.is_trial) === '1', formats: (ui.allowed_output_formats ?? []) as string[] },
      server: { host: url.hostname, port: String(si.port ?? (url.port || (url.protocol === 'https:' ? '443' : '80'))), httpsPort: si.https_port ? String(si.https_port) : null, protocol: String(si.server_protocol ?? url.protocol.replace(':', '')), timezone: String(si.timezone ?? '—') },
      partial: [ls, vs, ss].some(x => x === null),
      live: summarize(ls ?? empty, lc), vod: summarize(vs ?? empty, vc), series: summarize(ss ?? empty, sc),
    };
  } finally { clearTimeout(timer); }
}

/** Reads one complete catalog section after the line was already tested successfully. */
export async function readXtreamContent(data: XtreamCreds, kind: XtreamKind, request: typeof fetch) {
  const url = new URL(normalizeHost(data.host));
  const base = new URL('/player_api.php', url.origin);
  base.searchParams.set('username', data.username);
  base.searchParams.set('password', data.password);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120_000);
  const get = async (action: string) => {
    const target = new URL(base);
    target.searchParams.set('action', action);
    const res = await request(target.href, { signal: ctrl.signal });
    if (!res.ok) { await res.body?.cancel(); throw new XtreamHttpError(res.status); }
    return res;
  };
  const a = KIND_ACTIONS[kind];
  try {
    let cats: unknown = [];
    try { cats = await (await get(a.cats)).json(); } catch { cats = []; }
    const scan = await scanXtreamStream((await get(a.streams)).body, a.key, FULL_CONTENT_LIMIT);
    return { ok: true as const, data: summarize(scan, cats) };
  } catch (error) {
    return { ok: false as const, browserFallback: isXtreamTransportFailure(error), error: ctrl.signal.aborted ? 'Tempo esgotado ao carregar o conteúdo.' : 'Não foi possível carregar o conteúdo completo.' };
  } finally { clearTimeout(timer); }
}

const browserFetch: typeof fetch = (input, init) => fetch(input, { ...init, mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });

/** Called only after the authenticated server content read admits this operation and reports a transport failure. */
export async function loadM3uContentInBrowser(data: XtreamCreds, kind: XtreamKind) {
  try { return await readXtreamContent({ ...data, host: browserXtreamHost(data.host) }, kind, browserFetch); }
  catch { return { ok: false as const, browserFallback: false, error: 'Não foi possível carregar o conteúdo pela conexão direta.' }; }
}

/** Called only after the authenticated server test admits this operation. */
export async function testM3uInBrowser(data: XtreamCreds) {
  try {
    const result = await readXtream({ ...data, host: browserXtreamHost(data.host) }, browserFetch, 0);
    if (!result.ok && result.browserFallback) return { ...result, error: 'O servidor da lista também não respondeu pela conexão direta HTTPS.' };
    return result;
  } catch {
    return { ok: false as const, browserFallback: false, error: 'Não foi possível consultar a lista diretamente por HTTPS; o servidor precisa permitir essa conexão e o acesso pelo navegador (CORS).' };
  }
}
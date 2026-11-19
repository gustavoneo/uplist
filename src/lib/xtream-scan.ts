// Lê catálogos Xtream enormes (dezenas de MB) sem JSON.parse completo, para não estourar a memória do servidor.
export type ScanItem = { id: string; name: string; category: string };
export type ScanResult = { items: ScanItem[]; counts: Map<string, number>; total: number; names: Map<string, string> };

export const SCAN_ITEM_LIMIT = 3000;
const FALLBACK_PARSE_BYTES = 4_000_000;
const BOUNDARY = '{"num":';

function unescape(s: string) {
  try { return JSON.parse(`"${s}"`) as string; } catch { return s; }
}

export function createXtreamScanner(idKey: string, limit = SCAN_ITEM_LIMIT) {
  const res: ScanResult = { items: [], counts: new Map(), total: 0, names: new Map() };
  const nameRe = /"name":"((?:[^"\\]|\\.)*)"/;
  const idRe = new RegExp(`"${idKey}":"?(\\d+)`);
  const catRe = /"category_id":"?([^",}]*)/;
  let buf = "";
  let raw = "";
  let rawOk = true;
  let found = false;
  const take = (seg: string) => {
    const cid = catRe.exec(seg)?.[1] ?? "";
    res.total++;
    res.counts.set(cid, (res.counts.get(cid) ?? 0) + 1);
    if (res.items.length < limit) res.items.push({ id: idRe.exec(seg)?.[1] ?? "", name: unescape(nameRe.exec(seg)?.[1] ?? ""), category: cid });
  };
  return {
    push(chunk: string) {
      if (rawOk) { raw += chunk; if (raw.length > FALLBACK_PARSE_BYTES) { rawOk = false; raw = ""; } }
      buf += chunk;
      let i = buf.indexOf(BOUNDARY);
      while (i !== -1) {
        const next = buf.indexOf(BOUNDARY, i + BOUNDARY.length);
        if (next === -1) break;
        found = true;
        take(buf.slice(i, next));
        buf = buf.slice(next);
        i = 0;
      }
      if (buf.indexOf(BOUNDARY) === -1 && buf.length > 1_000_000) buf = buf.slice(-100);
    },
    finish(): ScanResult {
      if (buf.startsWith(BOUNDARY)) { found = true; take(buf); }
      if (!found && rawOk && raw) {
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) for (const s of arr) {
            const cid = String(s?.category_id ?? "");
            res.total++;
            res.counts.set(cid, (res.counts.get(cid) ?? 0) + 1);
            if (res.items.length < limit) res.items.push({ id: String(s?.[idKey] ?? ""), name: String(s?.name ?? ""), category: cid });
          }
        } catch { /* resposta não é lista */ }
      }
      return res;
    },
  };
}

export async function scanXtreamStream(body: ReadableStream<Uint8Array> | null, idKey: string, limit = SCAN_ITEM_LIMIT) {
  const sc = createXtreamScanner(idKey, limit);
  if (!body) return sc.finish();
  const reader = body.getReader();
  const dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    sc.push(dec.decode(value, { stream: true }));
  }
  sc.push(dec.decode());
  return sc.finish();
}

export function summarize(scan: ScanResult, cats: unknown) {
  const catArr = Array.isArray(cats) ? (cats as Record<string, unknown>[]) : [];
  const names = new Map(catArr.map((c) => [String(c["category_id"]), String(c["category_name"] ?? "")]));
  const label = (id: string) => names.get(id) || "Sem categoria";
  const items = scan.items.map((i) => ({ ...i, category: label(i.category) }));
  const categories = [...scan.counts.entries()].map(([id, count]) => ({ id, name: label(id), count })).sort((a, b) => b.count - a.count);
  return { items, categories, total: scan.total };
}

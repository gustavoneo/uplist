export type DirectoryFilter = {
  search: string;
  status: string;
  plan: string;
  master: string;
  period: string;
  sort: string;
  page: number;
};
export const INITIAL_FILTER: DirectoryFilter = {
  search: "",
  status: "all",
  plan: "all",
  master: "all",
  period: "all",
  sort: "original",
  page: 1,
};
export type DirectoryEntry = {
  text: string;
  status?: string;
  plan?: string;
  master?: string;
  date?: string | null;
  value?: number;
  due?: boolean;
};
export const normalizeSearch = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
export function expiresSoon(status: string, expiry: string | null, now = Date.now()) {
  const date = expiry ? Date.parse(expiry) : NaN;
  return (status === "active" || status === "trial") && date > now && date <= now + 7 * 86400000;
}
export function directoryRows<T>(
  rows: T[],
  filter: DirectoryFilter,
  describe: (row: T) => DirectoryEntry,
  now = Date.now(),
) {
  const needle = normalizeSearch(filter.search);
  const result = rows
    .map((row) => ({ row, entry: describe(row) }))
    .filter(({ entry }) => {
      if (needle && !normalizeSearch(entry.text).includes(needle)) return false;
      if (
        filter.status !== "all" &&
        (filter.status === "due" ? !entry.due : entry.status !== filter.status)
      )
        return false;
      if (filter.plan !== "all" && entry.plan !== filter.plan) return false;
      if (filter.master !== "all" && entry.master !== filter.master) return false;
      if (filter.period !== "all") {
        const date = entry.date ? Date.parse(entry.date) : NaN;
        if (!Number.isFinite(date) || date < now - Number(filter.period) * 86400000 || date > now)
          return false;
      }
      return true;
    });
  if (filter.sort !== "original")
    result.sort((a, b) => {
      if (filter.sort === "name") return a.entry.text.localeCompare(b.entry.text, "pt-BR");
      if (filter.sort === "value") return (b.entry.value ?? 0) - (a.entry.value ?? 0);
      const da = a.entry.date ? Date.parse(a.entry.date) : NaN;
      const db = b.entry.date ? Date.parse(b.entry.date) : NaN;
      if (!Number.isFinite(da)) return Number.isFinite(db) ? 1 : 0;
      if (!Number.isFinite(db)) return -1;
      return filter.sort === "oldest" ? da - db : db - da;
    });
  const total = result.length;
  const pages = Math.max(1, Math.ceil(total / 15));
  const page = Math.max(1, Math.min(filter.page, pages));
  return {
    rows: result.slice((page - 1) * 15, page * 15).map(({ row }) => row),
    total,
    pages,
    page,
  };
}

import { useState } from "react";
import { ChevronLeft, ChevronRight, ListFilter, RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  directoryRows,
  INITIAL_FILTER,
  type DirectoryEntry,
  type DirectoryFilter,
} from "@/lib/dashboard-directory";

export function useDashboardDirectory() {
  const [filter, setFilter] = useState<DirectoryFilter>({ ...INITIAL_FILTER });
  const change = (key: keyof DirectoryFilter, value: string | number) =>
    setFilter((prev) => ({ ...prev, page: 1, [key]: value }));
  return {
    filter,
    change,
    reset: () => setFilter({ ...INITIAL_FILTER }),
    apply: <T,>(rows: T[], describe: (row: T) => DirectoryEntry) =>
      directoryRows(rows, filter, describe),
  };
}
type Option = { value: string; label: string };
export function DirectoryToolbar({
  directory,
  label,
  total,
  statuses,
  plans,
  masters,
  period = false,
  dates = true,
  numeric = false,
}: {
  directory: ReturnType<typeof useDashboardDirectory>;
  label: string;
  total: number;
  statuses?: Option[];
  plans?: Option[];
  masters?: Option[];
  period?: boolean;
  dates?: boolean;
  numeric?: boolean;
}) {
  const picker = (key: keyof DirectoryFilter, title: string, options: Option[]) => (
    <div className="min-w-0 space-y-1.5"><span className="directory-field-label text-xs font-semibold text-muted-foreground">{title}</span><Select
      value={String(directory.filter[key])}
      onValueChange={(value) => directory.change(key, value)}
    >
      <SelectTrigger aria-label={`${title} · ${label}`} className="min-w-0 w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select></div>
  );
  const activeFilters = [
    ...(directory.filter.search ? [{ key: "search" as const, label: `Busca: ${directory.filter.search}`, reset: "" }] : []),
    ...(["status", "plan", "master", "period", "sort"] as const).flatMap((key) => {
      const value = String(directory.filter[key]);
      if (value === "all" || value === "original") return [];
      const options = key === "status" ? statuses : key === "plan" ? plans : key === "master" ? masters : undefined;
      const text = options?.find((o) => o.value === value)?.label ?? (key === "period" ? `Últimos ${value} dias` : "Ordenação personalizada");
      return [{ key, label: text, reset: key === "sort" ? "original" : "all" }];
    }),
  ];
  return (
    <div className="directory-toolbar space-y-3 border-y py-4">
      <div className="directory-filter-heading flex items-center gap-2 text-sm font-bold"><ListFilter className="h-4 w-4 text-primary" />Filtros<span className="ml-auto text-xs font-normal text-muted-foreground">{activeFilters.length ? `${activeFilters.length} selecionado${activeFilters.length === 1 ? "" : "s"}` : "Todos os registros"}</span></div>
      {statuses && <div className="directory-quick-filters flex flex-wrap gap-2" role="group" aria-label={`Status rápidos · ${label}`}>
        {[{ value: "all", label: "Todos" }, ...statuses].map((option) => <Button key={option.value} variant={directory.filter.status === option.value ? "secondary" : "ghost"} size="sm" aria-pressed={directory.filter.status === option.value} onClick={() => directory.change("status", option.value)}>{option.label}</Button>)}
      </div>}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 space-y-1.5 sm:col-span-2"><label htmlFor={`directory-search-${label}`} className="directory-field-label text-xs font-semibold text-muted-foreground">Buscar {label}</label><div className="relative">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            id={`directory-search-${label}`}
            aria-label={`Buscar ${label}`}
            placeholder="Buscar nome, e-mail ou informação"
            className="pl-9"
            value={directory.filter.search}
            onChange={(e) => directory.change("search", e.target.value)}
          />
        </div></div>
        {statuses &&
          picker("status", "Status", [{ value: "all", label: "Todos os status" }, ...statuses])}
        {plans && picker("plan", "Plano", [{ value: "all", label: "Todos os planos" }, ...plans])}
        {masters &&
          picker("master", "Master", [{ value: "all", label: "Todos os Masters" }, ...masters])}
        {period &&
          picker("period", "Período", [
            { value: "all", label: "Todo o período disponível" },
            { value: "7", label: "Últimos 7 dias" },
            { value: "30", label: "Últimos 30 dias" },
            { value: "90", label: "Últimos 90 dias" },
          ])}
        {picker("sort", "Ordenação", [
          { value: "original", label: "Ordem padrão" },
          { value: "name", label: "Nome · A a Z" },
          ...(dates
            ? [
                { value: "newest", label: "Mais recentes" },
                { value: "oldest", label: "Mais antigos" },
              ]
            : []),
          ...(numeric ? [{ value: "value", label: "Maior quantidade" }] : []),
        ])}
      </div>
      {activeFilters.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Filtros selecionados">{activeFilters.map((item) => <Button key={item.key} size="sm" variant="secondary" className="h-auto min-h-7 max-w-full whitespace-normal break-all text-xs" aria-label={`Remover filtro ${item.label}`} onClick={() => directory.change(item.key, item.reset)}>{item.label}<X className="h-3 w-3 shrink-0" /></Button>)}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>
          <strong className="text-foreground">{total}</strong> resultado{total === 1 ? "" : "s"}
        </span>
        <Button size="sm" variant="ghost" onClick={directory.reset}>
          <RotateCcw className="h-3.5 w-3.5" />
          Limpar filtros
        </Button>
      </div>
    </div>
  );
}
export function DirectoryPagination({
  result,
  directory,
}: {
  result: { page: number; pages: number; total: number };
  directory: ReturnType<typeof useDashboardDirectory>;
}) {
  if (!result.total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm text-muted-foreground">
      <span>
        Página {result.page} de {result.pages} · {result.total} registros
      </span>
      <div className="flex gap-2">
        <Button
          size="icon"
          variant="outline"
          aria-label="Página anterior"
          title="Página anterior"
          disabled={result.page <= 1}
          onClick={() => directory.change("page", result.page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          aria-label="Próxima página"
          title="Próxima página"
          disabled={result.page >= result.pages}
          onClick={() => directory.change("page", result.page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
export const ACCOUNT_FILTERS = [
  { value: "active", label: "Ativos" },
  { value: "trial", label: "Em teste" },
  { value: "pending", label: "Aguardando ativação" },
  { value: "expired", label: "Vencidos" },
  { value: "suspended", label: "Suspensos" },
  { value: "due", label: "Vencem em até 7 dias" },
];
export const ORDER_FILTERS = [
  { value: "pending", label: "Pendentes" },
  { value: "paid", label: "Pagos" },
  { value: "cancelled", label: "Cancelados" },
];

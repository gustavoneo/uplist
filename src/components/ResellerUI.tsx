import { Pencil } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { OPERATION_LABEL, STATUS_LABEL } from "@/lib/reseller";

export const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString("pt-BR") : "—";
export const fmtDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("pt-BR") : "—";

export function Stat({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: ReactNode;
  icon: ComponentType<{ className?: string }>;
  hint?: string;
}) {
  return (
    <div className="dashboard-stat min-w-0 rounded-lg border bg-card p-3 sm:p-5">
      <Icon className="h-5 w-5 text-primary" />
      <p className="mt-3 break-words text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm text-muted-foreground">{label}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "active" || status === "accepted"
      ? "default"
      : status === "suspended" || status === "expired" || status === "rejected"
        ? "destructive"
        : status === "cancelled"
          ? "outline"
          : "secondary";
  return <Badge variant={variant}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function Statement({
  rows,
  showMaster = false,
  onEdit,
}: {
  rows: {
    id: string;
    amount: number;
    balance_after: number;
    operation: string;
    description: string | null;
    created_at: string;
    masterEmail?: string | null;
  }[];
  showMaster?: boolean;
  onEdit?: (row: { id: string; description: string | null }) => void;
}) {
  if (!rows.length)
    return <p className="py-6 text-muted-foreground">Nenhuma movimentação registrada.</p>;
  return (
    <div className="resale-table-wrap">
      <table className="w-full text-left text-sm">
        <thead className="border-b">
          <tr>
            <th className="py-3 pr-4">Data</th>
            {showMaster && <th className="py-3 pr-4">Master</th>}
            <th className="py-3 pr-4">Operação</th>
            <th className="py-3 pr-4">Descrição</th>
            <th className="py-3 pr-4 text-right">Créditos</th>
            <th className="py-3 text-right">Saldo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id} className="border-b">
              <td data-label="Data" className="whitespace-nowrap py-3 pr-4">
                {fmtDateTime(t.created_at)}
              </td>
              {showMaster && (
                <td data-label="Master" className="max-w-56 break-words py-3 pr-4">
                  {t.masterEmail ?? "—"}
                </td>
              )}
              <td data-label="Operação" className="py-3 pr-4">
                {OPERATION_LABEL[t.operation] ?? t.operation}
              </td>
              <td data-label="Descrição" className="py-3 pr-4 text-muted-foreground">
                {t.description ?? "—"}
                {onEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Editar descrição"
                    aria-label="Editar descrição"
                    onClick={() => onEdit(t)}
                    className="ml-1 h-7 w-7 align-middle text-primary"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </td>
              <td
                data-label="Créditos"
                className={`py-3 pr-4 text-right font-semibold tabular-nums ${t.amount < 0 ? "text-destructive" : "text-primary"}`}
              >
                {t.amount > 0 ? `+${t.amount}` : t.amount}
              </td>
              <td data-label="Saldo" className="py-3 text-right tabular-nums">
                {t.balance_after}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-6 text-muted-foreground">{children}</p>
);

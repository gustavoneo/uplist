import { useState } from "react";
import { Activity, Users, Eye, ShieldCheck, RotateCcw } from "lucide-react";
import { ADMIN_AREAS, areaAvailable, type usageReportSchema } from "@/lib/admin";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Usage = z.infer<typeof usageReportSchema>;
type Setting = { area: string; enabled: boolean };
type Account = {
  id: string;
  email: string | null;
  createdAt: string;
  phoneVerified: boolean;
  customers?: number;
  devices?: number;
  playlists?: number;
  last_used_at?: string | null;
  visits?: number;
};
export function MasterOverview({ usage, accounts, compact = false }: { usage: Usage; accounts: Account[]; compact?: boolean }) {
  const max = Math.max(1, ...usage.ranking.map((row) => row.visits));
  return (
    <div className="space-y-8 pt-5">
      {!compact && <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Usuários ativos hoje", value: usage.activeToday, icon: Activity },
          { label: "Ativos nos últimos 30 dias", value: usage.active30Days, icon: Users },
          { label: "Acessos às funções · 30 dias", value: usage.visits30Days, icon: Eye },
        ].map((item) => (
          <div key={item.label} className="border-l-2 border-primary pl-4">
            <item.icon className="mb-3 h-5 w-5 text-primary" />
            <p className="text-3xl font-bold tabular-nums">{item.value}</p>
            <p className="mt-1 text-sm text-muted-foreground">{item.label}</p>
          </div>
        ))}
      </div>}
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 text-lg font-bold">Funções mais acessadas</h2>
          <p className="mb-4 text-xs text-muted-foreground">
            Últimos 30 dias · acessos registrados a partir desta atualização
          </p>
          {usage.ranking.length ? (
            usage.ranking.map((row) => (
              <div className="mb-5" key={row.area}>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span className="font-medium">
                    {ADMIN_AREAS.find((area) => area.id === row.area)?.label ?? row.area}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {row.visits} acessos · {row.users} usuários
                  </span>
                </div>
                <progress className="h-2 w-full accent-primary" value={row.visits} max={max} />
              </div>
            ))
          ) : (
            <p className="border-y py-8 text-sm text-muted-foreground">
              Nenhum acesso registrado ainda.
            </p>
          )}
        </section>
        <section>
          <h2 className="mb-4 text-lg font-bold">Atividade recente</h2>
          {accounts
            .filter((a) => a.last_used_at)
            .sort((a, b) => (b.last_used_at ?? "").localeCompare(a.last_used_at ?? ""))
            .slice(0, 8)
            .map((a) => (
              <div key={a.id} className="flex flex-wrap justify-between gap-2 border-b py-3">
                <span className="break-all text-sm font-medium">{a.email}</span>
                <span className="text-xs text-muted-foreground">
                  {a.last_used_at ? new Date(a.last_used_at).toLocaleString("pt-BR") : "—"}
                </span>
              </div>
            ))}
          {!accounts.some((a) => a.last_used_at) && (
            <p className="border-y py-8 text-sm text-muted-foreground">
              Aguardando atividade dos usuários.
            </p>
          )}
          <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            {accounts.filter((a) => a.phoneVerified).length} contas com WhatsApp confirmado
          </div>
        </section>
      </div>
      {!compact && usage.daily.length > 0 && (
        <section>
          <h2 className="mb-4 text-lg font-bold">Acessos por dia</h2>
          <div className="grid grid-cols-2 gap-3 pb-2 sm:grid-cols-4 lg:grid-cols-7">
            {usage.daily.map((day) => (
              <div className="min-w-0 border-b-2 border-primary pb-3" key={day.day}>
                <p className="text-xl font-bold">{day.visits}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(`${day.day}T12:00:00`).toLocaleDateString("pt-BR")}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function MasterAccountControls({
  accounts,
  settings,
  permissions,
  masterId,
  busy,
  onSave,
}: {
  accounts: Account[];
  settings: Setting[];
  permissions: (Setting & { user_id: string })[];
  masterId: string;
  busy: boolean;
  onSave: (userId: string, area: string, enabled: boolean | null) => Promise<unknown>;
}) {
  const [selected, setSelected] = useState("");
  const account = accounts.find((row) => row.id === selected);
  const own = permissions.filter((row) => row.user_id === selected);
  return (
    <section className="border-y py-5">
      <h2 className="mb-4 text-lg font-bold">Controle individual</h2>
      <Select value={selected} onValueChange={setSelected}>
        <SelectTrigger className="w-full max-w-lg" aria-label="Selecionar usuário">
          <SelectValue placeholder="Selecionar conta" />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((row) => (
            <SelectItem key={row.id} value={row.id}>
              {row.email ?? row.id}
              {row.id === masterId ? " · Owner" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {account && (
        <div className="mt-5">
          <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span>{account.customers ?? 0} clientes</span>
            <span>{account.devices ?? 0} TVs</span>
            <span>{account.playlists ?? 0} playlists</span>
            <span>{account.visits ?? 0} acessos em 30 dias</span>
            <span>
              Último acesso:{" "}
              {account.last_used_at
                ? new Date(account.last_used_at).toLocaleString("pt-BR")
                : "Ainda não registrado"}
            </span>
          </div>
          {selected === masterId ? (
            <p className="text-sm text-muted-foreground">
              Owner · acesso administrativo protegido.
            </p>
          ) : (
            ADMIN_AREAS.map((area) => {
              const override = own.find((row) => row.area === area.id);
              const enabled =
                area.id === "painel-x3"
                  ? (override?.enabled ??
                    settings.find((row) => row.area === area.id)?.enabled ??
                    false)
                  : areaAvailable(area.path, settings, false, own);
              return (
                <div
                  key={area.id}
                  className="flex items-center justify-between gap-3 border-b py-3"
                >
                  <div>
                    <label htmlFor={`user-${area.id}`} className="text-sm font-medium">
                      {area.label}
                    </label>
                    <p className="text-xs text-muted-foreground">
                      {override ? "Permissão individual" : "Padrão geral"} ·{" "}
                      {enabled ? "Liberada" : "Bloqueada"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Restaurar padrão de ${area.label}`}
                      title="Restaurar padrão geral"
                      disabled={busy || !override}
                      onClick={() => onSave(selected, area.id, null)}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                    <Switch
                      id={`user-${area.id}`}
                      checked={enabled}
                      disabled={busy}
                      onCheckedChange={(value) => onSave(selected, area.id, value)}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}

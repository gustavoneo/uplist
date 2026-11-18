import { useMemo } from "react";

export function DashboardActivity({
  entries,
  title,
}: {
  entries: { date: string; value?: number }[];
  title: string;
}) {
  const days = useMemo(() => {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    return Array.from({ length: 14 }, (_, index) => {
      const start = new Date(end);
      start.setDate(start.getDate() - 13 + index);
      const next = new Date(start);
      next.setDate(next.getDate() + 1);
      const value = entries.reduce((sum, entry) => {
        const date = Date.parse(entry.date);
        return date >= start.getTime() && date < next.getTime() ? sum + (entry.value ?? 1) : sum;
      }, 0);
      return {
        label: start.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
        value,
      };
    });
  }, [entries]);
  const max = Math.max(1, ...days.map((day) => day.value));
  return (
    <section className="dashboard-activity">
      <div className="dashboard-section-heading">
        <div>
          <p className="dashboard-kicker">Últimos 14 dias</p>
          <h2>{title}</h2>
        </div>
        <strong>{days.reduce((sum, day) => sum + day.value, 0).toLocaleString("pt-BR")}</strong>
      </div>
      <div
        className="dashboard-bars"
        role="img"
        aria-label={days.map((day) => `${day.label}: ${day.value}`).join("; ")}
      >
        {days.map((day, index) => (
          <div className="dashboard-bar-column" key={day.label}>
            <div className="dashboard-bar-track">
              <div
                className="dashboard-bar"
                style={{ height: `${Math.max(2, (day.value / max) * 100)}%` }}
                title={`${day.label} · ${day.value}`}
              />
            </div>
            <span>{index % 3 === 0 || index === 13 ? day.label : ""}</span>
          </div>
        ))}
      </div>
      {!days.some((day) => day.value) && (
        <p className="mt-3 text-xs text-muted-foreground">Nenhum registro neste período.</p>
      )}
    </section>
  );
}

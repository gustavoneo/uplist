/** Browser-safe ntfy helpers; the topic itself stays server-side. */
export const NTFY_HOST = "https://ntfy.sh";
export const NTFY_NOTIFIED_KEY = "uplist.ntfy-new-client";
export const NEW_ACCOUNT_WINDOW_MS = 864e5;

export function isNtfyTopic(topic: string | undefined | null): topic is string {
  return !!topic && /^[A-Za-z0-9_-]{6,64}$/.test(topic);
}

export function isNewAccount(createdAt: string | null | undefined, now = Date.now()) {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t >= 0 && now - t <= NEW_ACCOUNT_WINDOW_MS;
}

export function newClientMessage(c: { name?: string | null | undefined; email?: string | null | undefined; phone?: string | null | undefined; origin: string }) {
  return [`Nome: ${c.name || "—"}`, `E-mail: ${c.email || "—"}`, `Telefone: ${c.phone || "—"}`, `Origem: ${c.origin}`].join("\n");
}

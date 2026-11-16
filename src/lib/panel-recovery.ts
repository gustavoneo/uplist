import { SigmaSessionExpiredError, type SigmaSession, type SigmaDirectory } from "./sigma-browser";
import { panelCanConnect, panelCanTrySigma, type PanelServer } from "./panels";

export const PANEL_SYNC_INTERVAL_MS = 30 * 60 * 1000;

export type PanelHealth = {
  status: "checking" | "active" | "expired" | "unavailable";
  total?: number;
  username?: string;
  balance?: string;
  checkedAt?: string;
  message?: string;
};
export type RecoveryReads = {
  prepare: (id: string) => Promise<{ origin: string }>;
  account: (origin: string, token: string) => Promise<{ username: string; balance: string }>;
  sigma: (origin: string, token: string) => Promise<SigmaDirectory>;
  progestor: (id: string) => Promise<{ total: number; balance?: string; username?: string }>;
};

/** Reuse existing sessions through reads only; no credentials, logins or paid actions. */
export async function recoverPanelConnection(server: PanelServer, session: SigmaSession | undefined, reads: RecoveryReads): Promise<PanelHealth> {
  try {
    if (session && panelCanTrySigma(server)) {
      const { origin } = await reads.prepare(server.id);
      const account = await reads.account(origin, session.token);
      const directory = await reads.sigma(origin, session.token);
      return { status: "active", total: directory.total, ...account, checkedAt: new Date().toISOString() };
    }
    if (server.connected_at && panelCanConnect(server)) {
      const account = await reads.progestor(server.id);
      return { status: "active", ...account, checkedAt: new Date().toISOString() };
    }
    return { status: "unavailable" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível consultar o painel.";
    const expired = error instanceof SigmaSessionExpiredError || ((server.engine === "progestor" || server.engine === "warez" || server.engine === "koffice") && /Sessão não aceita ou expirada|Conecte sua conta (?:neste servidor|novamente)|recusou o acesso ou a sessão \(HTTP (?:401|419)\)/i.test(message));
    return { status: expired ? "expired" : "unavailable", message };
  }
}
import type { X3Customer, X3Server } from "./x3";

const normalizedName = (value: string) => value.normalize("NFKC").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim().toLocaleLowerCase("pt-BR");

/** Only use the panel's customer server ID or a unique exact returned name. */
export function currentPanelServer(customers: Pick<X3Customer, "serverId" | "server">[], servers: Pick<X3Server, "id" | "name">[]): string {
  const customer = customers.length === 1 ? customers[0] : undefined;
  if (!customer) return "";
  if (customer.serverId) return servers.some((server) => server.id === customer.serverId) ? customer.serverId : "";
  const name = normalizedName(customer.server);
  if (!name) return "";
  const matches = servers.filter((server) => normalizedName(server.name) === name);
  return matches.length === 1 ? matches[0]?.id ?? "" : "";
}
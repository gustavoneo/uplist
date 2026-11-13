import type { X3Server, X3Customer } from "./x3";

const modes = (server: X3Server) => new Set(server.packages.map((plan) => {
  const name = plan.name.toLowerCase();
  if (/h[ií]brid/.test(name)) return "hybrid";
  if (/p2p/.test(name)) return "p2p";
  if (/iptv/.test(name)) return "iptv";
  return "";
}).filter(Boolean));
export function canChangeServer(servers: X3Server[]) {
  return new Set(servers.map((server) => server.id)).size > 1 || servers.some((server) => modes(server).size > 1);
}
export function canMoveCustomer(customer: X3Customer, serverId: string, packageId: string, servers: X3Server[]) {
  if (!serverId || !packageId || !canChangeServer(servers)) return false;
  const destination = servers.find((server) => server.id === serverId);
  if (!destination?.packages.some((plan) => plan.id === packageId)) return false;
  return !customer.serverId || customer.serverId !== serverId || modes(destination).size > 1;
}
import type { X3Server, X3Customer } from "./x3";

export function canMoveCustomer(customer: X3Customer, serverId: string, packageId: string, servers: X3Server[]) {
  if (!customer.id || !serverId || !packageId) return false;
  const destination = servers.find((server) => server.id === serverId);
  // The panel validates the customer's current plan; display names cannot establish eligibility.
  return !!destination?.packages.some((plan) => plan.id === packageId);
}
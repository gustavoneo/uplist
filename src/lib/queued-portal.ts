import { portalAction, type PortalInput } from "@/lib/portal.functions";
import { getDriver } from "@/lib/portal-drivers";
import { portalQueue } from "@/lib/portal-queue";

/** All browser portal calls share the same host-aware queue, including batch operations. */
export function queuedPortalAction(input: { data: PortalInput }) {
  const host = getDriver(input.data.appId)?.host ?? input.data.appId;
  return portalQueue.run(host, () => portalAction(input));
}
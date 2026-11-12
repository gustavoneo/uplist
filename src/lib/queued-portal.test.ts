import { expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ run: vi.fn(async (_host, task) => task()), call: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/portal-queue", () => ({ portalQueue: { run: mocks.run } }));
vi.mock("@/lib/portal.functions", () => ({ portalAction: mocks.call }));
vi.mock("@/lib/portal-drivers", () => ({ getDriver: () => ({ host: "https://official.test" }) }));
import { queuedPortalAction } from "./queued-portal";
it("queues the authenticated action by official host without changing its payload", async () => {
  const request = { data: { appId: "app", mac: "AA:BB:CC:DD:EE:FF", action: "login" as const } };
  expect(await queuedPortalAction(request)).toEqual({ ok: true });
  expect(mocks.run.mock.calls[0]?.[0]).toBe("https://official.test");
  expect(mocks.call).toHaveBeenCalledWith(request);
});
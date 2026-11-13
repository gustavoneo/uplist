import { expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ call: vi.fn(), solve: vi.fn() }));
vi.mock("@/lib/queued-portal", () => ({ queuedPortalAction: m.call }));
vi.mock("@/lib/captcha.functions", () => ({ solveCaptcha: m.solve }));
import { autoLogin } from "./device-session";
it("stops after one unavailable captcha request without login or playlist writes", async () => {
  m.call.mockResolvedValue({ ok: false, error: "The origin web server returned an invalid or incomplete response to Cloudflare." });
  await expect(autoLogin({ id: "tv", name: "Test", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", lastAccess: 0, playlists: [] })).rejects.toThrow("temporariamente indisponível");
  expect(m.call).toHaveBeenCalledTimes(1);
  expect(m.call.mock.calls[0]?.[0].data.action).toBe("captcha");
  expect(m.solve).not.toHaveBeenCalled();
});
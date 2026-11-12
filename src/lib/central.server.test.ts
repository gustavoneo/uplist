import { afterEach, expect, it, vi } from "vitest";
import { centralRequest } from "./central.server";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("uses the private x-api-key header and exact fixed Central endpoint", async () => {
  vi.stubEnv("CENTRAL_API_KEY", "test-only-key");
  const request = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
  vi.stubGlobal("fetch", request);
  await centralRequest("phone/request-code", { phone: "11987654321", email: "owner@example.test" });
  expect(request).toHaveBeenCalledWith("https://painel.forgent.pro/api/public/v1/phone/request-code", expect.objectContaining({ headers: { "x-api-key": "test-only-key", "Content-Type": "application/json" }, body: JSON.stringify({ phone: "11987654321", email: "owner@example.test" }) }));
});
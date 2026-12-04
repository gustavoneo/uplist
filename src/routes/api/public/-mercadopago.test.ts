import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ read: vi.fn(), settle: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/mercado-pago.server", () => ({ mpRequest: mocks.read, recordMpPayment: mocks.settle }));
import { Route } from "./mercadopago";
const post = (Route as unknown as { server: { handlers: { POST: (input: { request: Request }) => Promise<Response> } } }).server.handlers.POST;
const fixture = "public-webhook-test-key";
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
async function request(query: string, body: unknown, signed = true) {
  const ts = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(fixture), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`id:123;request-id:fixture;ts:${ts};`));
  const hash = Array.from(new Uint8Array(signature), (n) => n.toString(16).padStart(2, "0")).join("");
  return new Request(`https://example.test/api/public/mercadopago?${query}`, {
    method: "POST", body: JSON.stringify(body),
    headers: signed ? { "x-request-id": "fixture", "x-signature": `ts=${ts},v1=${hash}` } : {},
  });
}
it.each([
  ["data.id=123&type=payment", { type: "payment", data: { id: "123" } }],
  ["id=123&topic=payment", { topic: "payment", id: 123 }],
  ["id=123&topic=payment", { type: "payment", data: { id: 123 } }],
])("confirms signed %s through the existing provider settlement", async (query, body) => {
  vi.stubEnv("MERCADO_PAGO_WEBHOOK_SECRET", fixture);
  const payment = { id: "123", status: "approved" };
  mocks.read.mockResolvedValue(payment);
  mocks.settle.mockResolvedValue(undefined);
  expect((await post({ request: await request(query, body) })).status).toBe(200);
  expect(mocks.read).toHaveBeenCalledWith("/123");
  expect(mocks.settle).toHaveBeenCalledWith(payment);
});
it("rejects unsigned legacy calls without reading or settling a payment", async () => {
  vi.stubEnv("MERCADO_PAGO_WEBHOOK_SECRET", fixture);
  expect((await post({ request: await request("id=123&topic=payment", { topic: "payment", id: 123 }, false) })).status).toBe(401);
  expect(mocks.read).not.toHaveBeenCalled();
  expect(mocks.settle).not.toHaveBeenCalled();
});
it("rejects a body ID different from the signed ID", async () => {
  vi.stubEnv("MERCADO_PAGO_WEBHOOK_SECRET", fixture);
  expect((await post({ request: await request("id=123&topic=payment", { topic: "payment", id: 456 }) })).status).toBe(400);
  expect(mocks.settle).not.toHaveBeenCalled();
});
it("returns retryable failure if provider confirmation fails", async () => {
  vi.stubEnv("MERCADO_PAGO_WEBHOOK_SECRET", fixture);
  mocks.read.mockRejectedValue(new Error("Unavailable"));
  expect((await post({ request: await request("id=123&topic=payment", { topic: "payment", id: 123 }) })).status).toBe(503);
  expect(mocks.settle).not.toHaveBeenCalled();
});
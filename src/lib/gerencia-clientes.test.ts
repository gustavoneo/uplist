import { expect, it } from "vitest";
import { supplierActivationPayload, supplierActivationConfirmed, supplierPixSchema } from "./gerencia-clientes";
it("sends only MAC and optional customer contact, never Device Key", () => {
  expect(supplierActivationPayload("9xtream-4k-player", { mac: "70:2A:D5:14:5E:D6", deviceKey: "not-sent", name: "Gustavo", phone: "(21)97145-6328" })).toEqual({ appSlug: "9xtream-4k-player", mac: "70:2A:D5:14:5E:D6", clientName: "Gustavo", clientPhone: "21971456328" });
});
it("requires paid and activated supplier states, not merely a successful HTTP response", () => {
  expect(supplierActivationConfirmed({ paymentStatus: "PAID", activationStatus: "PAID_WAITING" })).toBe(false);
  expect(supplierActivationConfirmed({ paymentStatus: "PENDING", activationStatus: "ACTIVATED" })).toBe(false);
  expect(supplierActivationConfirmed({ paymentStatus: "PAID", activationStatus: "ACTIVATED" })).toBe(true);
});
it("rejects empty or unidentified creation responses", () => {
  expect(supplierPixSchema.safeParse({}).success).toBe(false);
  expect(supplierPixSchema.safeParse({ activationId: "", amount: 11 }).success).toBe(false);
});
import { describe, expect, it } from "vitest";
import { clientMessageLink, fillMessage, initialMessage, messageOptions } from "./whatsapp-messages";

describe("custom WhatsApp messages", () => {
  const client = { name: "Ana Souza", phone: "(11)99999-8888", validUntil: "2026-11-23T18:00:00Z", status: "active" };
  it("uses the selected saved message instead of the default reminder", () => {
    expect(initialMessage(client, "today", [{ id: "today", title: "Cobrança", text: "Renovar, {nome}?" }])).toBe("Renovar, Ana Souza?");
  });
  it("allows a WhatsApp conversation regardless of the expiry date", () => {
    expect(clientMessageLink({ ...client, validUntil: null }, "Olá")).toBe("https://wa.me/5511999998888?text=Ol%C3%A1");
  });
  it("never opens another phone when the registered number is missing", () => {
    expect(clientMessageLink({ ...client, phone: null }, "Olá")).toBeNull();
  });
  it("substitutes trial information and preserves custom additional messages", () => {
    expect(fillMessage("{nome}: {plano}", { ...client, status: "trial" })).toBe("Ana Souza: período de teste");
    expect(messageOptions([{ id: "welcome", title: "Boas-vindas", text: "Bem-vindo!" }])).toEqual([{ id: "welcome", title: "Boas-vindas", text: "Bem-vindo!" }]);
  });
});
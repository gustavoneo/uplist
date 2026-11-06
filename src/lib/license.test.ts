import { describe, expect, it } from "vitest";
import { offlineFallback, warningText } from "./license";

const now = new Date("2026-11-06T12:00:00Z");
const blocked = { valid: false, status: "expired", expires_at: null, message: "x" };

describe("licença Forgent", () => {
  it("usa o último resultado salvo por até 24h se a Central cair", () => {
    expect(offlineFallback(blocked, "2026-11-05T13:00:00Z", now).valid).toBe(false);
  });
  it("nunca bloqueia por erro de conexão com cache vencido", () => {
    expect(offlineFallback(blocked, "2026-11-05T11:00:00Z", now).valid).toBe(true);
  });
  it("mostra aviso com 3 dias ou menos", () => {
    expect(warningText({ valid: true, expires_at: "2026-11-09T12:00:00Z", trial: false }, now)).toBe("Seu acesso vence em 3 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-08T12:00:00Z", trial: true }, now)).toBe("Seu teste grátis termina em 2 dia(s)");
    expect(warningText({ valid: true, expires_at: "2026-11-10T13:00:00Z", trial: false }, now)).toBeNull();
  });
});

import { capTrial } from "./license";
describe("teste grátis de 3 dias", () => {
  const r = { valid: true, status: "active", expires_at: "2026-11-10T02:59:59Z", message: "" };
  it("mostra 3 dias, não 4", () => {
    const c = capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-06T21:52:00Z"));
    expect(c.expires_at).toBe("2026-11-09T21:51:55.000Z");
    expect(warningText({ ...c, trial: true }, new Date("2026-11-06T21:52:00Z"))).toBe("Seu teste grátis termina em 3 dia(s)");
  });
  it("bloqueia após 72h", () => {
    expect(capTrial(r, "2026-11-06T21:51:55Z", new Date("2026-11-09T22:00:00Z")).valid).toBe(false);
  });
});

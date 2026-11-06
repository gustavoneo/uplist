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

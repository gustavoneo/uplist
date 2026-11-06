import { describe, expect, it } from "vitest";
import { accessFor } from "./subscription";

const now = new Date("2026-11-06T12:00:00Z");

describe("assinatura", () => {
  it("libera durante os 3 dias de teste", () => {
    const a = accessFor({ plan_status: "trial", trial_ends_at: "2026-11-09T12:00:00Z", paid_until: null }, now);
    expect(a).toMatchObject({ allowed: true, kind: "trial", daysLeft: 3 });
  });
  it("bloqueia após o fim do teste sem pagamento", () => {
    const a = accessFor({ plan_status: "trial", trial_ends_at: "2026-11-05T12:00:00Z", paid_until: null }, now);
    expect(a.allowed).toBe(false);
  });
  it("libera quando a mensalidade está paga", () => {
    const a = accessFor({ plan_status: "active", trial_ends_at: "2026-11-01T12:00:00Z", paid_until: "2026-12-06T12:00:00Z" }, now);
    expect(a).toMatchObject({ allowed: true, kind: "paid" });
  });
});

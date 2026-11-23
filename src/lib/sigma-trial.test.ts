import { describe, expect, it } from "vitest";
import { parseTrialResult, parseTrialServers, trialMessage } from "./sigma-trial";

describe("sigma trial", () => {
  it("keeps only trial packages and drops servers without them", () => {
    const servers = parseTrialServers({ data: [
      { id: "s1", name: "BR PRO", packages: [{ id: "p1", name: "4 horas", is_trial: "YES", trial_hours: 4 }, { id: "p2", name: "Mensal", is_trial: "NO" }] },
      { id: "s2", name: "Sem teste", packages: [{ id: "p3", is_trial: "NO" }] },
    ] });
    expect(servers).toEqual([{ id: "s1", name: "BR PRO", packages: [{ id: "p1", name: "4 horas", hours: 4, connections: 1 }] }]);
  });
  it("extracts only username, password, m3u and expiry", () => {
    const r = parseTrialResult({ username: "522889942", password: "671159496", m3u_url: "http://x3agencia.digital/get.php?username=522889942", expires_at: "2026-11-23T18:00:00Z", tutorials: ["..."] });
    expect(r.username).toBe("522889942");
    expect(r.dns).toBe("http://x3agencia.digital");
    expect(trialMessage(r)).not.toContain("tutorials");
  });
  it("rejects replies without credentials", () => {
    expect(() => parseTrialResult({ ok: true })).toThrow();
  });
});

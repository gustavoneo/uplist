import { describe, expect, it } from "vitest";
import { planFor, planLimitError, dnsLimitError, bulkDnsLimit, PLANS } from "./license-plans";
const dev = (i: number) => ({ id: `d${i}`, name: `C${i}`, whatsapp: `1199999${String(i).padStart(4, "0")}`, appId: "x", mac: "AA", key: "", lastAccess: 0, playlists: [] }) as never;
describe("plan limits", () => {
  it("maps plan names", () => {
    expect(planFor("UpLIST Start", false).macs).toBe(50);
    expect(planFor("UpLIST Pro", false).macs).toBe(300);
    expect(planFor("UpLIST Master", false).macs).toBe(Infinity);
    expect(planFor("UpLIST Mensal", false).id).toBe("legacy");
    expect(planFor("UpLIST Pro", true).id).toBe("trial");
  });
  it("blocks the 51st MAC on Start", () => {
    const all = Array.from({ length: 50 }, (_, i) => dev(i));
    expect(planLimitError(all, dev(50), PLANS.start)).toMatch(/50 MACs/);
    expect(planLimitError(all.slice(0, 49), dev(49), PLANS.start)).toBeNull();
  });
  it("blocks the 6th client on trial", () => {
    expect(planLimitError(Array.from({ length: 5 }, (_, i) => dev(i)), dev(5), PLANS.trial)).toMatch(/5 clientes/);
  });
  it("limits DNS on Pro to 10", () => {
    expect(dnsLimitError(500, PLANS.pro)).toBeNull();
    expect(dnsLimitError(1, PLANS.trial)).not.toBeNull();
  });
});

describe("troca de DNS em massa por plano", () => {
  it("Start troca até 50 TVs", () => expect(bulkDnsLimit(PLANS.start)).toBe(50));
  it("Pro troca até 300 TVs", () => expect(bulkDnsLimit(PLANS.pro)).toBe(300));
  it("Master e Mensal sem limite", () => {
    expect(bulkDnsLimit(PLANS.master)).toBe(Infinity);
    expect(bulkDnsLimit(PLANS.legacy)).toBe(Infinity);
  });
  it("teste grátis até 10 TVs", () => expect(bulkDnsLimit(PLANS.trial)).toBe(10));
});

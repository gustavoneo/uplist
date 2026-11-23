import { describe, expect, it } from "vitest";
import { parseRenewCustomer, parseRenewPackages, parseRenewQuote, parseRenewResult, renewRequest } from "./sigma-renew";

const customer = { data: { id: "dqLk4By8DA", username: "893559381", name: "Gustavo", whatsapp: "21971456328", server_id: "ayb1BxDPR9", server: "Aurex", package_id: "kRXDgweDex", package: "1 MÊS 2 TELAS", connections: 2, expires_at: "2026-12-24T02:59:59.000000Z", expires_at_tz: "2026-12-23T23:59:59.000000Z", is_trial: "NO", status: "ACTIVE", m3u_url: "http://x/get.php?username=893559381", customer_renew_confirmation_template: "*Confirmação*" } };

describe("Sigma renewal", () => {
  it("reads the cost preview", () => {
    expect(parseRenewQuote({ credits_required: 1, connections: 2, duration_in_days: 30, package_name: "1 MÊS" })).toEqual({ credits: 1, connections: 2, days: 30, pkg: "1 MÊS" });
    expect(() => parseRenewQuote({})).toThrow();
  });
  it("offers only paid packages of the customer's server", () => {
    const servers = { data: [{ id: "A", packages: [{ id: "t", name: "Teste", is_trial: "YES" }, { id: "m", name: "Mensal", is_trial: "NO", connections: 2 }] }, { id: "B", packages: [{ id: "x", is_trial: "NO" }] }] };
    expect(parseRenewPackages(servers, "A")).toEqual([{ id: "m", name: "Mensal", connections: 2 }]);
  });
  it("confirms the renewed customer and its new expiry", () => {
    const r = parseRenewResult(customer, "dqLk4By8DA");
    expect(r.expiresAt).toBe("2026-12-23T23:59:59.000000Z");
    expect(r.isTrial).toBe(false);
    expect(parseRenewCustomer(customer).serverId).toBe("ayb1BxDPR9");
  });
  it("rejects a reply for another customer", () => {
    expect(() => parseRenewResult(customer, "other")).toThrow();
  });
  it("limits connections to 1..10", () => {
    expect(renewRequest.safeParse({ customerId: "a", package_id: "b", connections: 0 }).success).toBe(false);
    expect(renewRequest.safeParse({ customerId: "a", package_id: "b", connections: 2 }).success).toBe(true);
  });
});

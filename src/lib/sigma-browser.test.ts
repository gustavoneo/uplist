import { afterEach, expect, it, vi } from "vitest";
import { loginSigma, readSigma } from "./sigma-browser";
import { panelCanTrySigma } from "./panels";
afterEach(() => vi.unstubAllGlobals());
const json = (body: unknown) => new Response(JSON.stringify(body));
it("allows only the three fixed Sigma origins, not arbitrary hosts or lookalikes", () => {
  for (const panel_url of ["https://painelplus.site", "https://painelvellaris.top", "https://painelx3.digital"])
    expect(panelCanTrySigma({ engine: "sigma", panel_url })).toBe(true);
  for (const panel_url of ["http://painelplus.site", "https://painelplus.site.evil.com", "https://127.0.0.1", "https://other.example.com"])
    expect(panelCanTrySigma({ engine: "sigma", panel_url })).toBe(false);
});
it("logs in once and confirms the profile before returning a tab-only session", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "synthetic-only" }))
    .mockResolvedValueOnce(json({ id: 42, username: "synthetic", credits: 2.87 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await loginSigma("https://painelplus.site", " synthetic ", " password ")).toEqual({ token: "synthetic-only", balance: "2.87" });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetcher.mock.calls[0]?.[1].body)).toEqual({ username: "synthetic", password: " password ", "cap-token": "" });
  expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ redirect: "error", credentials: "omit", mode: "cors" });
  expect(fetcher.mock.calls[1]?.[1].headers.Authorization).toBe("Bearer synthetic-only");
});
it("never marks a rejected login as connected or retries a challenge", async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response("blocked", { status: 403 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("verificação de segurança");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("rejects malformed login and profile responses", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ success: true })).mockResolvedValueOnce(json({ token: "synthetic" })).mockResolvedValueOnce(json({}));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("Login não confirmado");
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("não confirmou a conta");
});
it("does not send passwords to unverified origins", async () => {
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://other.example.com", "test", "test")).rejects.toThrow("não foi habilitado");
  expect(fetcher).not.toHaveBeenCalled();
});
it("reads 25-row owner-token pages without returning customer passwords", async () => {
  const fetcher = vi.fn().mockResolvedValue(json({ data: [{ id: 7, username: "test", password: "private", connections: 2, expiry_date: "2026-12-01", status: "active" }], total: 51, last_page: 3 }));
  vi.stubGlobal("fetch", fetcher);
  const result = await readSigma("https://painelvellaris.top", "synthetic-vellaris", 2, "test");
  expect(result).toEqual({ page: 2, total: 51, pages: 3, customers: [{ id: "7", username: "test", expires: "2026-12-01", screens: "2", status: "active" }] });
  const url = new URL(fetcher.mock.calls[0]?.[0]);
  expect(url.searchParams.get("perPage")).toBe("25");
  expect(url.searchParams.get("page")).toBe("2");
  expect(fetcher.mock.calls[0]?.[1].headers.Authorization).toBe("Bearer synthetic-vellaris");
});
it("reports cross-origin or network failure without a second login attempt", async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
  vi.stubGlobal("fetch", fetcher);
  await expect(loginSigma("https://painelplus.site", "test", "test")).rejects.toThrow("não transfere a sessão");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
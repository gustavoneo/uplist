import { describe, expect, it } from "vitest";
import { parseTrialResult, parseTrialServers, trialMessage, trialServerName, trialListName, trialDraftName } from "./sigma-trial";

describe("generated trial server names", () => {
  it("keeps only the server identity and preserves its display artwork", () => {
    expect(trialServerName("🛡️P2 Ultimate🛡️ (SERVIDOR NOVO)")).toBe("🛡️P2 Ultimate🛡️");
    expect(trialServerName("CineHUB")).toBe("CineHUB");
  });
  it("preserves the server symbols in the customer playlist draft", () => {
    expect(trialDraftName("⚡TITAN PLAY⚡")).toBe("⚡TITAN PLAY⚡");
    expect(trialDraftName("🛡️P2 Ultimate🛡️ (SERVIDOR NOVO)")).toBe("🛡️P2 Ultimate🛡️");
  });
  it("limits the draft to 30 units without splitting an emoji", () => {
    expect(trialDraftName("123456789012345678901234567890 extra")).toBe("123456789012345678901234567890");
    expect(trialDraftName("12345678901234567890123456789🛡️")).toBe("12345678901234567890123456789");
  });
  it("adapts the server identity for TV apps without appending panel annotations", () => {
    expect(trialListName("🛡️P2 Ultimate🛡️ (SERVIDOR NOVO)")).toBe("P2 Ultimate");
    expect(trialListName("Servidor Á Premium com um nome muito comprido")).toBe("Servidor A Premium com um nome");
  });
});

describe("sigma trial", () => {
  it("keeps only trial packages and drops servers without them", () => {
    const servers = parseTrialServers({ data: [
      { id: "s1", name: "BR PRO", packages: [{ id: "p1", name: "4 horas", is_trial: "YES", trial_hours: 4 }, { id: "p2", name: "Mensal", is_trial: "NO" }] },
      { id: "s2", name: "Sem teste", packages: [{ id: "p3", is_trial: "NO" }] },
    ] });
    expect(servers).toEqual([{ id: "s1", name: "BR PRO", packages: [{ id: "p1", name: "4 horas", hours: 4, connections: 1, template: "" }] }]);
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

describe("partner apps", () => {
  it("extracts app code from filled template and ignores downloader codes", async () => {
    const { fillTemplate, parsePartnerApps } = await import("./sigma-trial");
    const tpl = "📲 APPS\n\n⚫️ BOLT\n├─ Código: x37\n├─ Usuário: {username}\n╰─ Senha: {password}\n\n🤖 X3 PLAYER\n├─ Código Downloader: 7640258\n╰─ Link: https://a\n\n⚫️Classe Player:\n├─ Código br99\n╰─ ok";
    const filled = fillTemplate(tpl, { username: "u1", password: "p1", m3u: "", dns: "", expiresAt: "", server: "", pkg: "" });
    const apps = parsePartnerApps(filled);
    expect(apps.map((a) => [a.name, a.code])).toEqual([["BOLT", "x37"], ["Classe Player", "br99"]]);
    expect(apps[0]!.text).toContain("Usuário: u1");
  });
});

describe("panel playlist message", () => {
  it("uses pt template and keeps only partner apps", async () => {
    const { pickPlaylistTemplate, partnerSection, parsePartnerApps } = await import("./sigma-trial");
    const msg = "━━━━━━━━━━\n📲 APLICATIVOS DE PARCEIROS\n━━━━━━━━━━\n\n⚫️ UTMPLAY\n├─ Código: 11\n├─ Usuário: u\n├─ Código Downloader (Android): 4673102\n╰─ ok\n\n⚫️ CLASSE PLAY\n├─ Código: p2painelx3\n├─ TV Box:\n│   ├─ Código Downloader: 5971421\n╰─ ok\n\n━━━━━━━━━━\n🚀 APLICATIVOS OFICIAIS X3\n━━━━━━━━━━\n🤖 X3 PLAYER\n├─ Código: 999\n╰─ x";
    const text = pickPlaylistTemplate([{ key: "en", template: "O administrador do painel não configurou um template" }, { key: "pt", template: msg }]);
    expect(parsePartnerApps(partnerSection(text)).map((a) => [a.name, a.code])).toEqual([["UTMPLAY", "11"], ["CLASSE PLAY", "p2painelx3"]]);
  });
});

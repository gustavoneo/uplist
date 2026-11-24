import { describe, expect, it } from "vitest";
import { parseTrialResult, parseTrialServers, trialMessage, trialServerName, trialListName, trialDraftName } from "./sigma-trial";

describe("generated trial server names", () => {
  it("keeps the exact original server identity, including annotations", () => {
    expect(trialServerName("🛡️P2 Ultimate🛡️ (SERVIDOR NOVO)")).toBe("🛡️P2 Ultimate🛡️ (SERVIDOR NOVO)");
    expect(trialServerName("CineHUB")).toBe("CineHUB");
  });
  it("preserves the server symbols in the customer playlist draft", () => {
    expect(trialDraftName("⚡TITAN PLAY⚡")).toBe("⚡TITAN PLAY⚡");
    expect(trialDraftName("🛡️ P2 Ultimate 🛡️")).toBe("🛡️ P2 Ultimate 🛡️");
  });
  it("limits the draft to 30 units without splitting an emoji", () => {
    expect(trialDraftName("123456789012345678901234567890 extra")).toBe("123456789012345678901234567890");
    expect(trialDraftName("12345678901234567890123456789🛡️")).toBe("12345678901234567890123456789");
  });
  it.each([
    "✈️ MACH 3 ✈️", "🛡️ P2 Ultimate 🛡️", "💢 Ryzeen 💢", "♦️ Aurex Play ♦️",
    "⚡ TITAN PLAY ⚡", "🟠 SJ PLAY 🟠", "⚜️ Xplay ⚜️", "🥷 Ninety 🥷",
    "🐎 Brasil + TV 🐎", "🔴 Live Stream 01 🔴", "🆕 Live Stream 02 NEW 🆕",
    "🍷 PlayTv oficial 🍷", "🌑 Shadow 🌑", "🟣 Best Play 🟣", "🪒 Razor's 🪒",
    "🔵 BR PRO VIP 🔵", "🌊 Rio Box 🌊", "💎 PRO TV 💎", "☁️ Nuvix ☁️",
    "☕ AEX PLAY ☕", "♠️ Royale ♠️", "🌋 DRAGON TV +IA 🌋", "⛈️ PH Super ⛈️",
    "🥃 Grupo BRTV 🥃", "🌶 PORN ON 🌶", "🟡 Yellow Box 🟡", "🧿 H2Max 🧿",
    "♟️ ORION ♟️", "🎱 Village 🎱",
  ])("preserves the exact supplied server name in both entry points: %s", (name) => {
    expect(trialDraftName(name)).toBe(name);
    expect(trialListName(name)).toBe(name);
  });
  it("preserves accents and punctuation rather than normalizing them", () => {
    expect(trialListName("Áurex + TV's (NOVO)")).toBe("Áurex + TV's (NOVO)");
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
  it("reads real codes after numbered field hints and preserves leading zeros", async () => {
    const { parsePartnerApps } = await import("./sigma-trial");
    const blocks = ["RX PURPLE", "MAX PRO", "IBO Smarters"].map((name, i) => `⚫ ${name}\n├─ Código (Campo 1): ${i === 2 ? "00460" : "Aurex"}\n├─ Usuário (Campo 2): 269326482\n╰─ Senha (Campo 3): 973166196`).join("\n\n");
    expect(parsePartnerApps(blocks).map((app) => [app.name, app.code])).toEqual([["RX PURPLE", "Aurex"], ["MAX PRO", "Aurex"], ["IBO Smarters", "00460"]]);
  });
  it("includes partner players that need credentials but no code", async () => {
    const { parsePartnerApps } = await import("./sigma-trial");
    const text = "⚫ AUREX PLAY 2.0 (TV ROKU)\n├─ Usuário (Campo 2): 269326482\n╰─ Senha (Campo 3): 973166196\n\n⚫ Aurex Player (Play Store)\n├─ Usuário (Campo 2): 269326482\n├─ Senha (Campo 3): 973166196\n╰─ Link Play Store: https://play.google.com/store/apps/details?id=com.aurexplay.br4pks";
    expect(parsePartnerApps(text).map((app) => [app.name, app.code])).toEqual([["AUREX PLAY 2.0 (TV ROKU)", ""], ["Aurex Player (Play Store)", ""]]);
  });
  it("recovers the correct code from an existing saved raw block", async () => {
    const { normalizePartnerApps } = await import("./sigma-trial");
    expect(normalizePartnerApps([{ name: "IBO Smarters", code: "(Campo", text: "⚫ IBO Smarters\n├─ Código (Campo 1): 00460\n├─ Usuário (Campo 2): u\n╰─ Senha (Campo 3): p" }])[0]?.code).toBe("00460");
  });
  it("extracts app code from filled template and ignores downloader codes", async () => {
    const { fillTemplate, parsePartnerApps } = await import("./sigma-trial");
    const tpl = "📲 APPS\n\n⚫️ BOLT\n├─ Código: x37\n├─ Usuário: {username}\n╰─ Senha: {password}\n\n🤖 X3 PLAYER\n├─ Código Downloader: 7640258\n╰─ Link: https://a\n\n⚫️Classe Player:\n├─ Código br99\n╰─ ok";
    const filled = fillTemplate(tpl, { username: "u1", password: "p1", m3u: "", dns: "", expiresAt: "", server: "", pkg: "" });
    const apps = parsePartnerApps(filled);
    expect(apps.map((a) => [a.name, a.code])).toEqual([["BOLT", "x37"], ["Classe Player", "br99"]]);
    expect(apps[0]?.text).toContain("Usuário: u1");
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

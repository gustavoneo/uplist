import { describe, expect, it } from "vitest";

import { friendlyPortalError as fpe, externalPortal as ext, getDriver, hasUplistIntegration, isAddOnlyApp, needsDeviceKey, isUploadOnlyApp, isUploadSession, macFor, parseAbeList, parseAbeExpiry } from "./portal-drivers";
import { enabledApps, findManualApp } from "./app-catalog";
describe("portal error and external portals", () => {
  it("keeps FUN PLAY PRO and Duplecast on manual activation, separate from the FUNPLAY adapter", () => {
    for (const id of ["fun-play-pro", "duplecast-iptv"]) {
      expect(findManualApp(id)?.needsKey).toBe(true);
      expect(getDriver(id)).toBeUndefined();
      expect(hasUplistIntegration(id)).toBe(false);
      expect(enabledApps().some((app) => app.id === id)).toBe(false);
    }
    expect(getDriver("fun-play")?.host).toBe("https://api.funplays.app");
  });
  it("hides raw anti-bot strings", () => {
    expect(fpe("w5568177.1793980236.MdENdpCahgwvWWO0Le9uzXcu9YkJtS82")).toMatch(/bloqueou a conexão/);
  });
  it("keeps normal messages", () => {
    expect(fpe("Captcha is incorrect or expired")).toBe("Captcha is incorrect or expired");
  });
  it("classifies origin failures as portal outages, not bad device credentials", () => {
    expect(fpe("The origin web server returned an invalid or incomplete response to Cloudflare. This typically indicates the origin is overloaded or misconfigured.")).toMatch(/temporariamente indisponível/);
  });
  it("IBOSOL opens the official web portal", () => {
    expect(ext("ibo-player-pro-ibosol")).toBe("https://iboproapp.com");
    expect(ext("ibo-player")).toBeUndefined();
  });
});

describe("upload-page session", () => {
  it("IPTV PLAY uses the fixed TiviPlayer MAC/Device Key upload API without remote management", () => {
    const driver = getDriver("iptv-play");
    expect(driver).toEqual({ family: "quick", host: "https://api.tiviplayer.io", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("IPTV PLAY driver missing");
    expect(macFor(driver, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(enabledApps().filter((app) => app.id === "iptv-play")).toHaveLength(1);
    expect(needsDeviceKey("iptv-play")).toBe(true);
    expect(isUploadOnlyApp("iptv-play")).toBe(true);
    expect(hasUplistIntegration("iptv-play")).toBe(true);
    expect(getDriver("iptv-player")?.host).toBe("https://api.iptvplayer.in");
    expect(getDriver("iptv-playerio")?.host).toBe("https://api.iptvplayer.io");
  });
  it("BOX LITE uses its own fixed MAC/Device Key upload host without remote playlist management", () => {
    const driver = getDriver("box-lite");
    expect(driver).toEqual({ family: "quick", host: "https://api.boxlite.app", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("BOX LITE driver missing");
    expect(macFor(driver, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(enabledApps().filter((app) => app.id === "box-lite")).toHaveLength(1);
    expect(needsDeviceKey("box-lite")).toBe(true);
    expect(isUploadOnlyApp("box-lite")).toBe(true);
    expect(hasUplistIntegration("box-lite")).toBe(true);
    expect(getDriver("box-prime")?.host).toBe("https://api.boxprime.app");
    expect(getDriver("box-player")?.host).toBe("https://api.boxplayer.io");
  });
  it("BOX PRIME uses its fixed official MAC/Device Key upload host and is distinct from BOX PLAYER", () => {
    const driver = getDriver("box-prime");
    expect(driver).toEqual({ family: "quick", host: "https://api.boxprime.app", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("BOX PRIME driver missing");
    expect(macFor(driver, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(enabledApps().filter((app) => app.id === "box-prime")).toHaveLength(1);
    expect(needsDeviceKey("box-prime")).toBe(true);
    expect(isUploadOnlyApp("box-prime")).toBe(true);
    expect(hasUplistIntegration("box-prime")).toBe(true);
    expect(getDriver("box-player")?.host).toBe("https://api.boxplayer.io");
  });
  it.each([
    "iptv-4k", "fast-player", "box-player", "core-player", "brasil-iptv",
    "hd-player", "prime-iptv", "assist-plus", "dream-tv", "iptv-duplex-play",
    "iptv-ott-player", "iptv-player", "iptv-playerio", "smart-iptv-player", "ultra-player",
  ])("%s disallows remote edit/delete/read independently of login state", (appId) => {
    expect(isUploadOnlyApp(appId)).toBe(true);
  });
  it.each([
    "bob-player", "bob-premium", "ibo-player", "ibo-player-pro", "ibo-pro-player",
    "ib-player-pro", "ibo-smarters", "fun-play", "quick-player", "quickpro", "qplay",
    "big-player", "playsim", "9xtream-4k-player", "abe-player", "cap-player", "vu-player-pro",
  ])("%s retains full playlist management", (appId) => {
    expect(getDriver(appId)).toBeDefined();
    expect(isUploadOnlyApp(appId)).toBe(false);
  });
  it("CORE PLAYER uses the official MAC/Device Key upload API and is available for selection", () => {
    const driver = getDriver("core-player");
    expect(driver).toEqual({ family: "quick", host: "https://api.coreplayer.io", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("CORE PLAYER driver missing");
    expect(macFor(driver, "B8:41:D9:50:1D:48")).toBe("b8:41:d9:50:1d:48");
    expect(enabledApps().filter((app) => app.id === "core-player")).toHaveLength(1);
  });
  it("BOX PLAYER uses the official MAC/Device Key upload API and is available for selection", () => {
    const driver = getDriver("box-player");
    expect(driver).toEqual({ family: "quick", host: "https://api.boxplayer.io", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("BOX PLAYER driver missing");
    expect(macFor(driver, "AA:BB:CC:DD:EE:FF")).toBe("aa:bb:cc:dd:ee:ff");
    expect(enabledApps().filter((app) => app.id === "box-player")).toHaveLength(1);
  });
  it("SMART IPTV PLAYER uses its own official upload API and lowercase MAC, distinct from SMART IPTV PLAY", () => {
    const driver = getDriver("smart-iptv-player");
    expect(driver).toEqual({ family: "quick", host: "https://api.smart-iptv-player.com", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("SMART IPTV PLAYER driver missing");
    expect(macFor(driver, "B8:41:D9:50:1D:48")).toBe("b8:41:d9:50:1d:48");
    expect(enabledApps().some((app) => app.id === "smart-iptv-player")).toBe(true);
    expect(enabledApps().some((app) => app.id === "smart-iptv-play")).toBe(false);
  });
  it("DREAM TV uses its official upload API and lower-case MAC", () => {
    const driver = getDriver("dream-tv");
    expect(driver).toEqual({ family: "quick", host: "https://api.dreamtv.life", macCase: "lower", uploadPage: true });
    if (!driver) throw new Error("DREAM TV driver missing");
    expect(macFor(driver, "B8:41:D9:50:1D:48")).toBe("b8:41:d9:50:1d:48");
    expect(enabledApps().some((app) => app.id === "dream-tv")).toBe(true);
  });
  it("Brasil IPTV uses the upload page fallback", () => {
    expect(getDriver("brasil-iptv")?.uploadPage).toBe(true);
  });
  it("recognizes only upload-marked tokens", () => {
    expect(isUploadSession("upload:388426")).toBe(true);
    expect(isUploadSession("eyJhbGciOi")).toBe(false);
  });
});

describe("ABE Player list page", () => {
  it("reads lists and expiry from /mylist rows", () => {
    const html = `<div id="expire-date">2026-11-14</div><tbody><tr><td class="text-center">Sala</td><td class="text-center">http://a.com/x.m3u?a=1&amp;b=2</td><td><button data-current_id="abc123" data-protected="0"></button></td></tr><tr><td>Kids</td><td>This playlist is protected</td><td><button data-current_id="p9" data-protected="1"></button></td></tr></tbody>`;
    expect(parseAbeList(html)).toEqual([
      { id: "abc123", name: "Sala", url: "http://a.com/x.m3u?a=1&b=2", protected: false },
      { id: "p9", name: "Kids", url: "", protected: true },
    ]);
    expect(parseAbeExpiry(html)).toBe("2026-11-14");
  });
});

import { extractPlaylists as _ep } from "./portal-drivers";
describe("extractPlaylists protected", () => {
  it("keeps PIN-protected playlists without url", () => {
    const r = _ep({ data: [{ _id: "a1", playlist_name: "Lista", is_protected: true, playlist_type: "general" }] });
    expect(r).toEqual([{ id: "a1", name: "Lista", url: "", protected: true }]);
  });
});

it("only FUN PLAY PRO is add-only; Duplecast edits in place", () => {
  expect(isAddOnlyApp("fun-play-pro")).toBe(true);
  expect(isAddOnlyApp("duplecast-iptv")).toBe(false);
});

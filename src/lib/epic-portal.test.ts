import { describe, expect, it, vi } from "vitest";
import { epicPortal } from "./epic-portal";
import { enabledApps, findApp, MANUAL_APPS } from "./app-catalog";
import { getDriver, macFor } from "./portal-drivers";

const host = "https://backend-epicplay.onrender.com";
const mac = "AA:BB:CC:DD:EE:FF";
const response = (data: unknown) => ({ ok: true, status: 200, body: { success: true, data } });
describe("EPIC PLAY official API", () => {
  it("hides EPIC PLAY from pickers while preserving saved-device identity and its adapter", () => {
    const driver = getDriver("epic-play");
    expect(driver?.host).toBe(host);
    if (!driver) throw new Error("Missing driver");
    expect(macFor(driver, mac.toLowerCase())).toBe(mac);
    expect(enabledApps().some(a => a.id === "epic-play")).toBe(false);
    expect(MANUAL_APPS.some(a => a.id === "epic-play")).toBe(false);
    expect(findApp("epic-play")).toMatchObject({ id: "epic-play", name: "EPIC PLAY", direct: false });
  });
  it("logs in with deviceKey and keeps the expiry", async () => {
    const send = vi.fn().mockResolvedValue(response({ expireDate: "2027-01-01" }));
    expect(await epicPortal(host, { action: "login", key: "test-key" }, mac, send)).toMatchObject({ ok: true, token: "epic:test-key", expires: "2027-01-01" });
    expect(send.mock.calls[0]?.[1].json).toEqual({ mac, deviceKey: "test-key" });
  });
  it("reads every page and preserves protected playlists", async () => {
    const send = vi.fn().mockResolvedValueOnce(response({ content: [{ id: 7, name: "Sala", url: "https://example.com/list", definePin: true }], page: { totalPages: 2 } })).mockResolvedValueOnce(response({ content: [{ id: 8, name: "Kids", usePin: true }], page: { totalPages: 2 } }));
    const r = await epicPortal(host, { action: "list", token: "epic:test-key" }, mac, send);
    expect(r).toEqual({ ok: true, playlists: [{ id: "7", name: "Sala", url: "https://example.com/list", protected: true }, { id: "8", name: "Kids", url: "", protected: true }] });
    expect(send.mock.calls[1]?.[0]).toContain("page=1&size=10");
  });
  it("adds playlists with the official PIN fields", async () => {
    const send = vi.fn().mockResolvedValue(response({}));
    await epicPortal(host, { action: "save", token: "epic:test-key", playlist: { name: " Sala ", url: "https://example.com/list", pin: "1234" } }, mac, send);
    expect(send.mock.calls[0]?.[0]).toBe(`${host}/playlist/add-playlist`);
    expect(send.mock.calls[0]?.[1]).toMatchObject({ method: "POST", json: { mac, deviceKey: "test-key", playlistName: "Sala", playlistUrl: "https://example.com/list", definePin: true, pin: "1234", confirmPin: "1234" } });
  });
  it("updates in place and deletes with alterPin", async () => {
    const send = vi.fn().mockResolvedValue(response({}));
    await epicPortal(host, { action: "save", token: "epic:test-key", pin: "4321", playlist: { id: "7", name: "Sala", url: "https://example.com/list", pin: "1234" } }, mac, send);
    expect(send.mock.calls[0]?.[1]).toMatchObject({ method: "PUT", json: { id: 7, alterPin: "4321" } });
    await epicPortal(host, { action: "delete", token: "epic:test-key", playlistId: "7", pin: "1234" }, mac, send);
    expect(send.mock.calls[1]?.[1]).toMatchObject({ method: "DELETE", json: { mac, deviceKey: "test-key", id: 7, alterPin: "1234" } });
  });
  it("rejects invalid sessions without contacting the portal", async () => {
    const send = vi.fn();
    expect(await epicPortal(host, { action: "list", token: "upload:test-key" }, mac, send)).toMatchObject({ ok: false });
    expect(send).not.toHaveBeenCalled();
  });
  it("never reports success for application errors or malformed lists", async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { success: false, message: "Invalid device" } });
    await expect(epicPortal(host, { action: "login", key: "test-key" }, mac, send)).rejects.toThrow("Invalid device");
    send.mockResolvedValue(response({}));
    await expect(epicPortal(host, { action: "list", token: "epic:test-key" }, mac, send)).rejects.toThrow("formato desconhecido");
  });
});
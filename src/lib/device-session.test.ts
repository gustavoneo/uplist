import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ call: vi.fn(), solve: vi.fn() }));
vi.mock("@/lib/queued-portal", () => ({ queuedPortalAction: m.call }));
vi.mock("@/lib/captcha.functions", () => ({ solveCaptcha: m.solve }));
import { autoLogin, readPlaylistsFrom, sendPlaylistTo } from "./device-session";
beforeEach(() => vi.clearAllMocks());
const smarters = { id: "tv", name: "Test", appId: "ibo-smarters", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [] };
it("uses the same Smarters login/save/read path for Clientes, replication and transfer sends", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-device-token" })
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [{ id: "remote", name: "Sala", url: "https://example.com/list", protected: false }] });
  expect(await sendPlaylistTo(smarters, { id: "draft", name: "Sala", url: "https://example.com/list", status: "active" })).toEqual([
    { id: "remote", name: "Sala", url: "https://example.com/list", locked: false, status: "active" },
  ]);
  expect(m.call.mock.calls.map(([input]) => input.data.action)).toEqual(["login", "save", "list"]);
  expect(m.call.mock.calls[1]?.[0].data).toMatchObject({ appId: "ibo-smarters", token: "sample-device-token", playlist: { name: "Sala", url: "https://example.com/list" } });
  expect(m.solve).not.toHaveBeenCalled();
});
it("reads Smarters playlists during Clientes synchronization without writes", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-device-token" }).mockResolvedValueOnce({ ok: true, playlists: [] });
  expect(await readPlaylistsFrom(smarters)).toEqual([]);
  expect(m.call.mock.calls.map(([input]) => input.data.action)).toEqual(["login", "list"]);
});
it("does not replay a failed Smarters send or read lists after failure", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-device-token" }).mockResolvedValueOnce({ ok: false, error: "Envio não confirmado" });
  await expect(sendPlaylistTo(smarters, { id: "draft", name: "Sala", url: "https://example.com/list", status: "active" })).rejects.toThrow("Envio não confirmado");
  expect(m.call.mock.calls.map(([input]) => input.data.action)).toEqual(["login", "save"]);
});
it("stops after one unavailable captcha request without login or playlist writes", async () => {
  m.call.mockResolvedValue({ ok: false, error: "The origin web server returned an invalid or incomplete response to Cloudflare." });
  await expect(autoLogin({ id: "tv", name: "Test", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", lastAccess: 0, playlists: [] })).rejects.toThrow("temporariamente indisponível");
  expect(m.call).toHaveBeenCalledTimes(1);
  expect(m.call.mock.calls[0]?.[0].data.action).toBe("captcha");
  expect(m.solve).not.toHaveBeenCalled();
});
import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ call: vi.fn(), solve: vi.fn() }));
vi.mock("@/lib/queued-portal", () => ({ queuedPortalAction: m.call }));
vi.mock("@/lib/captcha.functions", () => ({ solveCaptcha: m.solve }));
import { autoLogin, deviceCall, readPlaylistsFrom, sendPlaylistTo } from "./device-session";
beforeEach(() => vi.clearAllMocks());
const smarters = { id: "tv", name: "Test", appId: "ibo-smarters", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [] };
const funplay = { ...smarters, appId: "fun-play", mac: "SR:UN:NZ:QM:91:2J" };
it("skips read-only sync for every upload-only app without replacing saved IPTV 4K lists", async () => {
  const existing = { id: "saved", name: "Atual", url: "https://example.com/old", status: "active" as const };
  const client = { ...smarters, appId: "iptv-4k", playlists: [existing] };
  expect(await readPlaylistsFrom(client)).toBeNull();
  expect(await readPlaylistsFrom({ ...client, appId: "fast-player" })).toBeNull();
  expect(m.call).not.toHaveBeenCalled();
  expect(client.playlists).toEqual([existing]);
});
it("sends IPTV 4K from Clientes, replication and migration without fake readback or losing saved lists", async () => {
  const existing = { id: "saved", name: "Atual", url: "https://example.com/old", status: "active" as const };
  const client = { ...smarters, appId: "iptv-4k", playlists: [existing] };
  m.call.mockResolvedValueOnce({ ok: true, token: "upload:sample-key" }).mockResolvedValueOnce({ ok: true });
  const result = await sendPlaylistTo(client, { id: "draft", name: "Nova", url: "https://example.com/new", status: "active" });
  expect(result).toHaveLength(2);
  expect(result[0]).toEqual(existing);
  expect(result[1]).toMatchObject({ name: "Nova", url: "https://example.com/new" });
  expect(m.call.mock.calls.map(([input]) => [input.data.appId, input.data.action])).toEqual([["iptv-4k", "login"], ["iptv-4k", "save"]]);
  expect(client.playlists).toEqual([existing]);
});
it("preserves Vanessa's FunPlay MAC through shared send, replication and migration TV delivery", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-token" }).mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [] });
  await sendPlaylistTo(funplay, { id: "draft", name: "Sala", url: "https://example.com/list", status: "active" });
  expect(m.call.mock.calls.map(([input]) => [input.data.appId, input.data.mac, input.data.action])).toEqual([
    ["fun-play", "SR:UN:NZ:QM:91:2J", "login"], ["fun-play", "SR:UN:NZ:QM:91:2J", "save"], ["fun-play", "SR:UN:NZ:QM:91:2J", "list"],
  ]);
  expect(funplay.playlists).toEqual([]);
});
it("preserves the FunPlay MAC during read-only Clientes synchronization", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-token" }).mockResolvedValueOnce({ ok: true, playlists: [] });
  expect(await readPlaylistsFrom(funplay)).toEqual([]);
  expect(m.call.mock.calls.map(([input]) => [input.data.mac, input.data.action])).toEqual([
    ["SR:UN:NZ:QM:91:2J", "login"], ["SR:UN:NZ:QM:91:2J", "list"],
  ]);
});
it("passes the exact MAC and provider error through the DNS operation path", async () => {
  m.call.mockResolvedValue({ ok: false, error: "Device Key incorreta" });
  expect(await deviceCall(funplay, { action: "login", key: funplay.key })).toEqual({ ok: false, error: "Device Key incorreta" });
  expect(m.call.mock.calls[0]?.[0].data.mac).toBe("SR:UN:NZ:QM:91:2J");
});
it("stops shared TV sends on a FunPlay login refusal without saving, replaying or changing existing lists", async () => {
  m.call.mockResolvedValue({ ok: false, error: "Device Key incorreta" });
  const existing = { id: "saved", name: "Atual", url: "https://example.com/old", status: "active" as const };
  const client = { ...funplay, playlists: [existing] };
  await expect(sendPlaylistTo(client, { id: "draft", name: "Nova", url: "https://example.com/new", status: "active" })).rejects.toThrow("Device Key incorreta");
  expect(m.call).toHaveBeenCalledTimes(1);
  expect(m.call.mock.calls[0]?.[0].data.action).toBe("login");
  expect(client.playlists).toEqual([existing]);
});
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
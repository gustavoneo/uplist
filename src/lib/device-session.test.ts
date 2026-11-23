import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ call: vi.fn(), solve: vi.fn() }));
vi.mock("@/lib/queued-portal", () => ({ queuedPortalAction: m.call }));
vi.mock("@/lib/captcha.functions", () => ({ solveCaptcha: m.solve }));
import { autoLogin, deviceCall, readPlaylistsFrom, sendPlaylistTo, replaceMigratedPlaylistTo, wipeDevicePlaylists } from "./device-session";
import { trialDraftName, trialListName } from "./sigma-trial";
import { diffClients } from "./client-changes";
import { buildBackup, parseBackup } from "./backup";
import { CLIENTS_KEY } from "./clients";
beforeEach(() => vi.clearAllMocks());
const smarters = { id: "tv", name: "Test", appId: "ibo-smarters", mac: "AA:BB:CC:DD:EE:FF", key: "sample-key", lastAccess: 0, playlists: [] };
const funplay = { ...smarters, appId: "fun-play", mac: "SR:UN:NZ:QM:91:2J" };
it.each([
  ["ibo-smarters", "⚡ TITAN PLAY ⚡"], ["ibo-smarters", "🪒 Razor's 🪒"], ["ibo-smarters", "🐎 Brasil + TV 🐎"],
  ["iptv-4k", "⚡ TITAN PLAY ⚡"], ["iptv-4k", "🪒 Razor's 🪒"], ["iptv-4k", "🐎 Brasil + TV 🐎"],
])("preserves original trial names through %s send, client changes and backup: %s", async (appId, name) => {
  const previous = { id: "sent", name: "Anterior", url: "https://example.com/old", status: "active" as const };
  const client = { ...smarters, appId, playlists: [previous] };
  const url = "https://example.com/trial";
  const upload = appId === "iptv-4k";
  m.call.mockResolvedValueOnce({ ok: true, token: upload ? "upload:sample-key" : "sample-token" }).mockResolvedValueOnce({ ok: true });
  if (!upload) m.call.mockResolvedValueOnce({ ok: true, playlists: [
    { ...previous, protected: false }, { id: "remote", name, url, protected: false },
  ] });
  expect(trialListName(name)).toBe(name);
  const playlists = await sendPlaylistTo(client, { id: "draft", name: trialDraftName(name), url, status: "active" });
  expect(m.call.mock.calls.find(([input]) => input.data.action === "save")?.[0].data.playlist.name).toBe(name);
  expect(playlists.find((p) => p.url === url)?.name).toBe(name);
  const saved = { ...client, playlists };
  const changes = diffClients([client], [saved]);
  expect(changes[0]?.playlists.find((p) => p.create)?.changes["name"]).toBe(name);
  const backup = buildBackup([{ key: CLIENTS_KEY, value: [saved] }]);
  const restored = parseBackup(JSON.parse(JSON.stringify(backup)));
  expect(restored?.clientes[0]?.playlists.find((p) => p.url === url)?.name).toBe(name);
  expect(client.playlists).toEqual([previous]);
});
it.each(["orion-play", "box-prime", "box-lite", "iptv-play"])("%s sends through the shared flow without remote reads or deleting saved lists", async (appId) => {
  const existing = { id: "saved", name: "Atual", url: "https://example.com/old", status: "active" as const };
  const client = { ...smarters, appId, playlists: [existing] };
  m.call.mockResolvedValueOnce({ ok: true, token: "upload:sample-key" }).mockResolvedValueOnce({ ok: true });
  const result = await sendPlaylistTo(client, { id: "draft", name: "Nova", url: "https://example.com/new", status: "active" });
  expect(result.map((p) => p.url)).toEqual([existing.url, "https://example.com/new"]);
  expect(m.call.mock.calls.map(([input]) => [input.data.appId, input.data.action])).toEqual([[appId, "login"], [appId, "save"]]);
  expect(await readPlaylistsFrom(client)).toBeNull();
  expect(client.playlists).toEqual([existing]);
});
it.each(["orion-play", "box-prime", "box-lite", "iptv-play"])("%s customer-wide cleanup is local only and reports manual TV removal", async (appId) => {
  const client = { ...smarters, appId, playlists: [{ id: "saved", name: "Atual", url: "https://example.com/old", status: "active" as const }] };
  expect(await wipeDevicePlaylists(client)).toEqual({ playlists: [], removed: 1, kept: 0, failed: 0, manual: true });
  expect(m.call).not.toHaveBeenCalled();
  expect(client.playlists).toHaveLength(1);
});
it("preserves CAP Windows UUID during shared login, send and readback", async () => {
  const client = { ...smarters, appId: "cap-player", mac: "12345678-ABCD-1234-ABCD-123456789ABC" };
  m.call.mockResolvedValueOnce({ ok: true, token: "sample-session" }).mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [{ id: "remote", name: "Sala", url: "https://example.com/list", protected: false }] });
  const result = await sendPlaylistTo(client, { id: "draft", name: "Sala", url: "https://example.com/list", status: "active" });
  expect(m.call.mock.calls.map(([input]) => [input.data.appId, input.data.mac, input.data.action])).toEqual([
    ["cap-player", client.mac, "login"], ["cap-player", client.mac, "save"], ["cap-player", client.mac, "list"],
  ]);
  expect(result[0]?.id).toBe("remote");
});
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

const oldUrl = "https://old.example/get.php?username=one&password=old";
const newUrl = "https://new.example/get.php?username=one&password=new";
const old = { id: "old", name: "Old", url: oldUrl, protected: false };
const other = { id: "other", name: "Other", url: "https://other.example/get.php?username=two", protected: false };
const fresh = { id: "new", name: "New", url: newUrl, protected: false };
const draft = { id: "draft", name: "New", url: newUrl, status: "active" as const };
it("confirms the new TV list before deleting the old one and preserves unrelated lists", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample" })
    .mockResolvedValueOnce({ ok: true, playlists: [old, other] }).mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [old, other, fresh] }).mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [other, fresh] });
  const result = await replaceMigratedPlaylistTo(smarters, draft, oldUrl);
  expect(result.playlists.map((p) => p.id)).toEqual(["other", "new"]);
  expect(m.call.mock.calls.map(([input]) => input.data.action)).toEqual(["login", "list", "save", "list", "delete", "list"]);
  expect(m.call.mock.calls[4]?.[0].data.playlistId).toBe("old");
});
it("never deletes the old TV list when the new list is not confirmed", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample" }).mockResolvedValueOnce({ ok: true, playlists: [old] })
    .mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true, playlists: [old] });
  const result = await replaceMigratedPlaylistTo(smarters, draft, oldUrl);
  expect(result.playlists.map((p) => p.id)).toEqual(["old"]);
  expect(result.warning).toBeTruthy();
  expect(m.call.mock.calls.filter(([input]) => input.data.action === "delete")).toHaveLength(0);
});
it("does not retry deletion or resend the new list after an uncertain removal", async () => {
  m.call.mockResolvedValueOnce({ ok: true, token: "sample" }).mockResolvedValueOnce({ ok: true, playlists: [old] })
    .mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: true, playlists: [old, fresh] })
    .mockResolvedValueOnce({ ok: false, error: "uncertain" });
  const result = await replaceMigratedPlaylistTo(smarters, draft, oldUrl);
  expect(result.playlists.map((p) => p.id)).toEqual(["old", "new"]);
  expect(m.call.mock.calls.filter(([input]) => input.data.action === "save")).toHaveLength(1);
  expect(m.call.mock.calls.filter(([input]) => input.data.action === "delete")).toHaveLength(1);
});
it("upload-only replacement cleans the local source but never claims remote deletion", async () => {
  const client = { ...smarters, appId: "iptv-4k", playlists: [{ ...draft, id: "old", name: "Old", url: oldUrl }, { ...draft, id: "other", url: other.url }] };
  m.call.mockResolvedValueOnce({ ok: true, token: "upload:sample" }).mockResolvedValueOnce({ ok: true });
  const result = await replaceMigratedPlaylistTo(client, draft, oldUrl);
  expect(result.playlists.map((p) => p.url)).toEqual([other.url, newUrl]);
  expect(result.warning).toBeTruthy();
  expect(m.call.mock.calls.map(([input]) => input.data.action)).toEqual(["login", "save"]);
});
it("never removes an unrelated same-username DNS when the exact source exists", async () => {
  const another = { ...other, url: "https://other.example/get.php?username=one" };
  const client = { ...smarters, playlists: [{ ...draft, id: "old", url: oldUrl }, { ...draft, id: "other", url: another.url }] };
  m.call.mockResolvedValueOnce({ ok: true, token: "sample" }).mockResolvedValueOnce({ ok: true, playlists: [old, another, fresh] })
    .mockResolvedValueOnce({ ok: true, playlists: [old, another, fresh] }).mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true, playlists: [another, fresh] });
  const result = await replaceMigratedPlaylistTo(client, draft, oldUrl);
  expect(result.playlists.map((p) => p.id)).toEqual(["other", "new"]);
  expect(m.call.mock.calls.filter(([input]) => input.data.action === "save")).toHaveLength(0);
});
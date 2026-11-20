import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { Client } from "@/lib/clients";
const m = vi.hoisted(() => ({ send: vi.fn(), save: vi.fn(), clients: undefined as Client[] | undefined }));
vi.mock("@/lib/device-session", () => ({ replaceMigratedPlaylistTo: m.send }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [m.clients ?? [{ id: "tv", name: "Cliente", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", playlists: [{ url: "https://old.example/get.php?username=one&password=test" }] }], m.save, true] }));
import { MigrationTVSend } from "./MigrationTVSend";
afterEach(() => { cleanup(); vi.clearAllMocks(); m.clients = undefined; });
it("sends only after selecting a matching TV and confirming, without replay on uncertain delivery", async () => {
  m.send.mockRejectedValue(new Error("uncertain"));
  render(<MigrationTVSend playlists={[{ oldUrl: "https://old.example/get.php?username=one&password=test", url: "https://new.example/get.php?username=one&password=new", name: "X3" }]} />);
  expect(m.send).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
  await waitFor(() => expect(m.send).toHaveBeenCalledTimes(1));
  await screen.findByText(/Envio não confirmado/);
  expect(screen.getByRole("checkbox")).toBeDisabled();
  expect(m.save).not.toHaveBeenCalled();
});it("asks for the new link when the panel did not return it and sends only that reviewed link", async () => {
  m.send.mockResolvedValue({ playlists: [] }); m.save.mockResolvedValue(true);
  render(<MigrationTVSend playlists={[{ oldUrl: "https://old.example/get.php?username=one&password=test", name: "ProGestor", label: "153828" }]} />);
  expect(screen.getByRole("checkbox")).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Nova lista de 153828/), { target: { value: "https://new.example/get.php?username=153828&password=new" } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
  await waitFor(() => expect(m.send).toHaveBeenCalledTimes(1));
  expect(m.send.mock.calls[0]?.[1]).toMatchObject({ url: "https://new.example/get.php?username=153828&password=new" });
  await screen.findByText(/Lista enviada e salva/);
});
it("sends the new list only to selected sibling apps, not unrelated customers or unsupported apps", async () => {
  const oldUrl = "https://old.example/get.php?username=one&password=test";
  const newUrl = "https://new.example/get.php?username=one&password=new";
  const source: Client = { id: "source", name: "Cliente", whatsapp: "11999991111", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", lastAccess: 0, playlists: [{ id: "p", name: "old", url: oldUrl, status: "active" }] };
  m.clients = [source,
    { ...source, id: "sibling", appId: "ibo-player", playlists: [{ ...source.playlists[0], id: "other", name: "other", url: "https://different.example/get.php?username=two&password=test", status: "active" }] },
    { ...source, id: "empty", mac: "11:22:33:44:55:66", playlists: [] },
    { ...source, id: "unsupported", appId: "unsupported", playlists: [] },
    { ...source, id: "unrelated", whatsapp: "11999992222", playlists: [] },
  ];
  m.send.mockResolvedValue({ playlists: [] }); m.save.mockResolvedValue(true);
  const { rerender } = render(<MigrationTVSend playlists={[{ oldUrl, url: newUrl, name: "New" }]} />);
  const choices = screen.getAllByRole("checkbox");
  expect(choices).toHaveLength(4);
  expect(choices[3]).toBeDisabled();
  expect(m.send).not.toHaveBeenCalled();
  const siblingChoice = choices[1];
  if (!siblingChoice) throw new Error("Missing sibling app choice");
  fireEvent.click(siblingChoice);
  fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
  await screen.findByText("Lista enviada e salva.");
  expect(m.send).toHaveBeenCalledTimes(1);
  expect(m.send.mock.calls[0]?.[0].id).toBe("sibling");
  expect(m.send.mock.calls[0]?.[1].url).toBe(newUrl);
  const sourceChoice = screen.getAllByRole("checkbox")[0];
  if (!sourceChoice) throw new Error("Missing source app choice");
  fireEvent.click(sourceChoice);
  fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
  await waitFor(() => expect(m.send).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole("button", { name: /Confirmar envio/ })).toBeDisabled());
  m.clients = m.clients.map((client) => ({ ...client, playlists: [] }));
  rerender(<MigrationTVSend playlists={[{ oldUrl, url: newUrl, name: "New" }]} />);
  expect(screen.getAllByRole("checkbox")).toHaveLength(4);
  expect(screen.getAllByRole("checkbox")[0]).toBeDisabled();
  expect(screen.getAllByRole("checkbox")[1]).toBeDisabled();
  expect(screen.getAllByRole("checkbox")[2]).not.toBeDisabled();
});
it("shows alternate-DNS customer apps after a server change and sends only the selected app", async () => {
  const oldUrl = "https://panel.example/get.php?username=353293380&password=sample";
  const newUrl = "https://new.example/get.php?username=353293380&password=new";
  const source: Client = { id: "source", name: "Gustavo Pacheco", whatsapp: "11999991111", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "sample", lastAccess: 0, playlists: [{ id: "old", name: "old", url: oldUrl.replace("panel.example", "saved.example"), status: "active" }] };
  m.clients = [source, { ...source, id: "ibo", appId: "ibo-player", playlists: [] }, { ...source, id: "unrelated", whatsapp: "11999992222", playlists: [] }];
  m.send.mockResolvedValue({ playlists: [] }); m.save.mockResolvedValue(true);
  render(<MigrationTVSend playlists={[{ oldUrl, url: newUrl, name: "Best Play" }]} />);
  const choices = screen.getAllByRole("checkbox");
  expect(choices).toHaveLength(2);
  expect(m.send).not.toHaveBeenCalled();
  const ibo = choices[1];
  if (!ibo) throw new Error("Missing sibling app");
  fireEvent.click(ibo);
  fireEvent.click(screen.getByRole("button", { name: /Confirmar envio/ }));
  await screen.findByText("Lista enviada e salva.");
  expect(m.send).toHaveBeenCalledTimes(1);
  expect(m.send.mock.calls[0]?.[0].id).toBe("ibo");
  expect(m.send.mock.calls[0]?.[1].url).toBe(newUrl);
  expect(m.send.mock.calls[0]?.[2]).toBe(oldUrl);
});

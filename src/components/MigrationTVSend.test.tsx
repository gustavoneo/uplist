import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ send: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/device-session", () => ({ sendPlaylistTo: m.send }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[{ id: "tv", name: "Cliente", appId: "bob-player", mac: "AA:BB:CC:DD:EE:FF", key: "test", playlists: [{ url: "https://old.example/get.php?username=one&password=test" }] }], m.save, true] }));
import { MigrationTVSend } from "./MigrationTVSend";
afterEach(() => { cleanup(); vi.clearAllMocks(); });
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
});
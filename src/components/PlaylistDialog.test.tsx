import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaylistDialog } from "./PlaylistDialog";
import type { Client } from "@/lib/clients";

const devices: Client[] = ["tv1", "tv2"].map((id) => ({ id, name: "Gustavo", appId: "bob-player", mac: id, key: "123", lastAccess: 0, playlists: [] }));
afterEach(cleanup);
describe("client playlist destinations", () => {
  it("sends only to selected devices, without automatically including the first app", () => {
    const save = vi.fn();
    render(<PlaylistDialog open initial={null} chooseDevices siblings={devices} onClose={() => {}} onSave={save} />);
    fireEvent.change(screen.getByPlaceholderText("Nome da lista"), { target: { value: "Lista" } });
    fireEvent.change(screen.getByPlaceholderText("http://servidor:8080/get.php?..."), { target: { value: "https://example.com/list.m3u" } });
    expect(screen.getByRole("button", { name: "Enviar para 0 aparelho(s)" })).toBeDisabled();
    const second = screen.getAllByRole("checkbox")[1];
    if (!second) throw new Error("Missing second device");
    fireEvent.click(second);
    fireEvent.click(screen.getByRole("button", { name: "Enviar para 1 aparelho(s)" }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Lista", url: "https://example.com/list.m3u" }), [devices[1]]);
  });
});
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaylistDialog } from "./PlaylistDialog";
import type { Client } from "@/lib/clients";

vi.mock("@/components/X3MigrateBox", () => ({ X3MigrateBox: ({ onMigrated }: { onMigrated: (url: string, name: string) => void }) => <button onClick={() => onMigrated("https://new.example/get.php?username=marcelino&password=new", "Destino")}>Concluir migração</button> }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [[]] }));

const devices: Client[] = ["tv1", "tv2"].map((id) => ({ id, name: "Gustavo", appId: "bob-player", mac: id, key: "123", lastAccess: 0, playlists: [] }));
afterEach(cleanup);
describe("client playlist destinations", () => {
  it("saves the migrated URL under the existing playlist ID without adding another playlist", () => {
    const save = vi.fn();
    const initial = { id: "existing-playlist", name: "IPTV", url: "https://old.example/get.php?username=marcelino&password=old", pin: "1234", status: "active" as const };
    render(<PlaylistDialog open initial={initial} siblings={devices} onClose={() => {}} onSave={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Concluir migração" }));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ ...initial, name: "Destino", url: "https://new.example/get.php?username=marcelino&password=new" }, []);
  });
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
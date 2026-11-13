import { expect, it } from "vitest";
import { migrationPlaylistName } from "./migration-name";

it("uses the selected internal server name when X3 exposes multiple named servers", () => {
  expect(migrationPlaylistName("X3", [{ id: "a", name: "Servidor A" }, { id: "b", name: "Servidor B" }], "b")).toBe("Servidor B");
});
it("uses the registered SlimPlus name for a single generic internal destination", () => {
  expect(migrationPlaylistName("SlimPlus", [{ id: "iptv", name: "IPTV" }], "iptv")).toBe("SlimPlus");
});
it("uses ProStreaming rather than the ProGestor engine when there are no internal servers", () => {
  expect(migrationPlaylistName("ProStreaming", [], "")).toBe("ProStreaming");
});
it("falls back to the connection when multiple internal destinations have no names", () => {
  expect(migrationPlaylistName("SlimPlus", [{ id: "a", name: "" }, { id: "b", name: " " }], "b")).toBe("SlimPlus");
});
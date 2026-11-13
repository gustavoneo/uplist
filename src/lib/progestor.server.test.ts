import { afterEach, expect, it, vi } from "vitest";
import { readProgestor, importProgestorMigration } from "./progestor.server";
afterEach(() => vi.unstubAllGlobals());
it("keeps the supplied customer name without returning raw credentials", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "123", name: "Ana Souza", password: "private" }] }))));
  const result = await readProgestor("synthetic", 1, "Ana");
  expect(result.customers).toEqual([{ id: "1", username: "123", name: "Ana Souza", expires: "", screens: "", status: "" }]);
});
it("returns an actual new M3U from import without repeating the paid write", async () => {
  const url = "https://destination.example/get.php?username=153828&password=new";
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, id: 114293, usuario: "153828", custo: 0.06, saldo: 9.64, msg: "Criado", m3u_url: url })));
  vi.stubGlobal("fetch", fetcher);
  expect((await importProgestorMigration("synthetic", "https://source.example/get.php?username=old")).url).toBe(url);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
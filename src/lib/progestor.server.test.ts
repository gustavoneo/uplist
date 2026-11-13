import { afterEach, expect, it, vi } from "vitest";
import { readProgestor } from "./progestor.server";
afterEach(() => vi.unstubAllGlobals());
it("keeps the supplied customer name without returning raw credentials", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordsFiltered: 1, data: [{ id: 1, username: "123", name: "Ana Souza", password: "private" }] }))));
  const result = await readProgestor("synthetic", 1, "Ana");
  expect(result.customers).toEqual([{ id: "1", username: "123", name: "Ana Souza", expires: "", screens: "", status: "" }]);
});
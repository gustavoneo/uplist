import { describe, expect, it } from "vitest";
import { readXtream, readXtreamContent } from "./xtream-test";

const many = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ num: i + 1, name: `Canal ${i + 1}`, stream_id: i + 1, category_id: "1" })));
const fake: typeof fetch = async (input) => {
  const action = new URL(String(input)).searchParams.get("action");
  if (!action) return new Response(JSON.stringify({ user_info: { auth: 1, status: "Active" }, server_info: {} }));
  if (action.endsWith("categories")) return new Response(JSON.stringify([{ category_id: "1", category_name: "Esportes" }]));
  return new Response(many(5000));
};
const creds = { host: "http://exemplo.tv", username: "u", password: "p" };

describe("M3U content loading", () => {
  it("the line test only counts items, without loading the content", async () => {
    const r = await readXtream(creds, fake, 0);
    expect(r.ok && r.live.total).toBe(5000);
    expect(r.ok && r.live.items.length).toBe(0);
  });
  it("the later content read loads every item, beyond the old 3000 cap", async () => {
    const r = await readXtreamContent(creds, "live", fake);
    expect(r.ok && r.data.items.length).toBe(5000);
    expect(r.ok && r.data.items[0]?.category).toBe("Esportes");
  });
});

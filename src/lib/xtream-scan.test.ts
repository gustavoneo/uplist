import { describe, expect, it } from "vitest";
import { createXtreamScanner, summarize } from "./xtream-scan";

const item = (n: number, cat: string) => `{"num":${n},"name":"Filme \\"${n}\\"","stream_id":${100 + n},"category_id":"${cat}","category_ids":[${cat}]}`;

describe("xtream scanner", () => {
  it("counts every item but keeps only the limit, across chunk splits", () => {
    const body = `[${Array.from({ length: 50 }, (_, i) => item(i, i % 2 ? "1" : "2")).join(",")}]`;
    const sc = createXtreamScanner("stream_id", 10);
    for (let i = 0; i < body.length; i += 7) sc.push(body.slice(i, i + 7));
    const r = summarize(sc.finish(), [{ category_id: "1", category_name: "Ação" }]);
    expect(r.total).toBe(50);
    expect(r.items).toHaveLength(10);
    expect(r.items[0]).toEqual({ id: "100", name: 'Filme "0"', category: "Sem categoria" });
    expect(r.categories.find((c) => c.name === "Ação")?.count).toBe(25);
  });
  it("falls back to JSON parsing when items lack num", () => {
    const sc = createXtreamScanner("series_id");
    sc.push('[{"name":"A","series_id":5,"category_id":"3"}]');
    expect(sc.finish().total).toBe(1);
  });
});

import { describe, expect, it } from "vitest";
import { buildBackup, mergeValue, parseBackup } from "./backup";

describe("backup restore", () => {
  it("keeps existing records not in the file and updates matching ones", () => {
    const out = mergeValue([{ id: "a", n: 1 }, { id: "b", n: 1 }], [{ id: "b", n: 2 }, { id: "c", n: 3 }]);
    expect(out).toEqual([{ id: "a", n: 1 }, { id: "b", n: 2 }, { id: "c", n: 3 }]);
  });
  it("rejects files without saved data", () => {
    expect(parseBackup({ foo: 1 })).toBeNull();
    expect(parseBackup({ data: buildBackup([{ key: "toolpro.clients", value: [{ id: "x" }] }]) })?.clientes).toHaveLength(1);
  });
});

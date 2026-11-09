import { describe, expect, it } from "vitest";
import { logoFileError, removeBackground } from "./brand-logo";

describe("logoFileError", () => {
  it("accepts PNG and JPG of any size (they are shrunk automatically)", () => {
    expect(logoFileError({ type: "image/png" })).toBeNull();
    expect(logoFileError({ type: "image/jpeg" })).toBeNull();
  });
  it("rejects other formats", () => {
    expect(logoFileError({ type: "image/webp" })).not.toBeNull();
  });
});

describe("removeBackground", () => {
  it("clears the white border but keeps the logo pixel", () => {
    const w = 3, h = 3, d = new Uint8ClampedArray(w * h * 4).fill(255);
    d.set([0, 0, 255, 255], 4 * 4); // blue center
    removeBackground(d, w, h);
    expect(d[3]).toBe(0);
    expect(d[4 * 4 + 3]).toBe(255);
  });
});

import { brandingVars } from "./brand-logo";
describe("brandingVars", () => {
  it("only overrides colors the user picked", () => {
    expect(brandingVars({})).toEqual({});
    const v = brandingVars({ primary: "#ff0000" });
    expect(v["--primary"]).toBe("#ff0000");
    expect(v["--sidebar"]).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import { logoFileError } from "./brand-logo";

describe("logoFileError", () => {
  it("accepts PNG and JPG up to 200KB", () => {
    expect(logoFileError({ type: "image/png", size: 200 * 1024 })).toBeNull();
    expect(logoFileError({ type: "image/jpeg", size: 1000 })).toBeNull();
  });
  it("rejects files above 200KB", () => {
    expect(logoFileError({ type: "image/png", size: 200 * 1024 + 1 })).not.toBeNull();
  });
  it("rejects other formats", () => {
    expect(logoFileError({ type: "image/webp", size: 1000 })).not.toBeNull();
  });
});

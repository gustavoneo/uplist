import { describe, expect, it } from "vitest";
import { formatMac, formatPhone } from "./iptv";

describe("cadastro formats", () => {
  it("MAC is uppercase", () => expect(formatMac("94:8d:4b:0b:2d:c2")).toBe("94:8D:4B:0B:2D:C2"));
  it("phone uses (21)99999-9999", () => expect(formatPhone("21971456328")).toBe("(21)97145-6328"));
});

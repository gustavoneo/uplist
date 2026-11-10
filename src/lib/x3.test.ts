import { describe, expect, it } from "vitest";
import { x3EditBody, x3Whatsapp } from "./x3";

describe("X3 contact sync", () => {
  it("sends WhatsApp with 55 in front", () => {
    expect(x3Whatsapp("(21)97145-6328")).toBe("5521971456328");
  });

  it("keeps the full customer record and only replaces contact fields", () => {
    const raw = { id: "2YD0JzKZ1Q", server_id: "z2BDvoWrkj", package_id: "B0VDVVODK3", password: "267847947", connections: 3, name: "Old", note: null };
    const body = x3EditBody(raw, { name: "Gustavo Pacheco", whatsapp: "5521971456328", note: "Migrado" });
    expect(body).toMatchObject({ server_id: "z2BDvoWrkj", package_id: "B0VDVVODK3", password: "267847947", connections: 3, name: "Gustavo Pacheco", whatsapp: "5521971456328", note: "Migrado" });
  });
});

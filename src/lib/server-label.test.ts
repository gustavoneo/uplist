import { describe, expect, it } from "vitest";
import { serverLabel } from "./server-label";

describe("serverLabel", () => {
  it("splits icon, title and NOVO tag", () => {
    expect(serverLabel("✈️ MACH 3 ✈️ (SERVIDOR NOVO)")).toEqual({ icon: "✈️", title: "MACH 3", tag: "NOVO" });
  });
  it("turns screen annotations into a short tag", () => {
    expect(serverLabel("⚜️ Xplay ⚜️ (agora com 2 telas)")).toEqual({ icon: "⚜️", title: "Xplay", tag: "2 TELAS" });
  });
  it("keeps other annotations and names without emoji", () => {
    expect(serverLabel("🌊 Rio Box 🌊 (Vortex)")).toEqual({ icon: "🌊", title: "Rio Box", tag: "VORTEX" });
    expect(serverLabel("Razor's")).toEqual({ icon: "", title: "Razor's", tag: "" });
  });
});

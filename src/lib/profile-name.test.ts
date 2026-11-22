import { expect, it } from "vitest";
import { cleanProfileName, metadataName } from "./profile-name";
it("requires at least two characters", () => { expect(cleanProfileName(" a ")).toBeNull(); expect(cleanProfileName("  Hudson   Silva ")).toBe("Hudson Silva"); });
it("treats metadata without any name as missing", () => { expect(metadataName({ email: "x@y.com", phone: "11965746116" })).toBeNull(); expect(metadataName({ name: "Zizo" })).toBe("Zizo"); });

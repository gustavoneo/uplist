import { expect, it } from "vitest";
import { SUPPORT_WHATSAPP_URL } from "./support";

it("opens the official support number with country code and DDD", () => {
  expect(SUPPORT_WHATSAPP_URL).toBe("https://wa.me/5521964216394");
});
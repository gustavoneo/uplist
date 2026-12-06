import { expect, it } from "vitest";
import { SUPPORT_WHATSAPP_URL } from "./support";

it("opens the official support number with country code and DDD", () => {
  const url = new URL(SUPPORT_WHATSAPP_URL);
  expect(`${url.origin}${url.pathname}`).toBe("https://wa.me/5521964216394");
});
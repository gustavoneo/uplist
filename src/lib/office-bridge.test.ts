import { expect, it } from "vitest";
import { officeBridgeInput, officeBridgeLoginUrl } from "./office-bridge";

it("builds the login endpoint from the replacement tunnel URL", () => {
  expect(officeBridgeLoginUrl("https://fantasy-liked-prediction-sleeping.trycloudflare.com/")).toBe("https://fantasy-liked-prediction-sleeping.trycloudflare.com/api/login");
});
it("rejects unsafe or unrelated destinations before credentials can be sent", () => {
  for (const url of ["http://test.trycloudflare.com", "https://localhost", "https://attacker.test", "https://test.trycloudflare.com@attacker.test", "https://test.trycloudflare.com/api", "https://test.trycloudflare.com?token=a"]) {
    expect(officeBridgeInput.safeParse({ url }).success).toBe(false);
  }
});
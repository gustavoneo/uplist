import { afterEach, expect, it, vi } from "vitest";
import { sealSession, openSession } from "./panel-session.server";

afterEach(() => vi.unstubAllEnvs());
it("decrypts a saved Sigma token on two devices only for the same owner and connection", () => {
  vi.stubEnv("PANEL_CREDENTIAL_SECRET", "synthetic-test-secret");
  const plain = JSON.stringify({ token: "synthetic-token", username: "tester", balance: "8" });
  const binding = "connection-a:sigma:https://panel.site";
  const stored = sealSession(plain, "owner-a", binding);
  expect(stored).not.toContain("synthetic-token");
  expect(openSession(stored, "owner-a", binding)).toBe(plain);
  expect(openSession(stored, "owner-a", binding)).toBe(plain);
  expect(() => openSession(stored, "owner-b", binding)).toThrow();
  expect(() => openSession(stored, "owner-a", "connection-b:sigma:https://panel.site")).toThrow();
  expect(() => openSession(stored, "owner-a", "connection-a:sigma:https://other.site")).toThrow();
});
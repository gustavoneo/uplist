import { afterEach, expect, it, vi } from "vitest";
import { sealSession, openSession } from "./panel-session.server";
afterEach(() => vi.unstubAllEnvs());
it("encrypts panel passwords and binds them to owner, connection and credential purpose", () => {
  vi.stubEnv("PANEL_CREDENTIAL_SECRET", "synthetic-test-key");
  const binding = "credentials:x3:sigma:https://painelx3.digital";
  const encrypted = sealSession("synthetic-password", "owner-a", binding);
  expect(encrypted).not.toContain("synthetic-password");
  expect(openSession(encrypted, "owner-a", binding)).toBe("synthetic-password");
  expect(() => openSession(encrypted, "owner-b", binding)).toThrow();
  expect(() => openSession(encrypted, "owner-a", "credentials:vellaris:sigma:https://painelvellaris.top")).toThrow();
  expect(() => openSession(encrypted, "owner-a", "x3:sigma:https://painelx3.digital")).toThrow();
});
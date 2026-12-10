import { describe, expect, it } from "vitest";
import { panelSessionStorageKey, readPanelSessions, writePanelSessions } from "./panel-session-storage";

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}
describe("saved panel connections", () => {
  it("keeps a validated manual token and its account identity after reload", () => {
    const store = storage();
    const sessions = { x3: { token: "1|synthetic-manual", balance: "12", username: "test-master" } };
    writePanelSessions(store, "owner-a", sessions);
    expect(readPanelSessions(store, "owner-a")).toEqual(sessions);
    expect(readPanelSessions(store, "owner-b")).toEqual({});
  });
  it("restores multiple independently connected servers after reload", () => {
    const store = storage();
    const sessions = { slimplus: { token: "synthetic-slim", balance: "10" }, x3: { token: "synthetic-x3", balance: "20" } };
    writePanelSessions(store, "owner-a", sessions);
    expect(readPanelSessions(store, "owner-a")).toEqual(sessions);
  });
  it("never restores another account's connections", () => {
    const store = storage();
    writePanelSessions(store, "owner-a", { vellaris: { token: "synthetic", balance: "5" } });
    expect(readPanelSessions(store, "owner-b")).toEqual({});
  });
  it("does not persist passwords or unknown fields", () => {
    const store = storage();
    const value = { token: "synthetic", balance: "5", password: "synthetic-password" };
    writePanelSessions(store, "owner-a", { slimplus: value });
    expect(JSON.parse(store.getItem(panelSessionStorageKey("owner-a")) ?? "{}")).toEqual({ slimplus: { token: "synthetic", balance: "5" } });
  });
  it("disconnect removes the saved connection", () => {
    const store = storage();
    writePanelSessions(store, "owner-a", { slimplus: { token: "synthetic", balance: "5" } });
    writePanelSessions(store, "owner-a", {});
    expect(store.getItem(panelSessionStorageKey("owner-a"))).toBeNull();
  });
  it("ignores damaged and invalid records", () => {
    const store = storage();
    store.setItem(panelSessionStorageKey("owner-a"), JSON.stringify({ invalid: { token: "", balance: "5" }, valid: { token: "synthetic", balance: "1" } }));
    expect(readPanelSessions(store, "owner-a")).toEqual({ valid: { token: "synthetic", balance: "1" } });
    store.setItem(panelSessionStorageKey("owner-a"), "{");
    expect(readPanelSessions(store, "owner-a")).toEqual({});
  });
});
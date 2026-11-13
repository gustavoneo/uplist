import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PanelSessions, usePanelSessions } from "./PanelSessions";
import { panelSessionStorageKey } from "@/lib/panel-session-storage";
import { StrictMode } from "react";

function Connections() {
  const { sessions, setSessions } = usePanelSessions();
  return <><output aria-label="connected servers">{Object.keys(sessions).join(",") || "none"}</output><button onClick={() => setSessions((previous) => ({ ...previous, slimplus: { token: "synthetic", balance: "5" } }))}>Connect</button><button onClick={() => setSessions({})}>Disconnect</button></>;
}
afterEach(() => { cleanup(); localStorage.clear(); });
it("keeps the connection after unmount and reload and removes it on disconnect", async () => {
  const first = render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  fireEvent.click(await screen.findByText("Connect"));
  await waitFor(() => expect(localStorage.getItem(panelSessionStorageKey("a"))).toContain("synthetic"));
  first.unmount();
  render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  await waitFor(() => expect(screen.getByLabelText("connected servers")).toHaveTextContent("slimplus"));
  fireEvent.click(screen.getByText("Disconnect"));
  await waitFor(() => expect(localStorage.getItem(panelSessionStorageKey("a"))).toBeNull());
});
it("switching accounts never displays the previous account's sessions", async () => {
  localStorage.setItem(panelSessionStorageKey("a"), JSON.stringify({ slimplus: { token: "synthetic", balance: "5" } }));
  const view = render(<PanelSessions key="a" userId="a"><Connections /></PanelSessions>);
  await waitFor(() => expect(screen.getByLabelText("connected servers")).toHaveTextContent("slimplus"));
  view.rerender(<PanelSessions key="b" userId="b"><Connections /></PanelSessions>);
  await waitFor(() => expect(screen.getByLabelText("connected servers")).toHaveTextContent("none"));
  expect(localStorage.getItem(panelSessionStorageKey("a"))).toContain("synthetic");
});
it("does not erase restored sessions when mount effects replay", async () => {
  const saved = JSON.stringify({ x3: { token: "synthetic-x3", balance: "5" } });
  localStorage.setItem(panelSessionStorageKey("a"), saved);
  render(<StrictMode><PanelSessions userId="a"><Connections /></PanelSessions></StrictMode>);
  await waitFor(() => expect(screen.getByLabelText("connected servers")).toHaveTextContent("x3"));
  expect(localStorage.getItem(panelSessionStorageKey("a"))).toBe(saved);
});
it("persists a connection synchronously before the next reload", async () => {
  render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  fireEvent.click(await screen.findByText("Connect"));
  expect(JSON.parse(localStorage.getItem(panelSessionStorageKey("a")) ?? "{}")).toEqual({ slimplus: { token: "synthetic", balance: "5" } });
});
it("merges a new login with another tab's latest connection instead of overwriting it", async () => {
  render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  await screen.findByText("Connect");
  localStorage.setItem(panelSessionStorageKey("a"), JSON.stringify({ x3: { token: "synthetic-x3", balance: "10" } }));
  fireEvent.click(screen.getByText("Connect"));
  expect(JSON.parse(localStorage.getItem(panelSessionStorageKey("a")) ?? "{}")).toEqual({ x3: { token: "synthetic-x3", balance: "10" }, slimplus: { token: "synthetic", balance: "5" } });
});
it("syncs another tab's disconnect without restoring stale tokens and ignores other accounts", async () => {
  localStorage.setItem(panelSessionStorageKey("a"), JSON.stringify({ x3: { token: "synthetic-x3", balance: "10" } }));
  render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  await screen.findByText("Connect");
  fireEvent(window, new StorageEvent("storage", { key: panelSessionStorageKey("b"), storageArea: localStorage }));
  expect(screen.getByLabelText("connected servers")).toHaveTextContent("x3");
  localStorage.removeItem(panelSessionStorageKey("a"));
  fireEvent(window, new StorageEvent("storage", { key: panelSessionStorageKey("a"), storageArea: localStorage }));
  expect(screen.getByLabelText("connected servers")).toHaveTextContent("none");
  expect(localStorage.getItem(panelSessionStorageKey("a"))).toBeNull();
});
it("switches account isolation even when the caller does not supply a key", async () => {
  localStorage.setItem(panelSessionStorageKey("a"), JSON.stringify({ x3: { token: "synthetic-x3", balance: "10" } }));
  const view = render(<PanelSessions userId="a"><Connections /></PanelSessions>);
  await screen.findByText("Connect");
  view.rerender(<PanelSessions userId="b"><Connections /></PanelSessions>);
  await waitFor(() => expect(screen.getByLabelText("connected servers")).toHaveTextContent("none"));
  expect(localStorage.getItem(panelSessionStorageKey("a"))).toContain("synthetic-x3");
  expect(localStorage.getItem(panelSessionStorageKey("b"))).toBeNull();
});
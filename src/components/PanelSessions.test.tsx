import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PanelSessions, usePanelSessions } from "./PanelSessions";
import { panelSessionStorageKey } from "@/lib/panel-session-storage";

function Connections() {
  const { sessions, setSessions } = usePanelSessions();
  return <><output aria-label="connected servers">{Object.keys(sessions).join(",") || "none"}</output><button onClick={() => setSessions({ slimplus: { token: "synthetic", balance: "5" } })}>Connect</button><button onClick={() => setSessions({})}>Disconnect</button></>;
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
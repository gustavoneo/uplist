import { expect, it } from "vitest";
import { currentPanelServer } from "./panel-current-server";

const servers = [{ id: "best", name: "🟣 Best Play 🟣 (agora com 2 telas)" }, { id: "orion", name: "Orion" }];
it("selects Best Play using the customer's actual panel server ID", () => {
  expect(currentPanelServer([{ serverId: "best", server: "Best Play" }], servers)).toBe("best");
});
it("uses a unique exact returned name when the panel omits its ID", () => {
  expect(currentPanelServer([{ serverId: "", server: "🟣 Best Play 🟣 (agora com 2 telas)" }], servers)).toBe("best");
});
it("never guesses from partial names or substitutes an unknown panel ID", () => {
  expect(currentPanelServer([{ serverId: "", server: "Best Play" }], servers)).toBe("");
  expect(currentPanelServer([{ serverId: "missing", server: "Orion" }], servers)).toBe("");
});
it("leaves all servers selected for multiple customers or ambiguous names", () => {
  expect(currentPanelServer([{ serverId: "best", server: "Best Play" }, { serverId: "orion", server: "Orion" }], servers)).toBe("");
  expect(currentPanelServer([{ serverId: "", server: "Orion" }], [...servers, { id: "other", name: "Orion" }])).toBe("");
});
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { DeviceIdentifierInput } from "./DeviceIdentifierInput";

afterEach(cleanup);
const uuid = "12345678-ABCD-1234-ABCD-123456789ABC";
function Form({ initial = "", appId = "cap-player" }: { initial?: string; appId?: string }) {
  const [value, setValue] = useState(initial);
  return <DeviceIdentifierInput appId={appId} value={value} onChange={setValue} />;
}
it("preserves all 36 UUID characters when Windows mode is selected", () => {
  render(<Form />);
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: uuid.toLowerCase() } });
  expect(screen.getByRole("textbox")).toHaveValue(uuid);
});
it("restores Windows selection from a stored UUID and clears it when switching to MAC", () => {
  render(<Form initial={uuid} />);
  expect(screen.getByRole("checkbox")).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(screen.getByRole("textbox")).toHaveValue("");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "aabbccddeeff" } });
  expect(screen.getByRole("textbox")).toHaveValue("AA:BB:CC:DD:EE:FF");
});
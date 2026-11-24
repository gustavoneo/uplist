import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadToCentral } from "./backup.server";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("uploadToCentral", () => {
  it("retries after a timeout and succeeds", async () => {
    process.env["CENTRAL_API_KEY"] = "k";
    vi.useFakeTimers();
    const timeout = Object.assign(new Error("t"), { name: "TimeoutError" });
    const fetchMock = vi.fn().mockRejectedValueOnce(timeout).mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const p = uploadToCentral("c", {});
    await vi.runAllTimersAsync();
    await expect(p).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("does not retry a rejected key", async () => {
    process.env["CENTRAL_API_KEY"] = "k";
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(uploadToCentral("c", {})).rejects.toThrow("401");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

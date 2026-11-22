import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Called right after email signup (no session yet). Safe to expose: the server only notifies accounts created in the last 24h, at most once, using stored data. */
export const notifyNewSignup = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { notifyNewClientOnce } = await import("./ntfy.server");
    await notifyNewClientOnce(data.userId);
    return { ok: true };
  });

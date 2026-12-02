import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";

/** Reads the portal's verification code from a PNG snapshot of its image. */
export const solveCaptcha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ image: z.string().startsWith("data:image/png;base64,").max(400_000) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; code: string }> => {
    await assertAnyFeature(context.supabase, ["clientes", "playlists", "troca-dns"]);
    let text = "";
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        reasoning: { effort: "low" },
        input: [{ role: "user", content: [
          { type: "input_text", text: "This image is a captcha with distorted characters (letters and/or digits), usually 2 to 6. Ignore noise lines. Reply with only the characters, no spaces or other text." },
          { type: "input_image", image_url: data.image, detail: "auto" },
        ] }],
      });
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") text += ev.delta;
      }
    } catch (e) {
      // Server-only diagnostics so a failing read is visible in the logs instead of silent.
      if (e instanceof GatewayError) console.error("[solveCaptcha] gateway error", e.code, e.httpStatus, e.message, JSON.stringify(e.ids ?? {}));
      else console.error("[solveCaptcha] unexpected error", e instanceof Error ? e.message : String(e));
      return { ok: false, code: "" };
    }
    const code = text.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (code.length < 2 || code.length > 8) console.warn("[solveCaptcha] unusable answer length", code.length);
    return { ok: code.length >= 2 && code.length <= 8, code };
  });

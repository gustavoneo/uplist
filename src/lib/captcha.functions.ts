import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";

const DEFAULT_CAPTCHA_MODEL = "gemini-helium";

let cachedClient: { key: string; ai: GoogleGenAI } | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY)?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedClient.key !== apiKey) {
    cachedClient = {
      key: apiKey,
      ai: new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      }),
    };
  }
  return cachedClient.ai;
}

/** Reads the portal's verification code from a PNG snapshot of its image. */
export const solveCaptcha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ image: z.string().startsWith("data:image/png;base64,").max(400_000) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; code: string }> => {
    await assertAnyFeature(context.supabase, ["clientes", "playlists", "troca-dns"]);
    const ai = getGeminiClient();
    if (!ai) {
      console.error("[solveCaptcha] GEMINI_API_KEY is not configured");
      return { ok: false, code: "" };
    }
    const base64Data = data.image.slice("data:image/png;base64,".length);
    const model = process.env.GEMINI_CAPTCHA_MODEL?.trim() || DEFAULT_CAPTCHA_MODEL;
    let text = "";
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [
          {
            type: "image",
            mime_type: "image/png",
            data: base64Data,
          },
          {
            type: "text",
            text: "This image is a captcha with distorted characters (letters and/or digits), usually 2 to 6. Ignore noise lines. Reply with only the characters, no spaces or other text.",
          },
        ],
        generation_config: { thinking_level: "low" },
        store: false,
      });
      text = interaction.output_text ?? "";
    } catch (e) {
      console.error("[solveCaptcha] gemini error", e instanceof Error ? e.message : String(e));
      return { ok: false, code: "" };
    }
    const code = text.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (code.length < 2 || code.length > 8) console.warn("[solveCaptcha] unusable answer length", code.length);
    return { ok: code.length >= 2 && code.length <= 8, code };
  });

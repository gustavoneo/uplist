import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";

const FAST_CAPTCHA_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_CAPTCHA_MODEL = "gemini-helium";
const CAPTCHA_TIMEOUT_MS = 6_500;
const CAPTCHA_PROMPT = "Read the captcha characters (letters/digits, usually 2-6). Ignore any noise lines. Reply ONLY with the exact characters.";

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

function parseImageDataUri(image: string): { mimeType: "image/png" | "image/jpeg" | "image/webp"; base64Data: string } | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!match) return null;
  return {
    mimeType: match[1] as "image/png" | "image/jpeg" | "image/webp",
    base64Data: match[2]!,
  };
}

function normalizeCaptchaCode(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

async function runModelOcr(
  ai: GoogleGenAI,
  model: string,
  mimeType: "image/png" | "image/jpeg" | "image/webp",
  base64Data: string,
): Promise<string> {
  const call = ai.interactions.create({
    model,
    input: [
      {
        type: "image",
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: "text",
        text: CAPTCHA_PROMPT,
      },
    ],
    generation_config: { thinking_level: "minimal" },
    store: false,
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const interaction = await Promise.race([
      call,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`captcha timeout (${CAPTCHA_TIMEOUT_MS}ms)`)), CAPTCHA_TIMEOUT_MS);
      }),
    ]);
    return normalizeCaptchaCode(interaction.output_text ?? "");
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Reads the portal's verification code from a PNG/JPEG/WEBP snapshot of its image using low-latency no-thinking OCR. */
export const solveCaptcha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        image: z
          .string()
          .regex(/^data:image\/(png|jpeg|webp);base64,/, "Imagem de captcha inválida.")
          .max(400_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: boolean; code: string }> => {
    await assertAnyFeature(context.supabase, ["clientes", "playlists", "troca-dns"]);
    const ai = getGeminiClient();
    if (!ai) {
      console.error("[solveCaptcha] GEMINI_API_KEY is not configured");
      return { ok: false, code: "" };
    }
    const parsed = parseImageDataUri(data.image);
    if (!parsed) return { ok: false, code: "" };

    const primaryModel = process.env.GEMINI_CAPTCHA_MODEL?.trim() || FAST_CAPTCHA_MODEL;
    const models = primaryModel === FALLBACK_CAPTCHA_MODEL ? [primaryModel] : [primaryModel, FALLBACK_CAPTCHA_MODEL];

    for (const model of models) {
      try {
        const code = await runModelOcr(ai, model, parsed.mimeType, parsed.base64Data);
        if (code.length >= 2 && code.length <= 8) {
          return { ok: true, code };
        }
        console.warn("[solveCaptcha] unusable answer length", { model, length: code.length });
      } catch (e) {
        console.error("[solveCaptcha] gemini error", { model, error: e instanceof Error ? e.message : String(e) });
      }
    }

    return { ok: false, code: "" };
  });

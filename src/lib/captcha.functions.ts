import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAnyFeature } from "./feature-access";

/** Reads the portal's verification code from a PNG snapshot of its image. */
export const solveCaptcha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ image: z.string().startsWith("data:image/png;base64,").max(400_000) }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: boolean; code: string }> => {
    await assertAnyFeature(context.supabase, ["clientes", "playlists", "troca-dns"]);
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) return { ok: false, code: "" };
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        input: [{ role: "user", content: [
          { type: "input_text", text: "This image is a captcha with distorted characters (letters and/or digits), usually 2 to 6. Ignore noise lines. Reply with only the characters, no spaces or other text." },
          { type: "input_image", image_url: data.image },
        ] }],
      }),
    }).catch(() => null);
    if (!res?.ok || !res.body) return { ok: false, code: "" };
    // Read the streamed answer text.
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const l of lines) {
        if (!l.startsWith("data:")) continue;
        try {
          const ev = JSON.parse(l.slice(5).trim()) as { type?: string; delta?: string };
          if (ev.type === "response.output_text.delta" && ev.delta) text += ev.delta;
        } catch { /* ignore */ }
      }
    }
    const code = text.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    return { ok: code.length >= 2 && code.length <= 8, code };
  });

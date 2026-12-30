import { createFileRoute } from "@tanstack/react-router";
import { readWhatsAppConfig } from "@/lib/whatsapp-billing.server";
import type { TemplateKey } from "@/lib/whatsapp-billing";

const ALLOWED_KEYS = new Set(["before", "today", "expired", "renewed", "default"]);

export const Route = createFileRoute("/api/public/whatsapp-media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const key = (url.searchParams.get("key") ?? "").trim();
        if (!ALLOWED_KEYS.has(key)) {
          return new Response("Not Found", { status: 404 });
        }

        try {
          const config = await readWhatsAppConfig();
          const rawImage =
            key === "default"
              ? config.defaultImage
              : config.templates[key as TemplateKey]?.image ?? null;

          if (!rawImage) return new Response("Not Found", { status: 404 });

          const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(rawImage.trim());
          if (!match) return new Response("Not Found", { status: 404 });

          const mime = match[1]!.toLowerCase() === "image/jpg" ? "image/jpeg" : match[1]!.toLowerCase();
          const bytes = Buffer.from(match[2]!, "base64");

          return new Response(bytes, {
            status: 200,
            headers: {
              "Content-Type": mime,
              "Cache-Control": "public, max-age=300",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch {
          return new Response("Not Found", { status: 404 });
        }
      },
    },
  },
});

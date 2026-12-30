import { normalizeBrPhone, type SendStyle } from "./whatsapp-billing";

const DEFAULT_EVOLUTION_URL = "https://evorp.up.railway.app";
const DEFAULT_EVOLUTION_INSTANCE = "Forgent";
const TIMEOUT_MS = 18_000;

export interface EvolutionConnectionState {
  configured: boolean;
  instance: string;
  state: "open" | "connecting" | "close" | "unknown";
  online: boolean;
  error: string | null;
}

export interface EvolutionSendResult {
  ok: boolean;
  providerUsed: SendStyle;
  fallbackUsed?: boolean;
  error?: string;
}

export interface EvolutionMediaPayload {
  media: string;
  mimetype: string;
  fileName: string;
  caption: string;
}

export interface EvolutionButtonsPayload {
  title?: string;
  description: string;
  buttonText: string;
  buttonUrl: string;
  thumbnailUrl?: string | null;
}

export function isEvolutionConfigured(): boolean {
  return Boolean((process.env["EVOLUTION_GLOBAL_KEY"] ?? process.env["EVOLUTION_API_KEY"])?.trim());
}

export function getEvolutionConfig() {
  const apiKey = (process.env["EVOLUTION_GLOBAL_KEY"] ?? process.env["EVOLUTION_API_KEY"])?.trim();
  if (!apiKey) {
    throw new Error("EVOLUTION_GLOBAL_KEY não configurada no servidor.");
  }

  const rawUrl = (process.env["EVOLUTION_API_URL"] ?? DEFAULT_EVOLUTION_URL).trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("EVOLUTION_API_URL inválida.");
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("EVOLUTION_API_URL deve usar HTTPS.");
  }

  const instance = (process.env["EVOLUTION_INSTANCE"] ?? DEFAULT_EVOLUTION_INSTANCE).trim();
  if (!instance || !/^[A-Za-z0-9._-]+$/.test(instance)) {
    throw new Error("EVOLUTION_INSTANCE inválida.");
  }

  return {
    baseUrl: parsed.origin,
    instance,
    apiKey,
  };
}

/** Backwards-compatible wrapper accepting DDD + 8 or 9 digits. */
export function normalizeBrWhatsApp(phone: string): string {
  const normalized = normalizeBrPhone(phone);
  if (!normalized) {
    throw new Error("Número de WhatsApp inválido. Informe DDD + 8 ou 9 dígitos.");
  }
  return normalized;
}

/** Queries GET /instance/connectionState/{instance} (read-only). */
export async function getEvolutionConnectionState(): Promise<EvolutionConnectionState> {
  const instance = (process.env["EVOLUTION_INSTANCE"] ?? DEFAULT_EVOLUTION_INSTANCE).trim();
  if (!isEvolutionConfigured()) {
    return {
      configured: false,
      instance,
      state: "unknown",
      online: false,
      error: "Chave EVOLUTION_GLOBAL_KEY não configurada no servidor.",
    };
  }

  try {
    const cfg = getEvolutionConfig();
    const res = await fetch(`${cfg.baseUrl}/instance/connectionState/${encodeURIComponent(cfg.instance)}`, {
      method: "GET",
      headers: { apikey: cfg.apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      return {
        configured: true,
        instance: cfg.instance,
        state: "unknown",
        online: false,
        error: `Evolution API respondeu HTTP ${res.status}.`,
      };
    }

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const instObj = (json["instance"] && typeof json["instance"] === "object"
      ? json["instance"]
      : json) as Record<string, unknown>;
    const rawState = String(instObj["state"] ?? json["state"] ?? "unknown").toLowerCase();
    const state =
      rawState === "open"
        ? "open"
        : rawState === "connecting"
          ? "connecting"
          : rawState === "close" || rawState === "closed"
            ? "close"
            : "unknown";

    return {
      configured: true,
      instance: cfg.instance,
      state,
      online: state === "open",
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      instance,
      state: "unknown",
      online: false,
      error: err instanceof Error ? err.message : "Não foi possível consultar a Evolution API.",
    };
  }
}

export async function sendEvolutionText(phone: string, text: string): Promise<void> {
  const { baseUrl, instance, apiKey } = getEvolutionConfig();
  const number = normalizeBrWhatsApp(phone);

  const response = await fetch(`${baseUrl}/message/sendText/${encodeURIComponent(instance)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify({ number, text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("Evolution sendText failed", { status: response.status, body: body.slice(0, 200) });
    throw new Error(`Falha ao enviar texto (HTTP ${response.status}).`);
  }
}

export function parseImageForMedia(image: string): { media: string; mimetype: string; fileName: string } | null {
  const trimmed = image.trim();
  if (!trimmed) return null;
  const dataMatch = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (dataMatch) {
    const mimetype = dataMatch[1]!.toLowerCase() === "image/jpg" ? "image/jpeg" : dataMatch[1]!.toLowerCase();
    const ext = mimetype === "image/png" ? "png" : mimetype === "image/webp" ? "webp" : "jpg";
    return { media: dataMatch[2]!, mimetype, fileName: `uplist-cobranca.${ext}` };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") {
      const ext = parsed.pathname.toLowerCase().endsWith(".png") ? "png" : "jpg";
      return {
        media: parsed.toString(),
        mimetype: ext === "png" ? "image/png" : "image/jpeg",
        fileName: `uplist-cobranca.${ext}`,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export async function sendEvolutionMedia(phone: string, payload: EvolutionMediaPayload): Promise<void> {
  const { baseUrl, instance, apiKey } = getEvolutionConfig();
  const number = normalizeBrWhatsApp(phone);

  const response = await fetch(`${baseUrl}/message/sendMedia/${encodeURIComponent(instance)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify({
      number,
      mediatype: "image",
      mimetype: payload.mimetype,
      caption: payload.caption,
      media: payload.media,
      fileName: payload.fileName,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("Evolution sendMedia failed", { status: response.status, body: body.slice(0, 200) });
    throw new Error(`Falha ao enviar imagem (HTTP ${response.status}).`);
  }
}

export function isPublicHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase().startsWith("data:")) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export async function sendEvolutionButtons(phone: string, payload: EvolutionButtonsPayload): Promise<void> {
  const { baseUrl, instance, apiKey } = getEvolutionConfig();
  const number = normalizeBrWhatsApp(phone);
  const safeThumbnail = isPublicHttpsUrl(payload.thumbnailUrl);

  const body: Record<string, unknown> = {
    number,
    title: payload.title || "UpList",
    description: payload.description,
    footer: "UpList · Assinaturas",
    ...(safeThumbnail ? { thumbnailUrl: safeThumbnail } : {}),
    buttons: [
      {
        type: "url",
        displayText: payload.buttonText.trim().slice(0, 25) || "Renovar Agora",
        url: payload.buttonUrl,
      },
    ],
  };

  const response = await fetch(`${baseUrl}/message/sendButtons/${encodeURIComponent(instance)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.warn("Evolution sendButtons rejected", { status: response.status, body: text.slice(0, 200) });
    throw new Error(`Botão recusado pela Evolution API (HTTP ${response.status}).`);
  }
}

/**
 * Dispatches a WhatsApp message honoring `sendStyle` ("link" or "botao").
 * When `botao` is requested and fails/rejects, automatically falls back to `link` mode
 * (image + caption when an image is provided, or plain text otherwise).
 */
export async function sendWhatsAppWithFallback(
  input: {
    phone: string;
    sendStyle: SendStyle;
    linkText: string;
    image?: string | null;
    publicThumbnailUrl?: string | null;
    buttonDescription?: string;
    buttonText?: string;
    buttonUrl?: string;
  },
  deps: {
    sendText?: typeof sendEvolutionText;
    sendMedia?: typeof sendEvolutionMedia;
    sendButtons?: typeof sendEvolutionButtons;
  } = {},
): Promise<EvolutionSendResult> {
  const sendTextFn = deps.sendText ?? sendEvolutionText;
  const sendMediaFn = deps.sendMedia ?? sendEvolutionMedia;
  const sendButtonsFn = deps.sendButtons ?? sendEvolutionButtons;

  const canTryButtons =
    input.sendStyle === "botao" && Boolean(input.buttonUrl && input.buttonDescription);

  let fellBackFromButton = false;

  if (canTryButtons) {
    try {
      await sendButtonsFn(input.phone, {
        title: "UpList",
        description: input.buttonDescription!,
        buttonText: input.buttonText || "Renovar Agora",
        buttonUrl: input.buttonUrl!,
        thumbnailUrl: isPublicHttpsUrl(input.publicThumbnailUrl),
      });
      return { ok: true, providerUsed: "botao", fallbackUsed: false };
    } catch (err) {
      fellBackFromButton = true;
      console.warn("Falling back from sendButtons to link mode:", err instanceof Error ? err.message : err);
    }
  }

  try {
    const parsedMedia = input.image ? parseImageForMedia(input.image) : null;
    if (parsedMedia) {
      await sendMediaFn(input.phone, {
        ...parsedMedia,
        caption: input.linkText,
      });
    } else {
      await sendTextFn(input.phone, input.linkText);
    }
    return { ok: true, providerUsed: "link", fallbackUsed: fellBackFromButton };
  } catch (err) {
    return {
      ok: false,
      providerUsed: "link",
      fallbackUsed: fellBackFromButton,
      error: err instanceof Error ? err.message : "Erro desconhecido ao enviar mensagem.",
    };
  }
}

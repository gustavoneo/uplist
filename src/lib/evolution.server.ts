const DEFAULT_EVOLUTION_URL = "https://evorp.up.railway.app";
const DEFAULT_EVOLUTION_INSTANCE = "Forgent";
const TIMEOUT_MS = 15_000;

export function isEvolutionConfigured(): boolean {
  return Boolean(process.env["EVOLUTION_API_KEY"]?.trim());
}

function getEvolutionConfig() {
  const apiKey = process.env["EVOLUTION_API_KEY"]?.trim();
  if (!apiKey) {
    throw new Error("EVOLUTION_API_KEY não configurada.");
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

export function normalizeBrWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  return `55${digits}`;
}

/**
 * Sends a text message via Evolution API without touching its webhook configuration.
 */
export async function sendEvolutionText(phone: string, text: string): Promise<void> {
  const { baseUrl, instance, apiKey } = getEvolutionConfig();
  const number = normalizeBrWhatsApp(phone);

  const response = await fetch(`${baseUrl}/message/sendText/${encodeURIComponent(instance)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: apiKey,
    },
    body: JSON.stringify({
      number,
      text,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error("Evolution API sendText failed", { status: response.status, body: body.slice(0, 200) });
    throw new Error("Não foi possível enviar o código pelo WhatsApp. Confira o número e tente novamente.");
  }
}

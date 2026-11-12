import { CENTRAL } from "./license";

export async function centralRequest(path: string, body?: unknown, method: "GET" | "POST" = "POST") {
  const key = process.env["CENTRAL_API_KEY"];
  if (!key) throw new Error("Central indisponível. Tente novamente.");
  const response = await fetch(`${CENTRAL}/api/public/v1/${path}`, {
    method, headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: method === "POST" ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000),
  });
  const data: Record<string, unknown> = await response.json().catch(() => ({}));
  return { status: response.status, ok: response.ok, data };
}

export function centralMessage(data: Record<string, unknown>, fallback: string) {
  return typeof data["message"] === "string" && data["message"].trim() ? data["message"] : fallback;
}

/** Fixed supplier host only; paid POSTs are never retried or redirected. */
export async function gerenciaRequest(token: string, path: string, payload?: unknown) {
  // Supplier WAF blocks Worker egress; when the relay secret exists, route through the fixed Owner relay.
  const relaySecret = process.env["GERENCIA_RELAY_SECRET"];
  const base = relaySecret ? "https://gerencia-relay-production.up.railway.app" : "https://painel.gerenciaclientes.com.br";
  const response = await fetch(`${base}/api/app-store/${path}`, {
    method: payload === undefined ? "GET" : "POST", redirect: "manual",
    signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Content-Type": "application/json", ...(relaySecret ? { "x-relay-secret": relaySecret } : {}) },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  if (!response.ok) {
    // Never log provider bodies: they can echo credentials or personal data.
    throw new Error(response.status === 401 || response.status === 403
      ? "Gerencia Clientes recusou o acesso. Confira o token e a assinatura no fornecedor."
      : `Gerencia Clientes não concluiu a consulta (${response.status}). Confira o pedido no portal antes de repetir.`);
  }
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || !("success" in body) || body.success !== true || !("data" in body)) {
    throw new Error("Resposta do fornecedor sem confirmação. Confira o pedido no Gerencia Clientes.");
  }
  return body;
}

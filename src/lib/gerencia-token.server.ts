/** Owner-pasted supplier token (encrypted) wins over the environment fallback. */
export const GERENCIA_PROVIDER = "gerencia-clientes";
const BINDING = "gerencia-clientes-token";

export async function readGerenciaToken(): Promise<{ token: string | null; source: "painel" | "reserva" | null }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const row = await supabaseAdmin.from("owner_integration_secrets").select("token_ciphertext").eq("provider", GERENCIA_PROVIDER).maybeSingle();
  if (row.data?.token_ciphertext) {
    try {
      const { openSession } = await import("./panel-session.server");
      return { token: openSession(row.data.token_ciphertext, GERENCIA_PROVIDER, BINDING), source: "painel" };
    } catch { /* unreadable ciphertext: fall back to the environment secret */ }
  }
  const env = process.env["GERENCIA_CLIENTES_TOKEN"];
  return env ? { token: env, source: "reserva" } : { token: null, source: null };
}

export async function requireGerenciaToken() {
  const { token } = await readGerenciaToken();
  if (!token) throw new Error("Token do Gerencia Clientes não configurado. Cole o token em Painel Owner → Configurações.");
  return token;
}

export async function sealGerenciaToken(token: string) {
  const { sealSession } = await import("./panel-session.server");
  return sealSession(token, GERENCIA_PROVIDER, BINDING);
}

import { jwtDates, renewalFailureText, renewalTokenProblem } from "./gerencia-renewal";

async function ownerAlert(title: string, body: string) {
  const topic = process.env["NTFY_TOPIC"];
  if (!topic || topic.length > 64) return;
  try {
    const r = await fetch(`https://ntfy.sh/${encodeURIComponent(topic.trim())}`, {
      method: "POST", redirect: "manual", body, signal: AbortSignal.timeout(4000),
      headers: { Title: title, Priority: "high", Tags: "warning", Click: "https://uplist.site/owner/configuracoes" },
    });
    await r.body?.cancel();
  } catch (e) { console.error("ntfy renewal alert failed", e instanceof Error ? e.name : "unknown"); }
}

/** Expiry of the token currently in use, so the VPS renews only when needed (also after a manual paste). */
export async function storedTokenStatus() {
  const { readGerenciaToken } = await import("./gerencia-token.server");
  const { token, source } = await readGerenciaToken();
  const dates = token ? jwtDates(token) : null;
  return { source, expiresAt: dates ? new Date(dates.expiresAt).toISOString() : null };
}

/** Tests a renewed token against the supplier before replacing the saved one; the old token stays on any failure. */
export async function acceptRenewedToken(token: string): Promise<{ ok: true; expiresAt: string } | { ok: false; error: string }> {
  const problem = renewalTokenProblem(token);
  if (problem) { await ownerAlert("Renovação do Gerencia falhou", `Token recebido da VPS recusado (${problem}). O token anterior continua salvo.`); return { ok: false, error: problem }; }
  const { gerenciaRequest } = await import("./gerencia-clientes.server");
  const { supplierAppsSchema } = await import("./gerencia-clientes");
  try { supplierAppsSchema.parse(await gerenciaRequest(token, "apps")); }
  catch {
    await ownerAlert("Renovação do Gerencia falhou", "O fornecedor recusou o token novo. O token anterior continua salvo; renove manualmente em Configurações se as vendas falharem.");
    return { ok: false, error: "fornecedor_recusou" };
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const owner = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "owner").maybeSingle();
  if (owner.error || !owner.data) { await ownerAlert("Renovação do Gerencia falhou", "Não foi possível identificar a conta Owner para salvar o token. O token anterior continua salvo."); return { ok: false, error: "owner_indisponivel" }; }
  const { sealGerenciaToken, GERENCIA_PROVIDER } = await import("./gerencia-token.server");
  const saved = await supabaseAdmin.from("owner_integration_secrets").upsert({ provider: GERENCIA_PROVIDER, token_ciphertext: await sealGerenciaToken(token), token_hint: `…${token.slice(-4)}`, updated_by: owner.data.user_id, updated_at: new Date().toISOString() }, { onConflict: "provider" });
  if (saved.error) { console.error("gerencia renewal save failed"); await ownerAlert("Renovação do Gerencia falhou", "O token foi testado, mas não foi possível salvar. O token anterior continua salvo."); return { ok: false, error: "falha_ao_salvar" }; }
  const expiresAt = new Date(jwtDates(token)?.expiresAt ?? Date.now()).toISOString();
  return { ok: true, expiresAt };
}

export async function reportRenewalFailure(reason: string) {
  const current = await storedTokenStatus().catch(() => ({ expiresAt: null }));
  const when = current.expiresAt ? `\nToken atual vence em ${new Date(current.expiresAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` : "";
  await ownerAlert("Renovação do Gerencia falhou", `${renewalFailureText(reason)}${when}\nSe não renovar a tempo, cole o token manualmente em Painel Owner → Configurações.`);
}

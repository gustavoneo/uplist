/** ntfy pushes to the Owner; never throw so payment settlement is unaffected. */
export type SupplierPix = { amount: number | null; pix_code: string | null; payment_url?: string | null };
/** ntfy splits actions on commas and semicolons, so only a link without them becomes a button. */
const actionUrl = (url?: string | null) => url && !/[,;\s]/.test(url) ? url : null;
const brl = (n: number) => n.toFixed(2).replace(".", ",");
export function buildSaleNotification(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }, supplier?: SupplierPix | null) {
  const lines = [`${sale.app_name} · MAC ${sale.mac}`, `Cliente: ${sale.customer_name || "-"}`, `Valor: R$ ${brl(sale.amount_cents / 100)}`];
  if (supplier?.pix_code) {
    if (supplier.amount != null) lines.push(`Custo fornecedor: R$ ${brl(supplier.amount)}`);
    lines.push("", "Pix do fornecedor (copia e cola):", supplier.pix_code);
  } else if (supplier?.payment_url) {
    if (supplier.amount != null) lines.push(`Custo fornecedor: R$ ${brl(supplier.amount)}`);
    lines.push("", "Link de pagamento do fornecedor:", supplier.payment_url);
  } else lines.push("Pague o fornecedor no UpLIST.");
  return { title: "Nova ativacao paga", body: lines.join("\n") };
}

/** Returns whether ntfy accepted the alert, so the caller can keep the sale pending and try again. */
export async function notifyOwnerSalePaid(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }, supplier?: SupplierPix | null): Promise<boolean> {
  const topic = process.env["NTFY_TOPIC"];
  if (!topic || topic.length > 64) return true; // Alerts are switched off; nothing is owed.
  const { title, body } = buildSaleNotification(sale, supplier);
  const link = actionUrl(supplier?.payment_url);
  const actions = supplier?.pix_code ? `copy, Copiar Pix fornecedor, ${supplier.pix_code}; view, Abrir vendas, https://uplist.site/historico-vendas` : link ? `view, Pagar fornecedor, ${link}; view, Abrir vendas, https://uplist.site/historico-vendas` : "view, Abrir vendas, https://uplist.site/historico-vendas";
  // A repeated alert is harmless, unlike a missed sale, so one immediate second attempt is safe.
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetch(`https://ntfy.sh/${encodeURIComponent(topic.trim())}`, {
        method: "POST", redirect: "manual", body, signal: AbortSignal.timeout(4000),
        headers: { Title: title, Priority: "high", Tags: "moneybag", Click: "https://uplist.site/historico-vendas", Actions: actions },
      });
      await response.body?.cancel();
      if (response.ok) return true;
      console.error("ntfy sale alert rejected", { status: response.status, attempt });
    } catch (e) { console.error("ntfy sale alert failed", { attempt, reason: e instanceof Error ? e.name : "unknown" }); }
  }
  return false;
}

/** Best-effort credit-movement push to the Owner; never throws. */
export async function notifyOwnerCredits(title: string, lines: string[], tags = "coin") {
  const topic = process.env["NTFY_TOPIC"];
  if (!topic || topic.length > 64) return;
  try {
    await fetch(`https://ntfy.sh/${encodeURIComponent(topic.trim())}`, {
      method: "POST", redirect: "manual", body: lines.join("\n"),
      headers: { Title: title, Priority: "default", Tags: tags, Click: "https://uplist.site/owner/revendedores" },
    });
  } catch (e) { console.error("ntfy failed", e); }
}

export async function masterLabel(masterId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const m = await supabaseAdmin.from("reseller_masters").select("display_name,user_id,parent_master_id").eq("id", masterId).maybeSingle();
  if (!m.data) return "Master";
  const p = await supabaseAdmin.from("profiles").select("email").eq("id", m.data.user_id).maybeSingle();
  const kind = m.data.parent_master_id ? "Sub-revenda" : "Master";
  return `${kind} ${m.data.display_name ?? p.data?.email ?? ""}`.trim();
}
export const creditBrl = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;

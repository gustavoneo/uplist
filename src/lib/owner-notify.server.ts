/** Best-effort ntfy push to the Owner; never throws so payment settlement is unaffected. */
export type SupplierPix = { amount: number | null; pix_code: string | null };
const brl = (n: number) => n.toFixed(2).replace(".", ",");
export function buildSaleNotification(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }, supplier?: SupplierPix | null) {
  const lines = [`${sale.app_name} · MAC ${sale.mac}`, `Cliente: ${sale.customer_name || "-"}`, `Valor: R$ ${brl(sale.amount_cents / 100)}`];
  if (supplier?.pix_code) {
    if (supplier.amount != null) lines.push(`Custo fornecedor: R$ ${brl(supplier.amount)}`);
    lines.push("", "Pix do fornecedor (copia e cola):", supplier.pix_code);
  } else lines.push("Pague o fornecedor no UpLIST.");
  return { title: "Nova ativacao paga", body: lines.join("\n") };
}

export async function notifyOwnerSalePaid(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }, supplier?: SupplierPix | null) {
  const topic = process.env["NTFY_TOPIC"];
  if (!topic || topic.length > 64) return;
  const { title, body } = buildSaleNotification(sale, supplier);
  try {
    await fetch(`https://ntfy.sh/${encodeURIComponent(topic.trim())}`, {
      method: "POST", redirect: "manual", body,
      headers: { Title: title, Priority: "high", Tags: "moneybag", Click: "https://uplist.site/historico-vendas", Actions: supplier?.pix_code ? `copy, Copiar Pix fornecedor, ${supplier.pix_code}; view, Abrir vendas, https://uplist.site/historico-vendas` : "view, Abrir vendas, https://uplist.site/historico-vendas" },
    });
  } catch (e) { console.error("ntfy failed", e); }
}

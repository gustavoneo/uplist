/** Best-effort ntfy push to the Owner; never throws so payment settlement is unaffected. */
export function buildSaleNotification(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }) {
  const valor = (sale.amount_cents / 100).toFixed(2).replace(".", ",");
  return {
    title: "Nova ativacao paga",
    body: `${sale.app_name} · MAC ${sale.mac}\nCliente: ${sale.customer_name || "-"}\nValor: R$ ${valor}\nPague o fornecedor no UpLIST.`,
  };
}

export async function notifyOwnerSalePaid(sale: { app_name: string; mac: string; customer_name: string; amount_cents: number }) {
  const topic = process.env["NTFY_TOPIC"];
  if (!topic || topic.length > 64) return;
  const { title, body } = buildSaleNotification(sale);
  try {
    await fetch(`https://ntfy.sh/${encodeURIComponent(topic.trim())}`, {
      method: "POST", redirect: "manual", body,
      headers: { Title: title, Priority: "high", Tags: "moneybag", Click: "https://uplist.site/historico-vendas" },
    });
  } catch (e) { console.error("ntfy failed", e); }
}

import { sendNtfyNotification } from "./ntfy.server";

/** ntfy pushes to the Owner; never throw so payment settlement is unaffected. */
export type SupplierPix = { amount: number | null; pix_code: string | null; payment_url?: string | null };

const SALES_URL = "https://uplist.site/historico-vendas";

/** ntfy splits actions on commas and semicolons, so only a clean HTTPS link without them becomes a button. */
const actionUrl = (url?: string | null) => {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith("https://") || /[,;\s]/.test(trimmed)) return null;
  return trimmed;
};

const brl = (n: number) => n.toFixed(2).replace(".", ",");

export function buildSupplierActions(supplier?: SupplierPix | null): string {
  const buttons: string[] = [];
  const link = actionUrl(supplier?.payment_url);
  if (link) buttons.push(`view, Pagar fornecedor, ${link}`);
  const cleanPix = supplier?.pix_code ? supplier.pix_code.replace(/[\r\n;,]+/g, "").trim() : "";
  if (cleanPix) buttons.push(`copy, Copiar Pix fornecedor, ${cleanPix}`);
  buttons.push(`view, Abrir vendas, ${SALES_URL}`);
  return buttons.join("; ");
}

function appendSupplierDetails(lines: string[], supplier?: SupplierPix | null) {
  const link = actionUrl(supplier?.payment_url);
  if (supplier?.amount != null && (supplier.pix_code || link)) {
    lines.push(`Custo fornecedor: R$ ${brl(supplier.amount)}`);
  }
  if (link) {
    lines.push("", "Link de pagamento do fornecedor:", link);
  }
  if (supplier?.pix_code) {
    lines.push("", "Pix do fornecedor (copia e cola):", supplier.pix_code);
  }
  if (!link && !supplier?.pix_code) {
    lines.push("Pague o fornecedor no UpLIST.");
  }
}

export function buildSaleNotification(
  sale: { app_name: string; mac: string; customer_name: string; customer_phone?: string | null; amount_cents: number },
  supplier?: SupplierPix | null,
) {
  const lines = [
    `${sale.app_name} · MAC ${sale.mac}`,
    `Cliente: ${sale.customer_name || "-"}${sale.customer_phone ? ` (${sale.customer_phone})` : ""}`,
    `Valor pago: R$ ${brl(sale.amount_cents / 100)}`,
  ];
  appendSupplierDetails(lines, supplier);
  return { title: "Nova ativacao paga", body: lines.join("\n") };
}

export function buildSupplierPendingNotification(
  order: { app_name: string; mac: string; customer_name?: string | null; amount: number | null; pix_code: string | null; payment_url?: string | null },
  sale?: { amount_cents?: number | null; customer_name?: string | null } | null,
) {
  const customer = order.customer_name || sale?.customer_name || "-";
  const lines = [`${order.app_name} · MAC ${order.mac}`, `Cliente: ${customer}`];
  if (sale?.amount_cents != null && sale.amount_cents > 0) {
    lines.push(`Venda ao cliente: R$ ${brl(sale.amount_cents / 100)}`);
  }
  appendSupplierDetails(lines, order);
  return { title: "Pagamento pendente ao fornecedor", body: lines.join("\n") };
}

/** Returns whether ntfy accepted (or deliberately skipped) the alert, so the caller keeps failed sends pending for retry. */
export async function notifyOwnerSalePaid(
  sale: { app_name: string; mac: string; customer_name: string; customer_phone?: string | null; amount_cents: number },
  supplier?: SupplierPix | null,
): Promise<boolean> {
  const { title, body } = buildSaleNotification(sale, supplier);
  const actions = buildSupplierActions(supplier);
  // A repeated alert is harmless, unlike a missed sale, so one immediate second attempt is safe.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await sendNtfyNotification({
      title,
      message: body,
      priority: "high",
      tags: "moneybag",
      clickUrl: SALES_URL,
      actions,
      event: "appActivation",
    });
    if (result.ok || result.skipped) return true;
  }
  return false;
}

/** Sends a push alert with a direct payment button whenever a supplier order is awaiting payment. Never throws. */
export async function notifyOwnerSupplierPending(
  order: { app_name: string; mac: string; customer_name?: string | null; amount: number | null; pix_code: string | null; payment_url?: string | null },
  sale?: { amount_cents?: number | null; customer_name?: string | null } | null,
): Promise<void> {
  try {
    const { title, body } = buildSupplierPendingNotification(order, sale);
    const link = actionUrl(order.payment_url);
    await sendNtfyNotification({
      title,
      message: body,
      priority: "high",
      tags: "hourglass_flowing_sand",
      clickUrl: link ?? SALES_URL,
      actions: buildSupplierActions(order),
      event: "appActivation",
    });
  } catch (e) {
    console.error("ntfy supplier pending failed", e instanceof Error ? e.name : "unknown");
  }
}

/** Sends a push alert once a supplier confirms the app activation. Never throws. */
export async function notifyOwnerAppActivated(order: { app_name: string; mac: string; customer_name?: string | null }): Promise<void> {
  try {
    const lines = [
      `${order.app_name} · MAC ${order.mac}`,
      `Cliente: ${order.customer_name || "-"}`,
      "Status: pago e ativado no fornecedor.",
    ];
    await sendNtfyNotification({
      title: "Aplicativo ativado",
      message: lines.join("\n"),
      priority: "default",
      tags: "white_check_mark",
      clickUrl: SALES_URL,
      actions: `view, Abrir vendas, ${SALES_URL}`,
      event: "appActivation",
    });
  } catch (e) {
    console.error("ntfy app activated failed", e instanceof Error ? e.name : "unknown");
  }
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

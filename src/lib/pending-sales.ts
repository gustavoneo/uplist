export type PendingSaleRow = { status: string; supplier_order_id: string | null };
export type SupplierRow = { id: string; payment_status: string; activation_status: string };

/** Paid customer sales whose supplier activation is not yet paid+activated. */
export function countPendingSupplierSales(sales: PendingSaleRow[], suppliers: SupplierRow[]): number {
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  return sales.filter((s) => {
    if (s.status !== "paid") return false;
    if (!s.supplier_order_id) return true;
    const sup = byId.get(s.supplier_order_id);
    return !(sup && sup.payment_status === "PAID" && sup.activation_status === "ACTIVATED");
  }).length;
}

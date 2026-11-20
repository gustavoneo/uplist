import { expect, test } from "vitest";
import { countPendingSupplierSales } from "./pending-sales";

test("counts paid sales not yet activated at the supplier", () => {
  const sales = [
    { status: "paid", supplier_order_id: null },
    { status: "paid", supplier_order_id: "a" },
    { status: "paid", supplier_order_id: "b" },
    { status: "pending", supplier_order_id: null },
    { status: "cancelled", supplier_order_id: null },
  ];
  const sup = [
    { id: "a", payment_status: "PAID", activation_status: "ACTIVATED" },
    { id: "b", payment_status: "PENDING", activation_status: "PENDING" },
  ];
  expect(countPendingSupplierSales(sales, sup)).toBe(2);
});

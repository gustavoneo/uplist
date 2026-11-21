import { createFileRoute } from "@tanstack/react-router";
import { resaleHead } from "@/lib/resale-workspace";
export const Route = createFileRoute("/_authenticated/rede-revenda/compras")({ head: () => resaleHead("Compras de créditos"), component: () => null });

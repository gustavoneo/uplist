import { createFileRoute } from "@tanstack/react-router";
import { resaleHead } from "@/lib/resale-workspace";
export const Route = createFileRoute("/_authenticated/rede-revenda/clientes")({ head: () => resaleHead("Clientes da rede"), component: () => null });

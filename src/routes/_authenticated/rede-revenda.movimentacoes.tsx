import { createFileRoute } from "@tanstack/react-router";
import { resaleHead } from "@/lib/resale-workspace";
export const Route = createFileRoute("/_authenticated/rede-revenda/movimentacoes")({ head: () => resaleHead("Movimentações"), component: () => null });

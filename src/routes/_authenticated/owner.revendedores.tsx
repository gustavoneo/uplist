import { createFileRoute, redirect } from "@tanstack/react-router";
import { resaleHead } from "@/lib/resale-workspace";

export const Route = createFileRoute("/_authenticated/owner/revendedores")({
  head: () => resaleHead("Rede de revenda"),
  beforeLoad: () => { throw redirect({ to: "/rede-revenda", replace: true }); },
});

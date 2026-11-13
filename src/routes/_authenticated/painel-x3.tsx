import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/painel-x3")({
  beforeLoad: () => { throw redirect({ to: "/troca-servidor", replace: true }); },
  head: () => ({ meta: [
    { title: "Troca de Servidor — UpLIST" },
    { name: "description", content: "As ações de servidores agora usam suas conexões de painéis." },
    { property: "og:title", content: "Conexões e troca de servidor — UpLIST" },
    { property: "og:description", content: "Acesse a troca de servidor em seus painéis conectados." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
});

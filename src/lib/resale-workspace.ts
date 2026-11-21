export const RESALE_SECTIONS = [
  { id: "overview", path: "/rede-revenda", label: "Dashboard" },
  { id: "masters", path: "/rede-revenda/masters", label: "Masters" },
  { id: "subs", path: "/rede-revenda/sub-revendas", label: "Sub-revendas" },
  { id: "accounts", path: "/rede-revenda/clientes", label: "Clientes" },
  { id: "tx", path: "/rede-revenda/movimentacoes", label: "Movimentações" },
  { id: "orders", path: "/rede-revenda/compras", label: "Compras de créditos" },
  { id: "invites", path: "/rede-revenda/convites", label: "Convites" },
  { id: "pricing", path: "/rede-revenda/precos", label: "Tabela de créditos" },
] as const;
export const resaleSection = (path: string) => RESALE_SECTIONS.find((section) => section.path === path) ?? RESALE_SECTIONS[0];
export function resaleHead(title: string) {
  const name = `${title} — Rede de Revenda UpLIST`;
  const description = `${title} da rede comercial UpLIST: Masters, clientes e créditos com gestão exclusiva do Owner.`;
  return { meta: [{ title: name }, { name: "description", content: description }, { property: "og:title", content: name }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex,nofollow" }] };
}
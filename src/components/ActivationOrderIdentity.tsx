export function ActivationOrderIdentity({ order }: { order: { app_name: string; mac: string; customer_name?: string; customer_phone?: string } }) {
  return <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
    <dt className="text-muted-foreground">App</dt><dd className="break-words font-semibold">{order.app_name}</dd>
    <dt className="text-muted-foreground">Cliente</dt><dd className="break-words">{order.customer_name || "Não informado"}</dd>
    <dt className="text-muted-foreground">Telefone</dt><dd className="break-words">{order.customer_phone || "Não informado"}</dd>
    <dt className="text-muted-foreground">MAC</dt><dd className="break-all font-mono">{order.mac}</dd>
  </dl>;
}
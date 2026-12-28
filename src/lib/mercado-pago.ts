import { z } from "zod";

export const MP_NOTIFICATION_URL = "https://uplist.site/api/public/mercadopago";
export const pixOrderInput = z.object({ orderId: z.string().uuid() }).strict();
export const mpPaymentSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().regex(/^\d{1,30}$/)]).transform(String),
  status: z.string().max(60), currency_id: z.literal("BRL"),
  payment_method_id: z.literal("pix"), transaction_amount: z.number().positive(),
  external_reference: z.string().uuid(),
  metadata: z.object({ request_id: z.string().uuid(), master_id: z.string().uuid() }),
  date_of_expiration: z.string().datetime({ offset: true }).nullable().optional(),
  point_of_interaction: z.object({ transaction_data: z.object({ qr_code: z.string().max(10000).optional() }).optional() }).optional(),
});
export type MpPayment = z.infer<typeof mpPaymentSchema>;
export type PixCheckout = { orderId: string; credits: number; amountCents: number; status: string; code: string | null; expiresAt: string | null; fulfilled?: boolean; fulfillmentMessage?: string };

export function paymentMatches(p: MpPayment, o: { id: string; master_id: string; request_id: string | null; amount_cents: number; external_id: string | null }) {
  return p.external_reference === o.id && p.metadata.master_id === o.master_id && p.metadata.request_id === o.request_id && Math.round(p.transaction_amount * 100) === o.amount_cents && (!o.external_id || o.external_id === p.id);
}

/** Resolve one unambiguous payment ID; legacy IDs require an explicit payment topic. */
export function mpNotificationId(request: Request): string | null {
  const params = new URL(request.url).searchParams;
  const modern = params.getAll("data.id"), legacy = params.getAll("id");
  if (modern.length > 1 || legacy.length > 1) return null;
  const id = modern[0] ?? (params.get("topic") === "payment" ? legacy[0] : null);
  if (!id || !/^\d{1,30}$/.test(id)) return null;
  if (modern[0] && legacy[0] && modern[0] !== legacy[0]) return null;
  if ([...params.getAll("type"), ...params.getAll("topic")].some((kind) => kind !== "payment")) return null;
  return id;
}

export async function verifyMpSignature(request: Request, secret: string, now = Date.now()) {
  const id = mpNotificationId(request);
  const requestId = request.headers.get("x-request-id");
  const signature = request.headers.get("x-signature") ?? "";
  const parts = Object.fromEntries(signature.split(",").map((part) => part.trim().split("=")));
  const ts = parts["ts"], hash = parts["v1"];
  if (!id || !/^\d{1,30}$/.test(id) || !requestId || requestId.length > 200 || !ts || !/^\d{10,13}$/.test(ts) || !hash || !/^[a-f0-9]{64}$/i.test(hash)) return false;
  const time = Number(ts) * (ts.length === 10 ? 1000 : 1);
  if (Math.abs(now - time) > 10 * 60 * 1000) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const pairs: string[] = hash.match(/../g) ?? [];
  const bytes = new Uint8Array(pairs.map((pair) => parseInt(pair, 16)));
  return crypto.subtle.verify("HMAC", key, bytes, new TextEncoder().encode(`id:${id};request-id:${requestId};ts:${ts};`));
}
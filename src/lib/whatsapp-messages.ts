import { z } from "zod";
import { reminderMessage, type ReminderKind } from "./billing-reminders";
import { whatsappLink } from "./master-pix";

export const MESSAGE_STORE_KEY = "billing-whatsapp-messages-v1";
export const messageOptionsSchema = z.array(z.object({
  id: z.string().min(1), title: z.string().trim().min(1), text: z.string().trim().min(1),
})).min(1);
export type MessageOption = z.infer<typeof messageOptionsSchema>[number];
export const DEFAULT_MESSAGES: MessageOption[] = [
  { id: "general", title: "Mensagem ao cliente", text: "Olá, {nome}! Tudo bem? Como posso ajudar com seu plano do UpLIST?" },
  { id: "tomorrow", title: "Lembrete antes de vencer", text: "Olá, {nome}! Seu {plano} do UpLIST vence amanhã ({vencimento}). Renove para continuar usando sem interrupção. Posso ajudar?" },
  { id: "today", title: "Lembrete no vencimento", text: "Olá, {nome}! Seu {plano} do UpLIST vence hoje ({vencimento}). Vamos renovar para manter seu acesso?" },
  { id: "expired", title: "Aviso de vencimento", text: "Olá, {nome}! Seu {plano} do UpLIST venceu em {vencimento}. Seus clientes e listas continuam salvos. Quer renovar para voltar a usar?" },
  { id: "renewed", title: "Confirmação de renovação", text: "Olá, {nome}! A renovação do seu {plano} do UpLIST foi confirmada. O vencimento é {vencimento}. Obrigado!" },
];
export type MessageClient = { name?: string | null; phone?: string | null; validUntil: string | null; status: string; trialOnly?: boolean };
export function messageOptions(value: unknown): MessageOption[] {
  const parsed = messageOptionsSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_MESSAGES;
}
export function fillMessage(text: string, client: MessageClient): string {
  const date = client.validUntil ? new Date(client.validUntil) : null;
  const values: Record<string, string> = {
    nome: client.name?.trim() || "cliente",
    plano: client.status === "trial" || client.trialOnly ? "período de teste" : "plano",
    vencimento: date && Number.isFinite(date.getTime()) ? date.toLocaleDateString("pt-BR") : "a confirmar",
  };
  return text.replace(/\{(nome|plano|vencimento)\}/g, (_, key: string) => values[key] ?? "");
}
export function clientMessageLink(client: MessageClient, text: string) {
  return whatsappLink(client.phone ?? null, text);
}
export function initialMessage(client: MessageClient, kind: ReminderKind | null, options: MessageOption[]) {
  const match = options.find((option) => option.id === (kind ?? "general"));
  return match ? fillMessage(match.text, client) : kind ? reminderMessage(kind, client.name, client.status === "trial" || client.trialOnly === true) : fillMessage(DEFAULT_MESSAGES[0]?.text ?? "Olá!", client);
}